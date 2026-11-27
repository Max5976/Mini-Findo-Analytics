import json
import math
from pathlib import Path
import numpy as np
import pandas as pd
from config import RUTA_SALIDA_JSON, MIN_CASOS_GRUPO, PERIODO_REFERENCIA


def _nativo(valor):
    """Normaliza una escala a tipos JSON puros y convierte NaN/infinito en None.
    Parámetros: valor escalar. Devuelve: int, float, bool, str o None."""
    if hasattr(valor, "item"):
        try:
            valor = valor.item()
        except (AttributeError, ValueError):
            pass
    if isinstance(valor, bool):
        return bool(valor)
    if isinstance(valor, (int, np.integer)):
        return int(valor)
    if isinstance(valor, (float, np.floating)):
        valor = float(valor)
        return valor if math.isfinite(valor) else None
    if pd.isna(valor):
        return None
    return str(valor) if not isinstance(valor, (str, int, float, bool, type(None))) else valor


def registros_nativos(df: pd.DataFrame) -> list[dict]:
    """Convierte filas de un DataFrame en diccionarios Python completamente serializables.
    Parámetros: DataFrame. Devuelve: lista de dict nativos sin NaN ni tipos pandas/numpy."""
    return [{c: _nativo(v) for c, v in fila.items()} for _, fila in df.iterrows()]


def _opciones(base: pd.DataFrame) -> dict:
    """Extrae las opciones disponibles de las dimensiones usadas por el frontend.
    Parámetros: base_persona. Devuelve: dict de listas ordenadas de categorías."""
    opciones = {}
    for c in ("franja_edad", "categoria_empleo", "rango_ingresos", "tiene_vehiculo"):
        if c in base.columns:
            opciones[c] = sorted({str(v) for v in base[c].dropna().unique()})
    return opciones


def construir_payload(base_persona: pd.DataFrame, segmentos: pd.DataFrame,
                      serie_mensual: pd.DataFrame,
                      largo_cendeu: pd.DataFrame = None) -> dict:
    """Construye el payload React completo con KPIs, calidad, evolución y comparaciones.
    Usa min_casos=30 y convierte todo a tipos nativos. Devuelve: dict serializable con allow_nan=False."""
    kpis = {
        "total_personas": int(len(base_persona)),
        "tasa_mora_pct": _nativo(round(float(base_persona["en_mora"].mean() * 100), 2)),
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

    resumen_tiempo = None
    evolucion = []
    comparaciones = {}
    distribucion = None
    if largo_cendeu is not None:
        from busquedas_04 import (resumen_metricas_en_tiempo, evolucion_en_tiempo,
                                  comparar_grupos_en_tiempo, distribucion_grados_deuda)
        resumen_tiempo = resumen_metricas_en_tiempo(
            largo_cendeu, base_persona, min_casos=MIN_CASOS_GRUPO
        )
        evolucion = evolucion_en_tiempo(
            largo_cendeu, base_persona, min_casos=MIN_CASOS_GRUPO
        ).get("evolucion", [])
        for dimension in ("franja_edad", "categoria_empleo", "rango_ingresos", "tiene_vehiculo"):
            if dimension in base_persona.columns:
                comparaciones[dimension] = comparar_grupos_en_tiempo(
                    largo_cendeu, base_persona, dimension, min_casos=MIN_CASOS_GRUPO
                )
        distribucion = distribucion_grados_deuda(
            largo_cendeu, base_persona, min_casos=MIN_CASOS_GRUPO
        )

    return {
        "kpis_generales": kpis,
        "resumen_calidad": calidad,
        "opciones_filtros": _opciones(base_persona),
        "serie_mensual": registros_nativos(serie_mensual),
        "segmentos": registros_nativos(segmentos),
        "resumen_agregado_tiempo": resumen_tiempo,
        "evolucion_temporal": evolucion,
        "comparacion_grupos_tiempo": comparaciones,
        "distribucion_grados_deuda": distribucion,
        "min_casos_grupo": int(MIN_CASOS_GRUPO),
    }


def exportar_json_dashboard(base_persona: pd.DataFrame, segmentos: pd.DataFrame,
                            serie_mensual: pd.DataFrame,
                            largo_cendeu: pd.DataFrame = None,
                            ruta_salida=RUTA_SALIDA_JSON) -> Path:
    """Exporta el payload completo a datos_dashboard.json sin NaN ni objetos no serializables.
    Parámetros: base, segmentos, serie, largo CENDEU y ruta opcional.
    Reglas: permite valores sensibles solo con al menos 30 personas. Devuelve: Path creado."""
    payload = construir_payload(base_persona, segmentos, serie_mensual, largo_cendeu)
    ruta_salida = Path(ruta_salida)
    ruta_salida.parent.mkdir(parents=True, exist_ok=True)
    with ruta_salida.open("w", encoding="utf-8") as archivo:
        json.dump(payload, archivo, ensure_ascii=False, indent=2, allow_nan=False)
    return ruta_salida
