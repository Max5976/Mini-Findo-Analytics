# Findo — análisis CENDEU + IPC + variables sociodemográficas

## Organización de `Backend/`

- `config.py`: rutas absolutas basadas en `Path(__file__)`, periodo de referencia, umbral de mora y mínimo de privacidad.
- `cendeu_ipc_01.py`: carga/limpia IPC y CENDEU; convierte las 24 columnas mensuales a largo; excluye cero sin deuda; ajusta montos a pesos constantes de 2026-09 y calcula mora BCRA.
- `sociodemograficas_02.py`: normaliza las hojas Padrón, empleo/ingresos y Vehículos; limpia `\N`; calcula franjas de edad y marca anomalías/fallecidos; asigna `Sin dato` a empleo ausente.
- `cruzar_y_agregar_03.py`: hace merges left desde Padrón, evita duplicar personas y agrega segmentos con `permitido`/`mostrar_detalle` según el mínimo de casos.
- `busquedas_04.py`: expone una consulta reutilizable por uno o varios `idx` y/o por edad, empleo, ingresos, vehículo y mes/rango.
- `exportar_json_05.py`: genera `datos_dashboard.json` con tipos JSON nativos, KPIs, calidad, filtros, serie mensual y segmentos.
- `pipeline.py`: orquesta todos los módulos.

Los CSV/XLSX deben encontrarse en la raíz del proyecto (o alternativamente dentro de `Backend/`) con los nombres configurados: `cendeu_caba.csv`, `ipc_mensual_indec.csv` y `variables_sociodemograficas.xlsx`.

## Ejecutar

Desde la raíz del proyecto:

```cmd
python Backend/pipeline.py
```

Esto genera `datos_dashboard.json` listo para consumo desde React.

## Commit en Git

```cmd
git add Backend README.md
git commit -m "Estructurar pipeline backend y exportación del dashboard"
git push
```

## Análisis y consultas desde Python

Después de ejecutar el pipeline, las funciones permiten consultar personas, grupos y evolución temporal:

```python
from Backend.busquedas_04 import (
    consultar,
    resumen_metricas_en_tiempo,
    resumen_deuda_y_mora_por_persona,
    evolucion_en_tiempo,
    comparar_grupos_en_tiempo,
    distribucion_grados_deuda,
)

# Ejemplo: una persona en el rango completo
ficha = resumen_deuda_y_mora_por_persona(
    largo, 12345, periodo_desde="2024-10", periodo_hasta="2026-09", min_casos=1
)

# Ejemplo: resumen de un grupo sociodemográfico
resumen = resumen_metricas_en_tiempo(
    largo, base, categoria_empleo="Asalariado",
    periodo_desde="2025-01", periodo_hasta="2026-09"
)

# Ejemplo: serie mensual de varias personas
serie = evolucion_en_tiempo(
    largo, base, idx=[12345, 12346], periodo="2026-09", min_casos=1
)

# Ejemplo: comparación entre franjas de edad
comparacion = comparar_grupos_en_tiempo(
    largo, base, dimensiones="franja_edad",
    periodo_desde="2024-10", periodo_hasta="2026-09"
)

# Ejemplo: distribución de grados BCRA
grados = distribucion_grados_deuda(
    largo, base, franja_edad="25-34", periodo="2026-09"
)

# Consulta general; para pruebas internas se puede usar min_casos=1
resultado = consultar(largo, base, idx=12345, periodo_desde="2025-01", periodo_hasta="2026-09", min_casos=1)
```

La exportación aplica `MIN_CASOS_GRUPO = 30`. Los resultados agregados incluyen evolución, comparaciones por dimensión y distribución de grados en `datos_dashboard.json`.
