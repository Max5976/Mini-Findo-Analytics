# Findo — análisis CENDEU + IPC + variables sociodemográficas

Tablero de crédito e inclusión financiera (CENDEU CABA, oct-2024 a sep-2026).

## Organización de `Backend/`

- `config.py`: rutas absolutas basadas en `Path(__file__)`, periodo de referencia, umbral de mora y mínimo de privacidad.
- `cendeu_ipc_01.py`: carga/limpia IPC y CENDEU; convierte las 24 columnas mensuales a largo; excluye cero sin deuda; ajusta montos a pesos constantes de 2026-09 y calcula mora BCRA. El CSV de CENDEU se lee como UTF-8 con BOM (`utf-8-sig`).
- `sociodemograficas_02.py`: normaliza las hojas Padrón, empleo/ingresos y Vehículos; limpia `\N`; calcula franjas de edad y marca anomalías/fallecidos; asigna `Sin dato` a empleo ausente.
- `cruzar_y_agregar_03.py`: hace merges left desde Padrón, evita duplicar personas y agrega segmentos con `permitido`/`mostrar_detalle` según el mínimo de casos.
- `busquedas_04.py`: expone una consulta reutilizable por uno o varios `idx` y/o por edad, empleo, ingresos, vehículo y mes/rango. **Es solo para análisis local: devuelve filas por persona, no se publica ni se conecta al tablero.**
- `exportar_dashboard_05.py`: genera `docs/datos.js` para el tablero web: agrupa empleo (7 tipos) e ingresos (7 bandas), calcula todas las combinaciones de filtros y la evolución mensual por grupo. Los grupos con menos de 30 personas no se exportan.
- `pipeline.py`: orquesta todos los módulos.

Los CSV/XLSX deben encontrarse en la raíz del proyecto (o alternativamente dentro de `Backend/`) con los nombres configurados: `cendeu_caba.csv`, `ipc_mensual_indec.csv` y `variables_sociodemograficas.xlsx`. No se suben al repo (ver `.gitignore`).

## Ejecutar

Desde la raíz del proyecto:

```cmd
pip install pandas openpyxl
python Backend/pipeline.py
```
La primera línea sirve para descargar pandas (para analizar y manipular los datos) y openpxl (para leer los archivos de csv) 

Si esta no funciona, probar con esto en su lugar: ```python -m pip install --user pandas openpyxl --trusted-host pypi.org --trusted-host files.pythonhosted.org```

Si la otra tampoco anda, podría ser un problema con pip. Probar ejecutar esto ántes: ```python -m ensurepip --upgrade```

El comando genera `docs/datos.js` (tablero web), que no tiene filas de personas ni `idx`.

## Tablero web (`docs/`)

HTML + Chart.js + GridStack, sin build. Abrí `docs/index.html` con doble clic, o levantá un servidor local:

```cmd
python -m http.server 8765 --directory docs
```

- **Tablero por categorías**: cinco secciones en orden (La foto del crédito → ¿Cuánto se debe? → ¿Quién se atrasa? → El paso del tiempo → Antes de concluir). Cada una tiene un título, un párrafo corto con los datos del momento y una frase que la conecta con la siguiente. Los filtros valen para todo.
  - Las piezas se mueven y se redimensionan **solo dentro de su categoría**.
  - Cada categoría tiene su propio **catálogo** (botón "+ Agregar"): ahí están las piezas que todavía no están en pantalla. Se suman arrastrando o con un clic; se quitan con la × o arrastrándolas hasta el encabezado de la categoría.
  - Cada categoría tiene una **pieza clave** (marcada) que le da sentido y no se puede quitar.
  - La disposición se guarda en el navegador; "Restablecer vista" vuelve a la inicial.
- **Definiciones**: las palabras difíciles (mora, situación, mediana, pesos reales…) están subrayadas y se explican al pasar el mouse o al tocarlas. Cada pieza tiene además un `?` con las definiciones que necesita. Los textos no las repiten.
- **Guía de uso**: la primera vez que se abre, un recorrido de 8 pasos muestra qué es cada cosa. Se puede saltear y volver a ver con el botón `?` del encabezado.
- **Lo que hay que saber**: un cartel arriba del tablero con las 3 ideas principales en una frase cada una; cambian con los filtros.
- **Ocultar filtros**: el botón de la barra de vistas oculta juntos los filtros, el resumen y los perfiles de ejemplo, para ver el tablero más limpio. Los filtros elegidos siguen aplicándose (el botón avisa cuántos hay) y la preferencia se recuerda en el navegador.
- **Perfiles de ejemplo**: botones de un clic (joven con ingresos bajos, jubilado/a, etc.) que aplican los filtros de un perfil típico. Solo se ofrecen los que tienen al menos 30 personas.
- **Gráficos de mora**: (el de edad muestra la cantidad de personas en mora, sin porcentajes ni semáforo) cada barra se pinta como semáforo contra el promedio (verde, mejor; ámbar, parecido; rojo, peor, con ±2 puntos de margen) y una línea punteada marca el promedio. Tocar una barra filtra todo el tablero por ese grupo; volver a tocarla quita el filtro.
- **Cómo leer cada gráfico**: el `?` de cada pieza explica cómo leerla y define las palabras difíciles; en la Historia hay además un texto plegable.
- **Modo oscuro y tamaño de letra**: botones en el encabezado (por defecto se sigue la preferencia del sistema). Se recuerdan en el navegador.
- **Historia**: botón "Historia" arriba de los filtros. Se ve como una presentación de diapositivas, una por categoría (la que tiene cifras clave se parte en dos: introducción y cifras, y después el gráfico), con las piezas que dejaste en el tablero (la pieza clave siempre está) y un texto que se arma con los datos y los filtros activos. Se pasa con los botones, con los capítulos de arriba o con `←` / `→`; cada diapositiva entra con animación. `#historia/3` abre directo una diapositiva.
- **Presentar**: desde la historia, lo mismo en pantalla completa para proyectar, empezando por la diapositiva que estés viendo. Se avanza con `→`, espacio o clic, se retrocede con `←` y se sale con `Esc`. `#presentacion/2` la abre en una diapositiva.
- **Deshacer y rehacer**: en el tablero, las flechas del encabezado (o `Ctrl + Z` y `Ctrl + Y`) deshacen y rehacen el último cambio (mover, redimensionar, agregar, quitar, filtrar o restablecer), hasta 50 pasos.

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

La exportación aplica `MIN_CASOS_GRUPO = 30`: los grupos con menos personas no se publican en `docs/datos.js`.
