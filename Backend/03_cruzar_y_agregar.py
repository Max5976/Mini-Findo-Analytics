import pandas as pd
from config import MIN_CASOS_GRUPO


def construir_base_persona(
    padron: pd.DataFrame,
    empleo: pd.DataFrame,
    vehiculos_agg: pd.DataFrame,
    cendeu_persona: pd.DataFrame,
) -> pd.DataFrame:
  base = (
      padron.merge(cendeu_persona, on="idx", how="left")
      .merge(empleo, on="idx", how="left", suffixes=("", "_empleo"))
      .merge(vehiculos_agg, on="idx", how="left")
  )

  base["deuda_total_nominal"] = base["deuda_total_nominal"].fillna(0.0)
  base["deuda_total_real"] = base["deuda_total_real"].fillna(0.0)
  base["peor_situacion"] = base["peor_situacion"].fillna(0).astype(int)
  base["cant_entidades"] = base["cant_entidades"].fillna(0).astype(int)
  base["en_mora"] = base["en_mora"].fillna(False).astype(bool)

  base["categoria_empleo"] = base["categoria_empleo"].fillna("Sin dato")
  base["rango_ingresos"] = base["rango_ingresos"].fillna("Sin dato")
  base["cant_vehiculos"] = base["cant_vehiculos"].fillna(0).astype(int)
  base["tiene_vehiculo"] = base["tiene_vehiculo"].fillna("No")

  if len(base) != 50000:
    print(
        f"Aviso: se esperaban 50.000 filas en base_persona y hay {len(base)}."
    )
  return base


def agregar_por_filtros(
    base: pd.DataFrame,
    cols_filtro: list[str] | None = None,
    min_casos: int = MIN_CASOS_GRUPO,
) -> pd.DataFrame:
  if cols_filtro is None:
    cols_filtro = [
        "franja_edad",
        "categoria_empleo",
        "rango_ingresos",
        "tiene_vehiculo",
    ]

  disponibles = [c for c in cols_filtro if c in base.columns]
  agrupado = (
      base.groupby(disponibles, dropna=False, as_index=False)
      .agg(
          n_personas=("idx", "count"),
          n_en_mora=("en_mora", "sum"),
          mediana_deuda_real=("deuda_total_real", "median"),
          mediana_deuda_nominal=("deuda_total_nominal", "median"),
      )
      .assign(
          tasa_mora_pct=lambda df: (
              df["n_en_mora"] / df["n_personas"] * 100
          ).round(2),
          mostrar_detalle=lambda df: df["n_personas"] >= min_casos,
      )
  )
  return agrupado