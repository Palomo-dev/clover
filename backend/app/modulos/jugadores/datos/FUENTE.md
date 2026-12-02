# Fuente del catálogo de municipios

- **Archivo:** `divipola_municipios.csv` (1.122 filas: 1.103 municipios —incluye Bogotá, D.C.—, 18 áreas no
  municipalizadas y 1 isla).
- **Fuente:** «DIVIPOLA - Códigos municipios», Departamento Administrativo Nacional de Estadística (DANE), publicado en
  el portal oficial de datos abiertos del Estado colombiano: <https://www.datos.gov.co/d/gdxc-w37w>
  (API `https://www.datos.gov.co/resource/gdxc-w37w.json`).
- **Versión:** filas actualizadas por el DANE el 24/01/2025 (`rowsUpdatedAt` = 1737751472). Descargado el 01/12/2026.
- **Columnas:** las del DANE (`cod_mpio`, `nom_mpio`, `cod_dpto`, `dpto`, `tipo_municipio`, `latitud`, `longitud`),
  sin cambios salvo la coma decimal pasada a punto. `latitud` y `longitud` son las de la **cabecera municipal**, no un
  límite.
- **Límites municipales (polígonos):** no están aquí. Son el Marco Geoestadístico Nacional (MGN) del DANE, en
  <https://geoportal.dane.gov.co/servicios/descarga-y-metadatos/datos-geoestadisticos/>. El catálogo los acepta
  (tabla `municipios_limites`, `python -m scripts.cargar_limites_municipios <archivo.geojson>`); mientras no se carguen,
  la ubicación se resuelve por la **cabecera más cercana**, que es una aproximación (ver `docs/api/CAMBIOS.md`).
- **Para actualizar:** volver a descargar del mismo conjunto, reemplazar el CSV y correr `python -m scripts.migrar`
  (la siembra inserta lo nuevo y no borra nada).
