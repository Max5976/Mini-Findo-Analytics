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