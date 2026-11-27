import re
import numpy as np
import pandas as pd
from config import PERIODO_REFERENCIA, RUTA_SOCIO


def _normalizar_columna(texto: object) -> str:
    texto = re.sub(r"[^0-9a-zA-Z]+", "_", str(texto).strip().lower())
    return texto.strip("_")


def _limpiar_columnas(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df.columns = [_normalizar_columna(c) for c in df.columns]
    for c in df.columns:
        if df[c].dtype == "object":
            df[c] = df[c].replace(r"^\\N$", np.nan, regex=True)
            df[c] = df[c].replace(r"^\s*$", np.nan, regex=True)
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
    """Prepara las tres hojas y deja una única fila de empleo y vehículos por idx."""
    hojas = pd.read_excel(ruta_socio, sheet_name=None)
    padron = _limpiar_columnas(hojas["Padrón"])
    empleo = _limpiar_columnas(hojas["Tipo de empleo e ingresos"])
    vehiculos = _limpiar_columnas(hojas["Vehículos"])

    if "idx" not in padron.columns:
        raise ValueError("La hoja Padrón debe contener idx.")
    padron["idx"] = pd.to_numeric(padron["idx"], errors="coerce")

    fecha_nac_col = next(
        (c for c in padron.columns if "nacimiento" in c or c in ("fecha_nac", "fnac")),
        None,
    )
    fecha_corte = pd.Timestamp(PERIODO_REFERENCIA + "-01") + pd.offsets.MonthEnd(0)
    if fecha_nac_col:
        fnac = pd.to_datetime(padron[fecha_nac_col], errors="coerce", dayfirst=True)
        padron["edad_calculada"] = ((fecha_corte - fnac).dt.days / 365.25).round(1)
    else:
        padron["edad_calculada"] = np.nan

    edad_col = next((c for c in padron.columns if c in ("edad", "age")), None)
    if edad_col:
        edad_reporte = pd.to_numeric(padron[edad_col], errors="coerce")
        padron["edad"] = edad_reporte.where(edad_reporte.between(0, 130), np.nan)
        padron["edad"] = padron["edad"].where(padron["edad"].notna(), padron["edad_calculada"])
    else:
        padron["edad"] = padron["edad_calculada"]

    anomalias = pd.Series("", index=padron.index, dtype="object")
    anomalias.loc[padron["edad"] < 18] = "edad_fuera_de_rango;"
    anomalias.loc[padron["edad"] > 110] = anomalias.loc[padron["edad"] > 110].astype(str) + "edad_extrema;"

    fallecido_col = next(
        (c for c in padron.columns if "fallec" in c or c in ("estado_vital", "deceso")),
        None,
    )
    if fallecido_col:
        marca = padron[fallecido_col].astype("string").str.strip().str.lower()
        fallecido = marca.isin(["si", "sí", "1", "true", "fallecido", "difunto"])
        padron["fallecido"] = fallecido
        anomalias.loc[fallecido] = anomalias.loc[fallecido].astype(str) + "fallecido;"
    else:
        padron["fallecido"] = False
    padron["edad"] = padron["edad"].where(padron["edad"].between(18, 110), np.nan)
    padron["franja_edad"] = padron["edad"].apply(crear_franja_edad)
    padron["anomalías_calidad"] = anomalias.str.strip(";")

    empleo["idx"] = pd.to_numeric(empleo["idx"], errors="coerce")
    cat_col = next(
        (c for c in empleo.columns if c in ("categoria_empleo", "categorias", "categoria") or c.startswith("tipo_empleo")),
        None,
    )
    ingreso_col = next(
        (c for c in empleo.columns if "rango_ingreso" in c or "ingreso" in c and "rango" in c),
        None,
    )

    empleo["categoria_empleo"] = empleo[cat_col].astype("string").str.strip() if cat_col else pd.Series(pd.NA, index=empleo.index)
    empleo["rango_ingresos"] = empleo[ingreso_col].astype("string").str.strip() if ingreso_col else pd.Series(pd.NA, index=empleo.index)

    for c in ("categoria_empleo", "rango_ingresos"):
        empleo[c] = empleo[c].replace(r"(?i)^((desconocido|sin dato|n/?a|\\N))$", pd.NA, regex=True)
        empleo[c] = empleo[c].fillna("Sin dato")

    empleo = empleo.drop_duplicates(subset=["idx"], keep="first")

    vehiculos["idx"] = pd.to_numeric(vehiculos["idx"], errors="coerce")
    valor_col = next(
        (c for c in vehiculos.columns if "valuacion" in c or c in ("valor", "avaluo", "avalúo")),
        None,
    )
    if valor_col:
        vehiculos[valor_col] = pd.to_numeric(vehiculos[valor_col].replace(r"^\\N$", np.nan, regex=True), errors="coerce")

    vehiculos_agg = vehiculos.groupby("idx", as_index=False).agg(
        cant_vehiculos=("idx", "size") if "idx" in vehiculos.columns else ("idx", "count"),
        **({"valuacion_mediana": (valor_col, "median")} if valor_col else {})
    )
    vehiculos_agg["tiene_vehiculo"] = np.where(vehiculos_agg["cant_vehiculos"] > 0, "Sí", "No")

    return {"padron": padron, "empleo": empleo[["idx", "categoria_empleo", "rango_ingresos"]], "vehiculos": vehiculos_agg}