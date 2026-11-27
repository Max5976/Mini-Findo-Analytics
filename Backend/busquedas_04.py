import math
import pandas as pd
from config import MIN_CASOS_GRUPO, UMBRAL_MORA


def _nativo(valor):
    """Convierte un valor de pandas/numpy o un faltante en int, float, bool, str o None.
    Parámetros: valor. Reglas: rechaza infinidad y NaN. Devuelve: valor JSON nativo."""
    if hasattr(valor, "item"):
        try:
            valor = valor.item()
        except (AttributeError, ValueError):
            pass
    if isinstance(valor, bool):
        return bool(valor)
    if isinstance(valor, int):
        return int(valor)
    if isinstance(valor, float):
        return valor if math.isfinite(valor) else None
    if pd.isna(valor):
        return None
    return str(valor) if not isinstance(valor, (str, int, float, bool, type(None))) else valor


def _normalizar_idx(idx):
    """Normaliza idx único o iterable a una lista de enteros.
    Parámetros: idx, int o lista/tupla/set/Serie/Índice. Devuelve: lista de enteros o None."""
    if idx is None:
        return None
    valores = list(idx) if isinstance(idx, (list, tuple, set, pd.Series, pd.Index)) else [idx]
    salida = []
    # Comentario clave: descarta ids inválidos y evita conversiones ambiguas.
    for valor in valores:
        try:
            if str(valor).strip():
                salida.append(int(valor))
        except (TypeError, ValueError):
            continue
    return salida


def _normalizar_valores(valor):
    """Convierte un filtro sociodemográfico único o lista en una lista de valores.
    Parámetros: valor único o iterable. Devuelve: lista o None."""
    if valor is None:
        return None
    if isinstance(valor, (list, tuple, set, pd.Series, pd.Index)):
        return list(valor)
    return [valor]


def _filtrar_personas(base_persona, idx=None, franja_edad=None,
                      categoria_empleo=None, rango_ingresos=None,
                      tiene_vehiculo=None):
    """Aplica filtros de persona y dimensiones sociodemográficas sobre Padrón unido.
    Parámetros: base_persona y filtros únicos/listas. Devuelve: DataFrame de personas filtradas."""
    personas = base_persona.copy()
    ids = _normalizar_idx(idx)
    if ids:
        personas = personas[personas["idx"].isin(ids)]

    filtros = {
        "franja_edad": franja_edad,
        "categoria_empleo": categoria_empleo,
        "rango_ingresos": rango_ingresos,
        "tiene_vehiculo": tiene_vehiculo,
    }
    for columna, valor in filtros.items():
        valores = _normalizar_valores(valor)
        if valores is not None and columna in personas.columns:
            personas = personas[personas[columna].isin(valores)]
    return personas


def _rango_tiempo(periodo=None, periodo_desde=None, periodo_hasta=None):
    """Resuelve un período puntual o un rango desde/hasta.
    Parámetros: período exacto y límites opcionales. Devuelve: tupla (desde, hasta)."""
    desde = periodo if periodo is not None else periodo_desde
    hasta = periodo if periodo is not None else periodo_hasta
    return desde, hasta


def _filtrar_datos(largo_cendeu, ids, desde, hasta):
    """Filtra registros CENDEU por ids y límites temporales inclusivos.
    Parámetros: largo CENDEU, ids, desde y hasta. Devuelve: copia filtrada de DataFrame."""
    datos = largo_cendeu[largo_cendeu["idx"].isin(ids)].copy()
    if desde:
        datos = datos[datos["periodo"] >= str(desde)]
    if hasta:
        datos = datos[datos["periodo"] <= str(hasta)]
    return datos


def _agregar_persona_mes(datos):
    """Agrupa entidades en una deuda mensual por persona.
    Parámetros: observaciones CENDEU. Devuelve: DataFrame con deuda nominal/real, peor situación y mora."""
    if datos.empty:
        return pd.DataFrame(columns=["idx", "periodo", "deuda_nominal", "deuda_real", "peor_situacion", "entidades", "en_mora"])
    por_mes = datos.copy()
    por_mes["deuda_nominal"] = pd.to_numeric(por_mes["monto_miles"], errors="coerce").fillna(0) * 1000
    por_mes["deuda_real"] = pd.to_numeric(por_mes["monto_real"], errors="coerce").fillna(0)
    por_mes = por_mes.groupby(["idx", "periodo"], as_index=False).agg(
        deuda_nominal=("deuda_nominal", "sum"),
        deuda_real=("deuda_real", "sum"),
        peor_situacion=("sit", "max"),
        entidades=("entidad", "nunique") if "entidad" in por_mes.columns else ("idx", "nunique"),
    )
    por_mes["peor_situacion"] = por_mes["peor_situacion"].fillna(0).astype(int)
    por_mes["en_mora"] = por_mes["peor_situacion"] >= UMBRAL_MORA
    return por_mes.sort_values(["idx", "periodo"])


