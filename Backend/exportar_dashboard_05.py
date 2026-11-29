"""Datos agregados para el tablero web (docs/index.html).

Sobre la base del pipeline arma:
  - agrupaciones de empleo e ingresos (61 y 34 valores crudos son demasiados para un filtro),
  - un "cubo" con TODAS las combinaciones de filtros (las medianas no se pueden sumar),
  - la evolución mensual, total y por grupo,
y lo escribe en docs/datos.js. Los grupos con menos de MIN_CASOS_GRUPO personas no se exportan
y no sale ninguna fila de persona ni idx.
"""
import json
import re
from itertools import combinations

import numpy as np
import pandas as pd
from config import (
    MESES_SERIE,
    MIN_CASOS_GRUPO,
    PERIODO_REFERENCIA,
    RUTA_SALIDA_JS,
    UMBRAL_MORA,
)

TODOS = "Todos"
# columna de la base -> nombre corto en el JSON
DIMS = {
    "franja_edad": "edad",
    "tipo_empleo": "empleo",
    "banda_ingresos": "ingresos",
    "tiene_vehiculo": "vehiculo",
}
ORDEN_EDAD = ["18-24", "25-34", "35-44", "45-59", "60+", "Revisar / Sin dato"]
ORDEN_EMPLEO = [
    "Relación de dependencia", "Monotributo", "Responsable inscripto", "Jubilado/a",
    "Más de una categoría", "Otros", "Sin dato",
]
# (límite inferior en pesos, etiqueta)
BANDAS_INGRESOS = [
    (0, "Hasta $500 mil"), (500_000, "$500 mil a $1 M"), (1_000_000, "$1 a $2 M"),
    (2_000_000, "$2 a $3 M"), (3_000_000, "$3 a $5 M"), (5_000_000, "$5 a $10 M"),
    (10_000_000, "$10 M o más"),
]
ORDEN_INGRESOS = [b for _, b in BANDAS_INGRESOS] + ["Sin dato"]
# tramos de deuda real en miles de pesos de sep-2026
CORTES_DEUDA = [100, 300, 1000, 3000, 10000, 30000]
ETIQUETAS_DEUDA = [
    "Menos de $100 mil", "$100 a $300 mil", "$300 mil a $1 M", "$1 a $3 M",
    "$3 a $10 M", "$10 a $30 M", "$30 M o más",
]


def agrupar_empleo(categoria) -> str:
    """61 combinaciones de CATEGORIAS -> 7 tipos de empleo para el filtro."""
    if pd.isna(categoria) or categoria == "Sin dato":
        return "Sin dato"
    c = str(categoria).strip()
    if "|" in c:
        return "Más de una categoría"
    c = c.lower()
    if c.startswith("monotributo"):
        return "Monotributo"
    if "dependencia" in c:
        return "Relación de dependencia"
    if c.startswith("jubilado"):
        return "Jubilado/a"
    if "responsable" in c:
        return "Responsable inscripto"
    return "Otros"


def agrupar_ingresos(rango) -> str:
    """Texto '1.000.000 - 1.500.000' -> banda ordenada. Valores raros -> Sin dato."""
    if pd.isna(rango):
        return "Sin dato"
    texto = str(rango).strip()
    if texto.startswith("<"):
        return BANDAS_INGRESOS[0][1]
    m = re.match(r"^(?:>=\s*)?(\d{1,3}(?:\.\d{3})*)\b", texto)
    if not m:  # ej. 'Buenos Aires' o '3167533.0' colados en la columna
        return "Sin dato"
    piso = int(m.group(1).replace(".", ""))
    etiqueta = BANDAS_INGRESOS[0][1]
    for limite, nombre in BANDAS_INGRESOS:
        if piso >= limite:
            etiqueta = nombre
    return etiqueta


def preparar_base_dashboard(base: pd.DataFrame) -> pd.DataFrame:
    base = base.copy()
    base["tipo_empleo"] = base["categoria_empleo"].map(agrupar_empleo)
    base["banda_ingresos"] = base["rango_ingresos"].map(agrupar_ingresos)
    base["con_deuda"] = base["cant_entidades"] > 0
    # el pipeline trabaja en pesos; el tablero muestra miles de pesos de sep-2026
    base["deuda_real_miles"] = base["deuda_total_real"] / 1000
    base["deuda_nominal_miles"] = base["deuda_total_nominal"] / 1000
    return base


