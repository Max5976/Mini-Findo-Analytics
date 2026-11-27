import numpy as np
import pandas as pd
from config import MIN_CASOS_GRUPO


def construir_base_persona(
    padron: pd.DataFrame,
    empleo: pd.DataFrame,
    vehiculos_agg: pd.DataFrame,
    cendeu_persona: pd.DataFrame,
) -> pd.DataFrame:
    """Cruza las hojas desde Padrón con left merge para conservar las 50.000 personas."""
    padron = padron.copy()
    padron["idx"] = pd.to_numeric(padron["idx"], errors="coerce")
    empleo = empleo.drop_duplicates("idx", keep="first")
    vehiculos_agg = vehiculos_agg.drop_duplicates("idx", keep="first")

    base = padron.merge(cendeu_persona, on="idx", how="left")
    base = base.merge(empleo, on="idx", how="left", suffixes=("", "_empleo"))
    base = base.merge(vehiculos_agg, on="idx", how="left")

    for c in ("deuda_total_nominal", "deuda_total_real"):
        base[c] = pd.to_numeric(base[c], errors="coerce").fillna(0.0)
    base["peor_situacion"] = pd.to_numeric(base["peor_situacion"], errors="coerce").fillna(0).astype(int)
    base["cant_entidades"] = pd.to_numeric(base["cant_entidades"], errors="coerce").fillna(0).astype(int)
    base["en_mora"] = base["en_mora"].fillna(False).astype(bool)
    base["categoria_empleo"] = base["categoria_empleo"].fillna("Sin dato")
    base["rango_ingresos"] = base["rango_ingresos"].fillna("Sin dato")
    base["cant_vehiculos"] = pd.to_numeric(base["cant_vehiculos"], errors="coerce").fillna(0).astype(int)
    base["tiene_vehiculo"] = np.where(base["cant_vehiculos"] > 0, "Sí", "No")

    if len(base) != 50000:
        print(f"Aviso de calidad: se esperaban 50.000 personas y se conservaron {len(base)} filas.")
    if base["idx"].duplicated().any():
        raise ValueError("La base final tiene índices duplicados; revise el Padrón y los cruces.")
    return base


def agregar_por_filtros(
    base: pd.DataFrame,
    cols_filtro=None,
    min_casos: int = MIN_CASOS_GRUPO,
) -> pd.DataFrame:
    """Agrega personas por combinación de filtros y aplica la marca de privacidad."""
    if cols_filtro is None:
        cols_filtro = ["franja_edad", "categoria_empleo", "rango_ingresos", "tiene_vehiculo"]
    disponibles = [c for c in cols_filtro if c in base.columns]
    if not disponibles:
        return pd.DataFrame()

    agrupado = (base.groupby(disponibles, dropna=False, as_index=False)
                .agg(n_personas=("idx", "nunique"),
                     n_en_mora=("en_mora", "sum"),
                     mediana_deuda_real=("deuda_total_real", "median"),
                     mediana_deuda_nominal=("deuda_total_nominal", "median")))
    agrupado["tasa_mora_pct"] = (agrupado["n_en_mora"] / agrupado["n_personas"] * 100).round(2)
    agrupado["permitido"] = agrupado["n_personas"] >= min_casos
    agrupado["mostrar_detalle"] = agrupado["permitido"]
    agrupado.loc[~agrupado["permitido"], ["n_en_mora", "mediana_deuda_real",
                                          "mediana_deuda_nominal", "tasa_mora_pct"]] = np.nan
    return agrupado