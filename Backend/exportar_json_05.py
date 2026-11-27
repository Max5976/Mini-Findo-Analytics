import json
import math
from pathlib import Path
import numpy as np
import pandas as pd
from config import RUTA_SALIDA_JSON, MIN_CASOS_GRUPO, PERIODO_REFERENCIA


def _nativo(valor):
    if isinstance(valor, (np.integer,)):
        return int(valor)
    if isinstance(valor, (np.floating, float)):
        valor = float(valor)
        return valor if math.isfinite(valor) else None
    if isinstance(valor, (np.bool_, bool)):
        return bool(valor)
    if pd.isna(valor):
        return None
    return valor


def registros_nativos(df: pd.DataFrame) -> list[dict]:
    return [{c: _nativo(v) for c, v in fila.items()} for _, fila in df.iterrows()]


def _opciones(base: pd.DataFrame) -> dict:
    opciones = {}
    for c in ("franja_edad", "categoria_empleo", "rango_ingresos", "tiene_vehiculo"):
        if c in base.columns:
            opciones[c] = sorted([str(v) for v in base[c].dropna().unique()])
    return opciones


def construir_payload(base_persona: pd.DataFrame, segmentos: pd.DataFrame,
                      serie_mensual: pd.DataFrame,
                      largo_cendeu: pd.DataFrame = None) -> dict:
    """Construye el payload completo sin valores NaN ni tipos numpy/pandas."""
    kpis = {
        "total_personas": int(len(base_persona)),
        "tasa_mora_pct": round(float(base_persona["en_mora"].mean() * 100), 2),
        "mediana_deuda_real": _nativo(base_persona["deuda_total_real"].median()),
        "mediana_deuda_nominal": _nativo(base_persona["deuda_total_nominal"].median()),
        "periodo_referencia": PERIODO_REFERENCIA,
    }

    calidad = {
        "filas_padron": int(len(base_persona)),
        "idx_duplicados": int(base_persona["idx"].duplicated().sum()),
        "sin_dato_empleo": int((base_persona["categoria_empleo"] == "Sin dato").sum()),
        "sin_dato_ingresos": int((base_persona["rango_ingresos"] == "Sin dato").sum()),
        "edad_anomala_o_sin_dato": int((base_persona["franja_edad"] == "Revisar / Sin dato").sum()),
        "personas_fallecidas_marcadas": int(base_persona.get("fallecido", pd.Series(False, index=base_persona.index)).fillna(False).sum()),
    }

    return {
        "kpis_generales": kpis,
        "resumen_calidad": calidad,
        "opciones_filtros": _opciones(base_persona),
        "serie_mensual": registros_nativos(serie_mensual),
        "segmentos": registros_nativos(segmentos),
        "min_casos_grupo": int(MIN_CASOS_GRUPO),
    }


def exportar_json_dashboard(base_persona: pd.DataFrame, segmentos: pd.DataFrame,
                            serie_mensual: pd.DataFrame,
                            largo_cendeu: pd.DataFrame = None,
                            ruta_salida=RUTA_SALIDA_JSON) -> Path:
    payload = construir_payload(base_persona, segmentos, serie_mensual, largo_cendeu)
    ruta_salida = Path(ruta_salida)
    ruta_salida.parent.mkdir(parents=True, exist_ok=True)
    with ruta_salida.open("w", encoding="utf-8") as archivo:
        json.dump(payload, archivo, ensure_ascii=False, indent=2, allow_nan=False)
    return ruta_salida