def _variacion(inicial, final, tolerancia_pct=1.0):
    """Calcula variación absoluta, porcentual y tendencia real para dos valores.
    Parámetros: valores inicial/final y tolerancia porcentual. Devuelve: tupla (abs, pct, tendencia)."""
    inicial = 0.0 if inicial is None else float(inicial)
    final = 0.0 if final is None else float(final)
    absoluta = final - inicial
    if abs(inicial) < 1e-12:
        porcentual = None
    else:
        porcentual = absoluta / abs(inicial) * 100

    # Comentario clave: el margen ±1% evita clasificar ruido pequeño como suba o baja.
    if abs(absoluta) <= max(tolerancia_pct, abs(inicial) * tolerancia_pct / 100):
        tendencia = "Estable / Sin cambio"
    elif absoluta > 0:
        tendencia = "Sube en términos reales"
    else:
        tendencia = "Baja en términos reales"
    return absoluta, porcentual, tendencia


def _resumen_privacidad(n_personas, min_casos):
    """Aplica MIN_CASOS_GRUPO y devuelve banderas de privacidad.
    Parámetros: cantidad de personas y mínimo configurable. Devuelve: tupla permitido y mostrar_detalle."""
    permitido = int(n_personas) >= int(min_casos)
    return permitido, permitido


def consultar(largo_cendeu: pd.DataFrame, base_persona: pd.DataFrame,
              idx=None, franja_edad=None, categoria_empleo=None,
              rango_ingresos=None, tiene_vehiculo=None, periodo=None,
              periodo_desde=None, periodo_hasta=None,
              min_casos: int = MIN_CASOS_GRUPO) -> dict:
    """Realiza una consulta reutilizable por persona/grupo y rango temporal.
    Aplica privacidad: si n_personas < min_casos (min_casos=1 permite pruebas),
    permitido/mostrar_detalle son False y se ocultan detalle y métricas sensibles.
    Devuelve: dict con personas, detalle y resumen general."""
    personas = _filtrar_personas(base_persona, idx, franja_edad, categoria_empleo, rango_ingresos, tiene_vehiculo)
    ids = personas["idx"].dropna().astype(int).tolist()
    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    datos = _filtrar_datos(largo_cendeu, ids, desde, hasta)
    mes_persona = _agregar_persona_mes(datos)

    permitido, mostrar = _resumen_privacidad(len(ids), min_casos)
    if mes_persona.empty or not permitido:
        return {"personas": [], "detalle": [], "resumen": {
            "n_personas": int(len(ids)), "n_observaciones": int(len(mes_persona)),
            "mediana_deuda_nominal": None, "mediana_deuda_real": None,
            "tasa_mora_pct": None, "permitido": permitido,
            "mostrar_detalle": mostrar,
        }}

    resumen = {
        "n_personas": int(mes_persona["idx"].nunique()),
        "n_observaciones": int(len(mes_persona)),
        "mediana_deuda_nominal": _nativo(mes_persona["deuda_nominal"].median()),
        "mediana_deuda_real": _nativo(mes_persona["deuda_real"].median()),
        "tasa_mora_pct": round(float(mes_persona["en_mora"].mean() * 100), 2),
        "permitido": permitido,
        "mostrar_detalle": mostrar,
    }
    detalle = [{c: _nativo(v) for c, v in r.items()} for r in mes_persona.to_dict(orient="records")]
    return {"personas": [{"idx": int(i)} for i in ids], "detalle": detalle, "resumen": resumen}