def _resumir(g: pd.DataFrame) -> dict:
    cd = g[g["con_deuda"]]
    real = cd["deuda_real_miles"].to_numpy()
    tramo = np.searchsorted(CORTES_DEUDA, real, side="right")
    ent = cd["cant_entidades"]
    sin_dato = len(cd) == 0
    return {
        "n": len(g),
        "con_deuda": len(cd),
        "en_mora": int(g["en_mora"].sum()),
        "mediana_real": None if sin_dato else round(float(np.median(real)), 1),
        "mediana_nominal": None if sin_dato else round(float(cd["deuda_nominal_miles"].median()), 1),
        "mediana_entidades": None if sin_dato else float(ent.median()),
        "hist_deuda": np.bincount(tramo, minlength=len(ETIQUETAS_DEUDA)).tolist(),
        "situaciones": [int((cd["peor_situacion"] == k).sum()) for k in range(1, 6)],
        "entidades": [int((ent == k).sum()) for k in range(1, 5)] + [int((ent >= 5).sum())],
    }


def construir_cubo(base: pd.DataFrame, min_casos: int = MIN_CASOS_GRUPO) -> list[dict]:
    """Agregados exactos para TODAS las combinaciones de filtros (2^4 = 16 agrupaciones)."""
    cols = list(DIMS)
    filas = []
    for k in range(len(cols) + 1):
        for sub in combinations(cols, k):
            grupos = base.groupby(list(sub)) if sub else [((), base)]
            for clave, g in grupos:
                if len(g) < min_casos:
                    continue
                clave = clave if isinstance(clave, tuple) else (clave,)
                fila = {DIMS[c]: TODOS for c in cols}
                fila.update({DIMS[c]: v for c, v in zip(sub, clave)})
                filas.append({**fila, **_resumir(g)})
    return filas


def _serie(mensual: pd.DataFrame, n_total: int) -> dict:
    """Por mes y por persona: cuántas deben, cuántas están en mora y medianas."""
    mensual = mensual.assign(en_mora=mensual["peor_situacion"] >= UMBRAL_MORA)
    s = (mensual.groupby("periodo")
         .agg(con_deuda=("idx", "count"), en_mora=("en_mora", "sum"),
              mediana_real=("deuda_real", "median"), mediana_nominal=("deuda_nominal", "median"))
         .reset_index().sort_values("periodo"))
    s["mediana_real"] = s["mediana_real"].round(1)
    s["mediana_nominal"] = s["mediana_nominal"].round(1)
    return {"n": int(n_total), "meses": s.to_dict(orient="records")}


def construir_series(largo: pd.DataFrame, base: pd.DataFrame):
    mensual = (largo.groupby(["periodo", "idx"], as_index=False)
               .agg(peor_situacion=("sit", "max"), deuda_nominal=("monto_miles", "sum"),
                    deuda_real=("monto_real", "sum")))
    mensual["deuda_real"] = mensual["deuda_real"] / 1000  # pesos -> miles de pesos
    mensual = mensual.merge(base[["idx", *DIMS]], on="idx")
    general = _serie(mensual, len(base))
    por_grupo = {}
    for col, nombre in DIMS.items():
        por_grupo[nombre] = {}
        for valor, sub in mensual.groupby(col):
            n = int((base[col] == valor).sum())
            if n >= MIN_CASOS_GRUPO:
                por_grupo[nombre][valor] = _serie(sub, n)
    return general, por_grupo


def exportar_dashboard_web(base_persona: pd.DataFrame, largo: pd.DataFrame, ruta=RUTA_SALIDA_JS):
    base = preparar_base_dashboard(base_persona)
    cubo = construir_cubo(base)
    general, por_grupo = construir_series(largo, base)

    total = next(f for f in cubo if all(f[d] == TODOS for d in DIMS.values()))
    # Chequeo mínimo: la fila "Todos" tiene que ser la muestra completa y no puede haber grupos chicos
    assert total["n"] == 50000, f"Se esperaban 50.000 personas y hay {total['n']}"
    assert all(f["n"] >= MIN_CASOS_GRUPO for f in cubo), "Hay un grupo chico en el cubo"

    payload = {
        "meta": {
            "periodo_referencia": PERIODO_REFERENCIA,
            "umbral_mora": UMBRAL_MORA,
            "min_casos": MIN_CASOS_GRUPO,
            "periodos": MESES_SERIE,
            "fallecidos": int(base["fallecido"].sum()) if "fallecido" in base.columns else 0,
            "etiquetas_deuda": ETIQUETAS_DEUDA,
            "orden": {"edad": ORDEN_EDAD, "empleo": ORDEN_EMPLEO, "ingresos": ORDEN_INGRESOS, "vehiculo": ["Sí", "No"]},
        },
        "serie_mensual": general,
        "serie_por_grupo": por_grupo,
        "cubo": cubo,
    }
    ruta.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    ruta.write_text(f"window.DATOS={texto};\n", encoding="utf-8")
    return ruta
