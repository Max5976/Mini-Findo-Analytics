# Findo — análisis CENDEU + IPC + variables sociodemográficas

Tablero de crédito e inclusión financiera (CENDEU CABA, oct-2024 a sep-2026).

## Organización de `Backend/`

- `config.py`: rutas absolutas basadas en `Path(__file__)`, periodo de referencia, umbral de mora y mínimo de privacidad.
- `cendeu_ipc_01.py`: carga/limpia IPC y CENDEU; convierte las 24 columnas mensuales a largo; excluye cero sin deuda; ajusta montos a pesos constantes de 2026-09 y calcula mora BCRA. El CSV de CENDEU se lee como UTF-8 con BOM (`utf-8-sig`).
- `sociodemograficas_02.py`: normaliza las hojas Padrón, empleo/ingresos y Vehículos; limpia `\N`; calcula franjas de edad y marca anomalías/fallecidos; asigna `Sin dato` a empleo ausente.
- `cruzar_y_agregar_03.py`: hace merges left desde Padrón, evita duplicar personas y agrega segmentos con `permitido`/`mostrar_detalle` según el mínimo de casos.
- `busquedas_04.py`: expone una consulta reutilizable por uno o varios `idx` y/o por edad, empleo, ingresos, vehículo y mes/rango. **Es solo para análisis local: devuelve filas por persona, no se publica ni se conecta al tablero.**
- `exportar_json_05.py`: genera `datos_dashboard.json` con tipos JSON nativos, KPIs, calidad, filtros, serie mensual y segmentos.
- `exportar_dashboard_06.py`: genera `docs/datos.js` para el tablero web: agrupa empleo (7 tipos) e ingresos (7 bandas), calcula todas las combinaciones de filtros y la evolución mensual por grupo. Los grupos con menos de 30 personas no se exportan.
- `pipeline.py`: orquesta todos los módulos.

Los CSV/XLSX deben encontrarse en la raíz del proyecto (o alternativamente dentro de `Backend/`) con los nombres configurados: `cendeu_caba.csv`, `ipc_mensual_indec.csv` y `variables_sociodemograficas.xlsx`. No se suben al repo (ver `.gitignore`).

## Ejecutar

Desde la raíz del proyecto:

```cmd
pip install pandas openpyxl
python Backend/pipeline.py
```

Genera `datos_dashboard.json` (raíz) y `docs/datos.js` (tablero web). Ninguno tiene filas de personas ni `idx`.

## Tablero web (`docs/`)

HTML + Chart.js + GridStack, sin build. Abrí `docs/index.html` con doble clic, o levantá un servidor local:

```cmd
python -m http.server 8765 --directory docs
```

- **Tres vistas** (selector arriba de los filtros; los filtros valen para las tres, y `#mosaico` o `#historia/5` abren directo una vista o capítulo):
  - **Tablero**: armás tu propia disposición, como se describe abajo.
  - **Mosaico**: todas las piezas como baldosas iguales, ordenadas por acto y numeradas; un clic abre esa pieza en la historia.
  - **Historia**: un gráfico por vez, en 5 actos y 15 capítulos (la foto → quién se atrasa → el paso del tiempo → quiénes quedan afuera → límites). Cada capítulo tiene un texto que se arma con los datos y los filtros activos, las definiciones que hacen falta y un "Y entonces…" que lleva a la pregunta siguiente. Se navega con los botones o con `←` / `→`.
- **Definiciones**: botón en el encabezado con el glosario (mora, situación BCRA, mediana, pesos reales…). Cada tarjeta del tablero tiene un `?` que abre primero las definiciones de esa pieza.
- **Catálogo**: menú con las piezas que todavía no están en pantalla. Arrastrá una al tablero o hacé clic para sumarla; para quitar una tarjeta, arrastrala hasta el catálogo (o usá su ×).
- **Tarjetas**: se mueven agarrando el título, se redimensionan desde la esquina y se quitan con la ×. La disposición se guarda en el navegador; "Restablecer vista" vuelve a la inicial.
- **Deshacer**: `Ctrl + Z` deshace el último cambio (mover, redimensionar, agregar, quitar, filtrar o restablecer), hasta 50 pasos.
- **Lupa**: arma una persona tipo (edad, empleo, ingresos, vehículo) y muestra los datos agregados de ese perfil. Nunca muestra personas reales.

### Publicar en GitHub Pages

1. En **Settings → Pages**, elegí *Deploy from a branch*, rama `main`, carpeta `/docs`.
2. El tablero queda en `https://<usuario>.github.io/<repo>/`.

## Análisis y consultas desde Python

> Estas funciones pueden devolver filas por persona: son para análisis local y **no** se publican ni se conectan al tablero web.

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
