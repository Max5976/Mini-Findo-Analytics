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
