# exportar_json.py
import json
import pandas as pd
from config import RUTA_SALIDA_JSON


def exportar_json_dashboard(
    base_persona: pd.DataFrame,
    segmentos: pd.DataFrame,
    serie_mensual: pd.DataFrame,
    ruta_salida=RUTA_SALIDA_JSON,
) -> None:
    kpis_generales = {
        "total_personas": int(len(base_persona)),
        "tasa_mora_pct": round(float(base_persona["en_mora"].mean() * 100), 2),
        "mediana_deuda_real": float(base_persona["deuda_total_real"].median()),
        "mediana_deuda_nominal": float(
            base_persona["deuda_total_nominal"].median()
        ),
    }

    payload = {
        "kpis_generales": kpis_generales,
        "serie_mensual": serie_mensual.to_dict(orient="records"),
        "segmentos": segmentos.to_dict(orient="records"),
    }

    with open(ruta_salida, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

# Compatibilidad hacia atrás: usa el exportador estructurado exportar_json_05.py.
from exportar_json_05 import construir_payload, exportar_json_dashboard

__all__ = ["construir_payload", "exportar_json_dashboard"]