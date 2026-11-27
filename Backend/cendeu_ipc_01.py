import re
import pandas as pd
from config import PERIODO_REFERENCIA, RUTA_CENDEU, RUTA_IPC, UMBRAL_MORA


def cargar_y_preparar_ipc(ruta_ipc=RUTA_IPC) -> pd.DataFrame:
    """Carga IPC, normaliza periodo e identifica el nivel general por nombre o posición."""
    ipc = pd.read_csv(ruta_ipc)
    ipc.columns = ipc.columns.astype(str).str.strip().str.lower().str.replace(" ", "_", regex=False)

    periodo_col = "periodo" if "periodo" in ipc.columns else next(
        (c for c in ipc.columns if c in ("fecha", "mes", "mes_anio") or c.startswith("anio")), None
    )
    valor_col = "ipc_nivel_general" if "ipc_nivel_general" in ipc.columns else next(
        (c for c in ipc.columns if "ipc" in c and ("nivel" in c or "general" in c)), None
    )
    if periodo_col is None:
        raise ValueError("El CSV de IPC debe incluir una columna de periodo/mes.")
    if valor_col is None:
        raise ValueError("El CSV de IPC debe incluir el nivel general del IPC.")

    out = pd.DataFrame({
        "periodo": ipc[periodo_col].astype(str).str.strip().str[:7].str.replace("_", "-", regex=False),
        "ipc_nivel_general": pd.to_numeric(ipc[valor_col], errors="coerce"),
    })
    return out.dropna(subset=["periodo", "ipc_nivel_general"])


def transformar_cendeu_a_largo(ruta_cendeu=RUTA_CENDEU, ipc_df=None) -> pd.DataFrame:
    """Convierte las columnas mensuales sit/monto a largo y ajusta montos a 2026-09; excluye ausencia (0)."""
    if ipc_df is None:
        ipc_df = cargar_y_preparar_ipc()

    # El CSV viene en UTF-8 con BOM; con latin1 la columna idx queda como 'ï»¿idx' y el pipeline falla.
    cendeu = pd.read_csv(ruta_cendeu, encoding="utf-8-sig", low_memory=False)
    cendeu.columns = cendeu.columns.astype(str).str.strip()
    cendeu.columns = cendeu.columns.str.replace(r"\s+", "_", regex=True)

    ids = [c for c in ("idx", "entidad") if c in cendeu.columns]
    if "idx" not in ids:
        raise ValueError("CENDEU debe contener la columna idx.")

    periodos = set()
    for col in cendeu.columns:
        match = re.search(r"(202[45]|2026)[_-](10|11|12|0[1-9])$", col)
        if match:
            periodos.add(match.group(1) + "-" + match.group(2).zfill(2))

    filas = []
    for periodo in sorted(periodos):
        prefijo = periodo.replace("-", "_")
        col_sit = next((c for c in cendeu.columns if c.lower().startswith("sit_") and c.endswith(prefijo)), None)
        col_monto = next((c for c in cendeu.columns if c.lower().startswith("monto_") and c.endswith(prefijo)), None)
        if col_sit is None or col_monto is None:
            continue
        bloque = cendeu[ids + [col_sit, col_monto]].copy()
        bloque = bloque.rename(columns={col_sit: "sit", col_monto: "monto_miles"})
        bloque["periodo"] = periodo
        filas.append(bloque)

    if not filas:
        raise ValueError("No se encontraron las 24 columnas mensuales sit_YYYY_MM / monto_YYYY_MM.")

    largo = pd.concat(filas, ignore_index=True)
    largo["idx"] = pd.to_numeric(largo["idx"], errors="coerce")
    largo["sit"] = pd.to_numeric(largo["sit"], errors="coerce").fillna(0)
    largo["monto_miles"] = pd.to_numeric(largo["monto_miles"], errors="coerce").fillna(0)

    largo = largo[(largo["sit"] > 0) | (largo["monto_miles"] > 0)].copy()
    largo = largo.merge(ipc_df[["periodo", "ipc_nivel_general"]], on="periodo", how="left")

    base = ipc_df.loc[ipc_df["periodo"] == PERIODO_REFERENCIA, "ipc_nivel_general"]
    if base.empty:
        raise ValueError(f"No existe IPC para el mes de referencia {PERIODO_REFERENCIA}.")
    ipc_base = float(base.iloc[0])

    largo["monto"] = largo["monto_miles"]
    largo["monto_real_miles"] = largo["monto_miles"] * ipc_base / largo["ipc_nivel_general"]
    largo["monto_real"] = largo["monto_real_miles"] * 1000
    largo["mora"] = largo["sit"] >= UMBRAL_MORA

    if largo["ipc_nivel_general"].isna().any():
        largo = largo.dropna(subset=["ipc_nivel_general"])
    return largo


def resumir_cendeu_por_persona(largo_ipc: pd.DataFrame, periodo=PERIODO_REFERENCIA) -> pd.DataFrame:
    """Resume deuda y mora por persona para un mes exacto."""
    sub = largo_ipc[largo_ipc["periodo"] == periodo]
    return (
        sub.assign(monto_nominal=lambda d: d["monto_miles"] * 1000)
        .groupby("idx", as_index=False)
        .agg(
            deuda_total_nominal=("monto_nominal", "sum"),
            deuda_total_real=("monto_real", "sum"),
            peor_situacion=("sit", "max"),
            cant_entidades=("entidad", "nunique") if "entidad" in sub.columns else ("idx", "nunique"),
        )
        .assign(en_mora=lambda df: df["peor_situacion"] >= UMBRAL_MORA)
    )