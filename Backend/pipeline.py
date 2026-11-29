from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from cendeu_ipc_01 import cargar_y_preparar_ipc, resumir_cendeu_por_persona, transformar_cendeu_a_largo
from sociodemograficas_02 import preparar_sociodemograficas
from cruzar_y_agregar_03 import agregar_por_filtros, construir_base_persona
from exportar_json_05 import exportar_json_dashboard
from exportar_dashboard_06 import exportar_dashboard_web

def correr_pipeline():
    ipc = cargar_y_preparar_ipc()
    largo = transformar_cendeu_a_largo(ipc_df=ipc)
    cendeu_persona = resumir_cendeu_por_persona(largo)

    socio = preparar_sociodemograficas()
    base = construir_base_persona(socio["padron"], socio["empleo"], socio["vehiculos"], cendeu_persona)
    segmentos = agregar_por_filtros(base)
    serie = construir_serie_mensual(largo)

    salida = exportar_json_dashboard(base, segmentos, serie, largo)
    print(f"Listo: se generó {salida}")
    web = exportar_dashboard_web(base, largo)
    print(f"Listo: se generó {web} (tablero web)")
    return salida


if __name__ == "__main__":
    correr_pipeline()