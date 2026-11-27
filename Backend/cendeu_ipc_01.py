import pandas as pd
from config import PERIODO_REFERENCIA, RUTA_CENDEU, RUTA_IPC, UMBRAL_MORA


def cargar_y_preparar_ipc(ruta_ipc=RUTA_IPC) -> pd.DataFrame:
  ipc = pd.read_csv(ruta_ipc)
  ipc.columns = ipc.columns.str.strip()
  ipc["periodo"] = ipc["periodo"].astype(str).str.strip()
  ipc["ipc_nivel_general"] = pd.to_numeric(
      ipc["ipc_nivel_general"], errors="coerce"
  )
  return ipc.dropna(subset=["periodo", "ipc_nivel_general"])


def transformar_cendeu_a_largo(
    ruta_cendeu=RUTA_CENDEU, ipc_df=None
) -> pd.DataFrame:
  if ipc_df is None:
    ipc_df = cargar_y_preparar_ipc()

  cendeu = pd.read_csv(ruta_cendeu, encoding="latin1", low_memory=False)
  cendeu.columns = cendeu.columns.str.strip()

  # Pasa sit_YYYY_MM y monto_YYYY_MM de columnas a filas
  largo = pd.wide_to_long(
      cendeu,
      stubnames=["sit", "monto"],
      i=["idx", "entidad"],
      j="periodo",
      sep="_",
      suffix=r"\d{4}_\d{2}",
  ).reset_index()

  largo["periodo"] = largo["periodo"].str.replace("_", "-", regex=False)
  largo["sit"] = pd.to_numeric(largo["sit"], errors="coerce").fillna(0)
  largo["monto"] = pd.to_numeric(largo["monto"], errors="coerce").fillna(0)

  # Excluye meses sin deuda (sit == 0 y monto == 0) para no distorsionar cálculos
  largo_activo = largo[(largo["sit"] > 0) | (largo["monto"] > 0)].copy()

  # Une por periodo y lleva todo a pesos constantes de PERIODO_REFERENCIA
  unido = largo_activo.merge(
      ipc_df[["periodo", "ipc_nivel_general"]], on="periodo", how="left"
  )
  ipc_base = ipc_df.loc[
      ipc_df["periodo"] == PERIODO_REFERENCIA, "ipc_nivel_general"
  ].item()
  unido["monto_real"] = (
      unido["monto"] * ipc_base / unido["ipc_nivel_general"]
  )
  return unido


def resumir_cendeu_por_persona(
    largo_ipc: pd.DataFrame, periodo=PERIODO_REFERENCIA
) -> pd.DataFrame:
  sub = largo_ipc[largo_ipc["periodo"] == periodo]
  resumen = (
      sub.groupby("idx", as_index=False)
      .agg(
          deuda_total_nominal=("monto", "sum"),
          deuda_total_real=("monto_real", "sum"),
          peor_situacion=("sit", "max"),
          cant_entidades=("entidad", "nunique"),
      )
      .assign(en_mora=lambda df: df["peor_situacion"] >= UMBRAL_MORA)
  )
  return resumen