def resumen_deuda_y_mora_por_persona(largo_cendeu: pd.DataFrame, idx: int,
                                     base_persona: pd.DataFrame = None,
                                     periodo: str = None,
                                     periodo_desde: str = None,
                                     periodo_hasta: str = None,
                                     min_casos: int = 1,
                                     tolerancia_pct: float = 1.0) -> dict:
    """Genera la ficha analítica de una sola persona en el período/rango elegido.
    Regla: min_casos por defecto 1 para inspección interna; el front debe mantener 30.
    Devuelve: peor grado, moras, meses con deuda, saldos inicial/final, variaciones y tendencia."""
    ids = _normalizar_idx(idx)
    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    datos = _filtrar_datos(largo_cendeu, ids or [], desde, hasta)
    mes = _agregar_persona_mes(datos)
    permitido, mostrar = _resumen_privacidad(1, min_casos)

    if mes.empty or not permitido:
        return {"idx": int(idx), "permitido": permitido, "mostrar_detalle": mostrar,
                "n_observaciones": 0, "peor_grado_deuda": None}

    periodos = mes["periodo"].dropna().sort_values().tolist()
    inicial = mes[mes["periodo"] == periodos[0]].iloc[0]
    final = mes[mes["periodo"] == periodos[-1]].iloc[0]
    abs_real, pct_real, tendencia_real = _variacion(inicial["deuda_real"], final["deuda_real"], tolerancia_pct)
    abs_nominal, pct_nominal, _ = _variacion(inicial["deuda_nominal"], final["deuda_nominal"], tolerancia_pct)

    nominal_subio = (pct_nominal is not None and pct_nominal > tolerancia_pct) or abs_nominal > 0
    real_bajo = (pct_real is not None and pct_real < -tolerancia_pct) or abs_real < 0
    real_subio = (pct_real is not None and pct_real > tolerancia_pct) or abs_real > 0

    if nominal_subio and real_bajo:
        comparacion = "Suba nominal por inflación; deuda real cayó"
    elif nominal_subio and real_subio:
        comparacion = "Subió tanto nominal como realmente"
    elif not nominal_subio and real_subio:
        comparacion = "Suba real con estabilización nominal"
    else:
        comparacion = "Sin divergencia relevante nominal vs. real"

    return {
        "idx": int(idx), "permitido": True, "mostrar_detalle": True,
        "periodo_desde": periodos[0], "periodo_hasta": periodos[-1],
        "meses_evaluados": int(len(periodos)), "cantidad_moras": int(mes["en_mora"].sum()),
        "meses_con_deuda": int((mes["deuda_nominal"] > 0).sum()),
        "peor_grado_deuda": int(mes["peor_situacion"].max()),
        "peor_situacion": int(mes["peor_situacion"].max()),
        "promedio_entidades_financieras": _nativo(mes["entidades"].mean()),
        "deuda_inicial_nominal": _nativo(inicial["deuda_nominal"]),
        "deuda_final_nominal": _nativo(final["deuda_nominal"]),
        "deuda_inicial_real": _nativo(inicial["deuda_real"]),
        "deuda_final_real": _nativo(final["deuda_real"]),
        "deuda_nominal_promedio": _nativo(mes["deuda_nominal"].mean()),
        "deuda_real_promedio": _nativo(mes["deuda_real"].mean()),
        "deuda_nominal_mediana": _nativo(mes["deuda_nominal"].median()),
        "deuda_real_mediana": _nativo(mes["deuda_real"].median()),
        "deuda_nominal_maxima": _nativo(mes["deuda_nominal"].max()),
        "deuda_real_maxima": _nativo(mes["deuda_real"].max()),
        "deuda_nominal_minima": _nativo(mes["deuda_nominal"].min()),
        "deuda_real_minima": _nativo(mes["deuda_real"].min()),
        "variacion_deuda_real_abs": _nativo(abs_real),
        "variacion_deuda_real_pct": _nativo(pct_real),
        "variacion_deuda_nominal_abs": _nativo(abs_nominal),
        "variacion_deuda_nominal_pct": _nativo(pct_nominal),
        "tendencia_inflacion": tendencia_real,
        "comparacion_nominal_real": comparacion,
    }


