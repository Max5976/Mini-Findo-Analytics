from pathlib import Path

RUTA_CENDEU = Path("cendeu_caba.csv")
RUTA_IPC = Path("ipc_mensual_indec.csv")
RUTA_SOCIO = Path("variables_sociodemograficas.xlsx")
RUTA_SALIDA_JSON = Path("datos_dashboard.json")

PERIODO_REFERENCIA = "2026-09"
UMBRAL_MORA = 3  # Situación >= 3 (más de 90 días de atraso)
MIN_CASOS_GRUPO = 30  # Mínimo de personas por segmento para mostrar detalle