# pipeline.py
from config import RUTA_SALIDA_JSON
from 01_cendeu_ipc import cargar_y_preparar_ipc, resumir_cendeu_por_persona, transformar_cendeu_a_largo
from 02_sociodemograficas import preparar_sociodemograficas
from 03_cruzar_y_agregar import agregar_por_filtros, construir_base_persona
from 04_exportar_json import exportar_json_dashboard


def construir_serie_mensual(largo_ipc):
  return (
      largo_ipc.groupby("periodo", as_index=False)
      .agg(
          mediana_nominal=("monto", "median"),
          mediana_real=("monto_real", "median"),
          tasa_mora_pct=("sit", lambda s: round((s >= 3).mean() * 100, 2)),
      )
      .sort_values("periodo")
  )


def correr_pipeline():
  ipc = cargar_y_preparar_ipc()
  largo_ipc = transformar_cendeu_a_largo(ipc_df=ipc)
  cendeu_persona = resumir_cendeu_por_persona(largo_ipc)

  socio = preparar_sociodemograficas()
  base = construir_base_persona(
      socio["padron"], socio["empleo"], socio["vehiculos"], cendeu_persona
  )
  segmentos = agregar_por_filtros(base)
  serie = construir_serie_mensual(largo_ipc)

  exportar_json_dashboard(base, segmentos, serie)
  print(f"Listo: se generó {RUTA_SALIDA_JSON}")


if __name__ == "__main__":
  correr_pipeline()