def evolucion_en_tiempo(largo_cendeu: pd.DataFrame, base_persona: pd.DataFrame,
                        idx=None, franja_edad=None, categoria_empleo=None,
                        rango_ingresos=None, tiene_vehiculo=None,
                        periodo=None, periodo_desde=None, periodo_hasta=None,
                        min_casos: int = MIN_CASOS_GRUPO,
                        tolerancia_pct: float = 1.0) -> dict:
    """Construye una serie mensual para los filtros/personas elegidos.
    Incluye promedios, medianas, cantidad/tasa de mora, peor grado y variaciones reales.
    Oculta la serie si el grupo tiene menos de min_casos."""
    personas = _filtrar_personas(base_persona, idx, franja_edad, categoria_empleo, rango_ingresos, tiene_vehiculo)
    ids = personas["idx"].dropna().astype(int).tolist()
    permitido, mostrar = _resumen_privacidad(len(ids), min_casos)
    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    datos = _filtrar_datos(largo_cendeu, ids, desde, hasta)
    mes = _agregar_persona_mes(datos)
    if not permitido or mes.empty:
        return {"n_personas": len(ids), "permitido": permitido,
                "mostrar_detalle": mostrar, "evolucion": []}

    evol = mes.groupby("periodo", as_index=False).agg(
        n_personas=("idx", "nunique"), n_morosos=("en_mora", "sum"),
        promedio_nominal=("deuda_nominal", "mean"), mediana_nominal=("deuda_nominal", "median"),
        promedio_real=("deuda_real", "mean"), mediana_real=("deuda_real", "median"),
        deuda_total_nominal=("deuda_nominal", "sum"), deuda_total_real=("deuda_real", "sum"),
        peor_grado=("peor_situacion", "max"),
    ).sort_values("periodo")
    evol["tasa_mora_pct"] = (evol["n_morosos"] / evol["n_personas"] * 100).round(2)

    evol["variacion_real_mes_abs"] = evol["promedio_real"].diff()
    evol["variacion_real_mes_pct"] = evol["promedio_real"].pct_change(fill_method=None).mul(100)
    base_real = float(evol["promedio_real"].iloc[0])
    evol["variacion_real_acum_abs"] = evol["promedio_real"] - base_real
    evol["variacion_real_acum_pct"] = evol["promedio_real"].sub(base_real).div(base_real).mul(100) if abs(base_real) >= 1e-12 else None
    evol["tendencia_inflacion"] = evol["variacion_real_acum_pct"].apply(
        lambda x: "Estable / Sin cambio" if pd.isna(x) or abs(x) <= tolerancia_pct
        else ("Sube en términos reales" if x > 0 else "Baja en términos reales")
    )
    registros = [{c: _nativo(v) for c, v in r.items()} for r in evol.to_dict(orient="records")]
    return {"n_personas": len(ids), "permitido": True, "mostrar_detalle": True, "evolucion": registros}


def resumen_metricas_en_tiempo(largo_cendeu: pd.DataFrame, base_persona: pd.DataFrame,
                               idx=None, franja_edad=None, categoria_empleo=None,
                               rango_ingresos=None, tiene_vehiculo=None,
                               periodo=None, periodo_desde=None, periodo_hasta=None,
                               min_casos: int = MIN_CASOS_GRUPO,
                               tolerancia_pct: float = 1.0) -> dict:
    """Resume métricas integrales del filtro/personas y rango temporal elegido.
    Aplica privacidad por n_personas >= min_casos. Devuelve conteos, promedios, medianas,
    deuda inicial/final, máximos/mínimos, peor grado, moras, entidades y tendencia real."""
    personas = _filtrar_personas(base_persona, idx, franja_edad, categoria_empleo, rango_ingresos, tiene_vehiculo)
    ids = personas["idx"].dropna().astype(int).tolist()
    permitido, mostrar = _resumen_privacidad(len(ids), min_casos)
    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    datos = _filtrar_datos(largo_cendeu, ids, desde, hasta)
    mes = _agregar_persona_mes(datos)

    base = {"n_personas": len(ids), "n_observaciones": len(mes), "permitido": permitido,
            "mostrar_detalle": mostrar, "periodo_desde": desde, "periodo_hasta": hasta}
    if not permitido or mes.empty:
        return base

    periodos = sorted(mes["periodo"].unique().tolist())
    inicial_mes = mes[mes["periodo"] == periodos[0]]
    final_mes = mes[mes["periodo"] == periodos[-1]]
    inicial_real_med = float(inicial_mes["deuda_real"].median())
    final_real_med = float(final_mes["deuda_real"].median())
    inicial_nom_med = float(inicial_mes["deuda_nominal"].median())
    final_nom_med = float(final_mes["deuda_nominal"].median())
    abs_real, pct_real, tendencia = _variacion(inicial_real_med, final_real_med, tolerancia_pct)
    abs_nom, pct_nom, _ = _variacion(inicial_nom_med, final_nom_med, tolerancia_pct)

    base.update({
        "cantidad_moras": int(mes["en_mora"].sum()),
        "meses_con_deuda": int((mes["deuda_nominal"] > 0).sum()),
        "meses_evaluados": int(len(periodos)),
        "peor_grado_deuda": int(mes["peor_situacion"].max()),
        "peor_situacion": int(mes["peor_situacion"].max()),
        "promedio_deuda_nominal": _nativo(mes["deuda_nominal"].mean()),
        "promedio_deuda_real": _nativo(mes["deuda_real"].mean()),
        "mediana_deuda_nominal": _nativo(mes["deuda_nominal"].median()),
        "mediana_deuda_real": _nativo(mes["deuda_real"].median()),
        "deuda_nominal_maxima": _nativo(mes["deuda_nominal"].max()),
        "deuda_real_maxima": _nativo(mes["deuda_real"].max()),
        "deuda_nominal_minima": _nativo(mes["deuda_nominal"].min()),
        "deuda_real_minima": _nativo(mes["deuda_real"].min()),
        "deuda_actual_ultima_nominal": _nativo(final_mes["deuda_nominal"].median()),
        "deuda_actual_ultima_real": _nativo(final_mes["deuda_real"].median()),
        "deuda_inicial_mediana_nominal": _nativo(inicial_nom_med),
        "deuda_final_mediana_nominal": _nativo(final_nom_med),
        "deuda_inicial_mediana_real": _nativo(inicial_real_med),
        "deuda_final_mediana_real": _nativo(final_real_med),
        "variacion_deuda_real_abs": _nativo(abs_real),
        "variacion_deuda_real_pct": _nativo(pct_real),
        "variacion_deuda_nominal_abs": _nativo(abs_nom),
        "variacion_deuda_nominal_pct": _nativo(pct_nom),
        "tendencia_inflacion": tendencia,
        "tasa_mora_pct": round(float(mes["en_mora"].mean() * 100), 2),
        "promedio_entidades_financieras": _nativo(mes["entidades"].mean()),
        "cantidad_personas_con_vehiculo": int(personas["tiene_vehiculo"].eq("Sí").sum()) if "tiene_vehiculo" in personas else 0,
    })
    return base


