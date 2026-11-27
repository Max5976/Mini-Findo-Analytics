import pandas as pd
from config import MIN_CASOS_GRUPO, UMBRAL_MORA


def _normalizar_idx(idx):
    if idx is None:
        return None
    if isinstance(idx, (list, tuple, set, pd.Series, pd.Index)):
        valores = list(idx)
    else:
        valores = [idx]
    return [int(v) for v in valores if str(v).strip() != ""]


def consultar(
    largo_cendeu: pd.DataFrame,
    base_persona: pd.DataFrame,
    idx=None,
    franja_edad=None,
    categoria_empleo=None,
    rango_ingresos=None,
    tiene_vehiculo=None,
    periodo=None,
    periodo_desde=None,
    periodo_hasta=None,
    min_casos: int = MIN_CASOS_GRUPO,
) -> dict:
    """Consulta reutilizable por uno o varios idx y/o filtros sociodemográficos y período/rango."""
    ids = _normalizar_idx(idx)
    personas = base_persona.copy()

    if ids:
        personas = personas[personas["idx"].isin(ids)]

    filtros = {
        "franja_edad": franja_edad,
        "categoria_empleo": categoria_empleo,
        "rango_ingresos": rango_ingresos,
        "tiene_vehiculo": tiene_vehiculo,
    }
    for columna, valor in filtros.items():
        if valor is not None:
            valores = valor if isinstance(valor, (list, tuple, set)) else [valor]
            personas = personas[personas[columna].isin(valores)]

    desde = periodo if periodo is not None else periodo_desde
    hasta = periodo if periodo is not None else periodo_hasta

    datos = largo_cendeu[largo_cendeu["idx"].isin(personas["idx"].tolist())].copy()
    if desde:
        datos = datos[datos["periodo"] >= desde]
    if hasta:
        datos = datos[datos["periodo"] <= hasta]

    if datos.empty:
        resumen = {
            "n_personas": int(len(personas)),
            "n_observaciones": 0,
            "mediana_deuda_nominal": None,
            "mediana_deuda_real": None,
            "tasa_mora_pct": None,
            "permitido": len(personas) >= min_casos,
            "mostrar_detalle": len(personas) >= min_casos,
        }
        return {"personas": personas[["idx"]].to_dict(orient="records"), "resumen": resumen}

    por_persona_periodo = (datos.groupby(["idx", "periodo"], as_index=False)
                           .agg(deuda_nominal=("monto_miles", lambda s: float(s.sum()) * 1000),
                                deuda_real=("monto_real", "sum"),
                                peor_situacion=("sit", "max")))
    por_persona_periodo["en_mora"] = por_persona_periodo["peor_situacion"] >= UMBRAL_MORA

    personas_detectadas = por_persona_periodo["idx"].nunique()
    permitido = personas_detectadas >= min_casos
    resumen = {
        "n_personas": int(personas_detectadas),
        "n_observaciones": int(len(por_persona_periodo)),
        "mediana_deuda_nominal": float(por_persona_periodo["deuda_nominal"].median()) if permitido else None,
        "mediana_deuda_real": float(por_persona_periodo["deuda_real"].median()) if permitido else None,
        "tasa_mora_pct": round(float(por_persona_periodo["en_mora"].mean() * 100), 2) if permitido else None,
        "permitido": permitido,
        "mostrar_detalle": permitido,
    }
    detalle = por_persona_periodo[["idx", "periodo", "deuda_nominal", "deuda_real", "en_mora"]].to_dict(orient="records") if permitido else []
    return {"personas": personas[["idx"]].to_dict(orient="records") if permitido else [], "detalle": detalle, "resumen": resumen}
