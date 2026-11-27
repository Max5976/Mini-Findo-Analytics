import numpy as np
import pandas as pd
from config import PERIODO_REFERENCIA, RUTA_SOCIO


def _limpiar_columnas(df: pd.DataFrame) -> pd.DataFrame:
  df = df.copy()
  df.columns = (
      df.columns.astype(str)
      .str.strip()
      .str.lower()
      .str.replace(" ", "_", regex=False)
  )
  return df


def crear_franja_edad(edad: float) -> str:
  if pd.isna(edad) or edad < 18 or edad > 110:
    return "Revisar / Sin dato"
  if edad < 25:
    return "18-24"
  if edad < 35:
    return "25-34"
  if edad < 45:
    return "35-44"
  if edad < 60:
    return "45-59"
  return "60+"


def preparar_sociodemograficas(ruta_socio=RUTA_SOCIO) -> dict[str, pd.DataFrame]:
  hojas = pd.read_excel(ruta_socio, sheet_name=None)

  padron = _limpiar_columnas(hojas["Padrón"])
  empleo = _limpiar_columnas(hojas["Tipo de empleo e ingresos"])
  vehiculos = _limpiar_columnas(hojas["Vehículos"])

  # Edad al último mes de la serie (septiembre 2026)
  fecha_corte = pd.Timestamp(f"{PERIODO_REFERENCIA}-01") + pd.offsets.MonthEnd(
      0
  )
  fnac = pd.to_datetime(padron.get("fecha_nacimiento"), errors="coerce")
  padron["edad"] = (fecha_corte - fnac).dt.days / 365.25
  padron["franja_edad"] = padron["edad"].apply(crear_franja_edad)
  padron["sexo"] = padron.get("sexo", pd.Series(index=padron.index)).fillna(
      "Sin dato"
  )

  # Empleo: 1 fila por persona y etiqueta explícita cuando no hay dato registrado
  empleo = empleo.drop_duplicates(subset=["idx"]).copy()
  if "categorias" in empleo.columns:
    empleo["categoria_empleo"] = empleo["categorias"].fillna("Sin dato")
  else:
    empleo["categoria_empleo"] = "Sin dato"

  if "rango_ingresos" in empleo.columns:
    empleo["rango_ingresos"] = empleo["rango_ingresos"].fillna("Sin dato")
  else:
    empleo["rango_ingresos"] = "Sin dato"

  # Vehículos: limpia \N y agrupa a 1 fila por persona antes de cruzar
  if "valuacion_fiscal" in vehiculos.columns:
    vehiculos["valuacion_fiscal"] = pd.to_numeric(
        vehiculos["valuacion_fiscal"].replace("\\N", np.nan), errors="coerce"
    )

  vehiculos_agg = vehiculos.groupby("idx", as_index=False).agg(
      cant_vehiculos=("idx", "size"),
      valuacion_mediana=("valuacion_fiscal", "median"),
  )
  vehiculos_agg["tiene_vehiculo"] = np.where(
      vehiculos_agg["cant_vehiculos"] > 0, "Sí", "No"
  )

  return {
      "padron": padron,
      "empleo": empleo,
      "vehiculos": vehiculos_agg,
  }