def comparar_grupos_en_tiempo(largo_cendeu: pd.DataFrame, base_persona: pd.DataFrame,
                              dimensiones: str | list[str], periodo=None,
                              periodo_desde=None, periodo_hasta=None,
                              min_casos: int = MIN_CASOS_GRUPO,
                              tolerancia_pct: float = 1.0) -> list[dict]:
    """Compara categorías de una o varias dimensiones sociodemográficas en el rango.
    Dimensiones válidas: franja_edad, categoria_empleo, rango_ingresos, tiene_vehiculo.
    Aplica privacidad por categoría; devuelve lista con métricas y tendencia real."""
    columnas = [dimensiones] if isinstance(dimensiones, str) else list(dimensiones)
    columnas = [c for c in columnas if c in base_persona.columns]
    if not columnas:
        return []

    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    resultados = []
    for clave, grupo in base_persona.groupby(columnas, dropna=False):
        valores = clave if isinstance(clave, tuple) else (clave,)
        ids = grupo["idx"].dropna().astype(int).tolist()
        permitido, mostrar = _resumen_privacidad(len(ids), min_casos)
        datos = _filtrar_datos(largo_cendeu, ids, desde, hasta)
        mes = _agregar_persona_mes(datos)

        fila = {col: (None if pd.isna(v) else str(v)) for col, v in zip(columnas, valores)}
        fila.update({"n_personas": len(ids), "permitido": permitido, "mostrar_detalle": mostrar})
        if permitido and not mes.empty:
            periodos = sorted(mes["periodo"].unique().tolist())
            inicial = mes[mes["periodo"] == periodos[0]]["deuda_real"].median()
            final = mes[mes["periodo"] == periodos[-1]]["deuda_real"].median()
            inicial_nom = mes[mes["periodo"] == periodos[0]]["deuda_nominal"].median()
            final_nom = mes[mes["periodo"] == periodos[-1]]["deuda_nominal"].median()
            abs_real, pct_real, tendencia = _variacion(inicial, final, tolerancia_pct)
            abs_nom, pct_nom, _ = _variacion(inicial_nom, final_nom, tolerancia_pct)
            fila.update({
                "promedio_deuda_nominal": _nativo(mes["deuda_nominal"].mean()),
                "promedio_deuda_real": _nativo(mes["deuda_real"].mean()),
                "mediana_deuda_nominal": _nativo(mes["deuda_nominal"].median()),
                "mediana_deuda_real": _nativo(mes["deuda_real"].median()),
                "peor_grado_deuda": int(mes["peor_situacion"].max()),
                "tasa_mora_pct": round(float(mes["en_mora"].mean() * 100), 2),
                "variacion_deuda_real_abs": _nativo(abs_real),
                "variacion_deuda_real_pct": _nativo(pct_real),
                "variacion_deuda_nominal_abs": _nativo(abs_nom),
                "variacion_deuda_nominal_pct": _nativo(pct_nom),
                "tendencia_inflacion": tendencia,
            })
        else:
            for c in ("promedio_deuda_nominal", "promedio_deuda_real", "mediana_deuda_nominal",
                      "mediana_deuda_real", "peor_grado_deuda", "tasa_mora_pct",
                      "variacion_deuda_real_abs", "variacion_deuda_real_pct",
                      "variacion_deuda_nominal_abs", "variacion_deuda_nominal_pct"):
                fila[c] = None
            fila["tendencia_inflacion"] = None
        resultados.append(fila)
    return resultados


