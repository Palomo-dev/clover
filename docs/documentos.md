# Documentos y archivos con la marca

Todo lo que Clover entrega en un archivo sale de `backend/app/documentos/`. Nadie dibuja un PDF por su cuenta: si cambia una pieza,
cambia en todos los documentos.

Ver todos los ejemplos: `python -m app.documentos.ejemplos <carpeta>` (desde `backend/`). Pruebas: `tests/test_documentos.py`.

## Cómo está armado

| Archivo | Qué tiene |
| --- | --- |
| `marca.py` | Colores, fuentes (Plus Jakarta Sans e Inter, incrustadas), logo y Esquina Ganadora |
| `piezas.py` | Títulos, filas, tablas, cifras, pasos, avisos, QR, huellas, firmas, fotos |
| `plantilla.py` | La hoja carta: encabezado, pie, saltos de página y numeración |
| `datos.py` | Lo que cada documento recibe (`Rifa`, `Boleto`, `Premio`, `Entrega`) y cómo se escriben pesos y fechas |
| `personas.py` · `rifadores.py` · `autoridad.py` · `legales.py` | Los documentos |
| `archivos.py` | Nombres, CSV, Excel, JSON y ZIP |

Dos familias: **destacada** (bloque Pino con el dato principal: comprobantes, respaldo, pruebas, liquidación) y **formal** (blanca, con
poca tinta: actas, reportes, solicitudes, textos legales). El boleto y el afiche tienen diseño propio.

## Reglas

- **Nombre:** `clover-<qué es>-<código>[-<fecha>].<ext>`, en minúsculas y sin tildes. Lo arma `archivos.nombre`.
- **Mismos datos, mismos bytes.** El verificador compara la huella del PDF del boleto. Por eso el boleto no lleva la fecha del sello:
  el archivo de hoy debe ser igual al que se baje mañana.
- **Datos para el verificador:** `personas.boleto(..., oculto={...})` mete `CloverContenido`, `CloverVisible` y `CloverVersion`, que lee
  `transparencia/pdf.py:leer`.
- **Sin autorización:** el documento dice «Verificada por Clover» y «Esta rifa no tiene todavía autorización de operador». Nunca «legal»,
  «autorizada», «oficial» ni «5 garantías».
- **El respaldo no es un seguro ni una póliza**, y el documento lo dice.
- **Datos personales:** al rifador le llegan alias. Nombres y documentos (terminación) solo en el reporte para la autoridad.
- **CSV:** primera fila con las claves, coma, UTF-8 con BOM, fechas ISO, pesos enteros. Sin renglones de comentario. Las celdas que
  empiezan por `=`, `+`, `-` o `@` se neutralizan.
- **Excel:** números y fechas de verdad, filtros, encabezado fijo, total que suma lo filtrado y hoja «Acerca de».
- **Misma huella** para el PDF, el Excel y el CSV de un reporte (`archivos.huella_datos`).
- **ZIP:** siempre con `LEEME.txt` y `huellas.txt` (se comprueba con `sha256sum -c huellas.txt`).
- Los ejemplos llevan «Datos de ejemplo» al pie. Lo real no (`plantilla.MUESTRA`).

## Cómo se entregan

El módulo `backend/app/modulos/documentos/` los arma con datos de la base: `armar.py` (rifa, boleto, quien rifa), `servicio.py`
(quien compra y lo público), `de_rifador.py`, `de_panel.py`, `de_finanzas.py`, `de_garantias.py` (respaldo y regalos) y `pruebas.py` (solo con `transparencia` activo). Los
Excel, los CSV y los reportes de Finanzas salen de `reportes.generar`. Cada documento es un
`Listo(nombre, hacer)`: la misma función dice en la lista si ya se puede bajar y lo entrega. Lo que la base no tiene sale «Sin registrar»
o «—». Rutas y permisos: `docs/api/CAMBIOS.md`, «Descargas: qué hay para bajar en cada pantalla».

## Lo que falta para conectarlo

1. Integrar `transparencia`: sin él no hay huella pública del boleto (sale «—»), prueba del sorteo ni prueba del sello.
2. Guardar en la base la versión de los términos y de la política que cada persona aceptó: hoy sale «Sin registrar». La fecha de los
   textos está fija en `servicio.VERSION_LEGAL`.
3. Guardar el giro de los derechos al operador: el comprobante dice «Pendiente de giro».
4. La copia firmada de la declaración jurada es un archivo sensible y la autoridad no la puede abrir: baja el texto para firmar. Falta
   decidir si se le abre.
5. Mostrar las listas de descarga en las apps, y reemplazar las muestras de las webs (`apps/compradores-web/public/ejemplo/`) y del
   panel (`apps/panel/src/datos/ejemplo/`).
6. Factura del premio, resolución y póliza son de terceros: se guardan como llegan, sin la marca.

## Para el abogado

`legales.py` es un borrador (`EN_REVISION = True` lo dice en la hoja). Revisar sobre todo: qué pasa si alguien no autoriza la foto del
rostro (dato sensible, Ley 1581), el plazo de respuesta a reclamos, el retracto y el texto del respaldo de entrega.
