from pathlib import Path

# La raíz del proyecto es el directorio padre de Backend/, independientemente
# del directorio desde el que se invoque pipeline.py.
BACKEND_DIR = Path(__file__).resolve().parent
PROYECTO_DIR = BACKEND_DIR.parent

RUTA_CENDEU = PROYECTO_DIR / "cendeu_caba.csv"
RUTA_IPC = PROYECTO_DIR / "ipc_mensual_indec.csv"
RUTA_SOCIO = PROYECTO_DIR / "variables_sociodemograficas.xlsx"
RUTA_SALIDA_JSON = PROYECTO_DIR / "datos_dashboard.json"

# Compatibilidad con versiones anteriores que ubicaban las entradas en Backend/
if not RUTA_CENDEU.exists() and (BACKEND_DIR / RUTA_CENDEU.name).exists():
    RUTA_CENDEU = BACKEND_DIR / RUTA_CENDEU.name
if not RUTA_IPC.exists() and (BACKEND_DIR / RUTA_IPC.name).exists():
    RUTA_IPC = BACKEND_DIR / RUTA_IPC.name
if not RUTA_SOCIO.exists() and (BACKEND_DIR / RUTA_SOCIO.name).exists():
    RUTA_SOCIO = BACKEND_DIR / RUTA_SOCIO.name

PERIODO_REFERENCIA = "2026-09"
UMBRAL_MORA = 3  # Situación BCRA >= 3: mora superior a 90 días
MIN_CASOS_GRUPO = 30

MESES_SERIE = [
    f"{ano}-{mes:02d}"
    for ano in (2024, 2025, 2026)
    for mes in (
        range(10, 13) if ano == 2024 else
        range(1, 13) if ano == 2025 else
        range(1, 10)
    )
]

# Tablero web (carpeta que publica GitHub Pages)
CARPETA_DOCS = PROYECTO_DIR / "docs"
RUTA_SALIDA_JS = CARPETA_DOCS / "datos.js"