def distribucion_grados_deuda(largo_cendeu: pd.DataFrame, base_persona: pd.DataFrame,
                              idx=None, franja_edad=None, categoria_empleo=None,
                              rango_ingresos=None, tiene_vehiculo=None,
                              periodo=None, periodo_desde=None, periodo_hasta=None,
                              min_casos: int = MIN_CASOS_GRUPO) -> dict:
    """Distribuye observaciones y personas por grado BCRA 1 a 5 en el rango elegido.
    Privacidad: si n_personas < min_casos se ocultan conteos. Devuelve: totales y grados/pct."""
    personas = _filtrar_personas(base_persona, idx, franja_edad, categoria_empleo, rango_ingresos, tiene_vehiculo)
    ids = personas["idx"].dropna().astype(int).tolist()
    permitido, mostrar = _resumen_privacidad(len(ids), min_casos)
    desde, hasta = _rango_tiempo(periodo, periodo_desde, periodo_hasta)
    datos = _filtrar_datos(largo_cendeu, ids, desde, hasta)

    if not permitido:
        return {"n_personas": len(ids), "permitido": False, "mostrar_detalle": False,
                "observaciones_totales": 0, "grados": []}

    observaciones = datos[pd.to_numeric(datos["sit"], errors="coerce").between(1, 5)].copy()
    observaciones["sit"] = pd.to_numeric(observaciones["sit"], errors="coerce").astype(int)
    total = int(len(observaciones))
    grados = []
    for grado in range(1, 6):
        sub = observaciones[observaciones["sit"] == grado]
        grados.append({"grado": grado, "observaciones": int(len(sub)),
                       "personas": int(sub["idx"].nunique()),
                       "porcentaje_observaciones": round(len(sub) / total * 100, 2) if total else 0.0})
    return {"n_personas": len(ids), "permitido": True, "mostrar_detalle": True,
            "observaciones_totales": total, "grados": grados}


# Compatibilidad: alias de la consulta histórica añadida anteriormente.
def resumen_mora_por_persona_en_tiempo(largo_cendeu: pd.DataFrame, idx=None,
                                        periodo_desde: str = None,
                                        periodo_hasta: str = None,
                                        umbral_mora: int = UMBRAL_MORA) -> pd.DataFrame:
    """Mantiene una interfaz compacta por persona para compatibilidad histórica.
    Parámetros: largo CENDEU, idx único/lista, rango y umbral. Devuelve: resumen mora DataFrame."""
    ids = _normalizar_idx(idx)
    datos = _filtrar_datos(largo_cendeu, ids or largo_cendeu["idx"].dropna().astype(int).tolist(), periodo_desde, periodo_hasta)
    mes = _agregar_persona_mes(datos)
    if mes.empty:
        return pd.DataFrame(columns=["idx", "peor_situacion", "cantidad_moras", "periodos_evaluados", "en_mora"])
    mes["en_mora_umbral"] = mes["peor_situacion"] >= umbral_mora
    return (mes.groupby("idx", as_index=False).agg(peor_situacion=("peor_situacion", "max"),
            cantidad_moras=("en_mora_umbral", "sum"), periodos_evaluados=("periodo", "nunique"))
            .assign(en_mora=lambda d: d["peor_situacion"] >= umbral_mora))