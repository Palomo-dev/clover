# Brechas con la API · app móvil de rifadores

Fecha: 01/12/2026. Las pantallas leen y escriben **solo** por `RepositorioRifadores` (`packages/datos-rifadores/src/repositorio.ts`). Con `EXPO_PUBLIC_DATOS=api` la app usa `crearRepositorioApi` del paquete (`src/datos/api.ts`, con el token en `localStorage` en web y en memoria en el teléfono). Por defecto (`.env`) sigue `ejemplo`.

## Recorrido en vivo contra la API (01/12/2026, Expo para web 8102 → API 8000)

Funcionó de punta a punta: registro de persona jurídica con el código del buzón de ensayo, verificación de identidad (aprobada), cuenta bancaria, y dos rifas creadas por pasos hasta el pago previo y el envío a revisión: **RF-00208** (1.000 boletos × $ 80.000, adelanto $ 18.240.000) y **RF-00207** (100.000 boletos × $ 5.000, Lotería de Bogotá, adelanto $ 114.000.000). Capturas en `capturas/vivo/`. Lo que se rompió del lado de la app quedó corregido (ver `ENTREGA.md`). Lo que falta del lado del paquete o del backend:

1. **El borrador no guarda fotos, video ni archivos** (`BorradorRifa.premio.fotos` es un número y `PUT /rifador/rifas/{codigo}/premio` recibe nombres inventados `foto-premio-1.jpg`). Al recargar la app, R7 vuelve a «0 de 8» fotos y R10 pide de nuevo la factura y la foto del serial aunque la API ya las tenga. Ejemplo: `GET /rifador/rifas/RF-00208` trae `evidencias[0].archivo_ref = "factura-moto.pdf"`, pero `borradorDesdeDetalle` no la devuelve como cargada con su archivo. Falta un servicio de subida real (URL firmada o `POST` multipart) y que el borrador traiga las fotos y evidencias que ya están.
2. **No hay cómo borrar un borrador:** `descartarBorrador` responde con los datos de ejemplo (no está en `OPERACIONES_API`) y el contrato no tiene `DELETE /rifador/rifas/{codigo}`. Un error previo de la app (ya corregido) dejó tres borradores sobrantes en la base de ensayo de esta cuenta: **RF-00204, RF-00205 y RF-00206**. No los borré (no se toca la base).
3. **Con varios borradores, `obtenerBorrador` toma el primero de la lista** (`filas().find(estado === 'borrador')`); no hay forma de elegir cuál seguir.
4. **El serial de la evidencia es obligatorio y no estaba en el tipo hasta hace poco:** la API rechaza `POST /rifador/rifas/{codigo}/evidencias` con `{"tipo":"serial","archivo_ref":"chasis.jpg"}` y el mensaje «Escribe el número de serie del premio.». Ahora la app manda `datos: {"vin": "…", "numero_motor": "…"}` en motos y `datos: {"serial": "…"}` en lo demás; conviene que el contrato diga qué claves acepta por categoría (con `{"serial": "9FBHSRAJ5RM123456"}` en Carros la API lo aceptó).
5. **`pagarYEnviar` no devuelve el comprobante:** la app lo toma de `rifa.comprobanteDerechos` (`DER-H7N79SKM54`, `DER-AYWUXSRJDK`), pero `ResultadoPago.referencia` (`PG-…`) no se muestra y no hay URL del comprobante para «Descargar comprobante».
6. **Errores del borrador como excepción sin código de campo:** cuando la API rechaza un guardado parcial, el paquete lanza `ErrorApi` con el mensaje, pero sin el campo (`detalles.campos`); la app solo puede mostrar «Sin guardar: …» en la línea de guardado, no marcar el campo.
7. **Fechas de la verificación:** ya llegan reales (`linea_tiempo` de `GET /rifador/verificacion`), pero `Verificacion` solo trae `enviada` y `resuelta`; el hito «Revisada» y la fecha límite de la revisión manual no están en el tipo.

Siguen con datos de ejemplo (el paquete los responde así porque la API no los tiene): mensajes, canal, grupos, preguntas, videos, asistente, respuestas automáticas, entrega del premio, historial y soporte.

Lo que sigue es lo que las pantallas necesitan y el repositorio (y por tanto la API) no trae. Mientras tanto, cada flujo lo tiene fijo o en memoria en su carpeta: `src/flujos/f4/historia.ts`, `src/flujos/f5/almacen.ts` y `datos.ts`, `src/flujos/f6/complementos.ts`, `src/flujos/f7/guion.ts`. Cuando la API lo traiga, se borra de ahí.

## Rutas del backend vistas hoy (`backend/app/modulos/*/rutas.py`)

Acceso (`/acceso/codigos`, `/acceso/sesiones`, `/usuarios/yo`), catálogo (`/parametros`, `/loterias`, `/loterias/{codigo}/fechas`, `/categorias`, `/entorno`, reloj y buzón de ensayo), pagos (`/pagos/{referencia}`, notificaciones de la pasarela y resultado simulado), operador y bitácora (panel). **No hay rutas todavía** de rifadores, rifas, boletos, sorteos, mensajes, videos, grupos, preguntas, asistente ni respuestas automáticas.

## Por flujo

### Alta (R1–R6)
- `registrar`: solo recibe tipo de persona y contacto. Faltan razón social, NIT, representante legal, cédula, certificado de existencia y los errores «cuenta existente» y «NIT ya registrado».
- Verificación: falta «pedir videollamada» (hoy `enviarIdentidad` rechaza sin autorización biométrica), el hito «Revisada» con hora, la fecha límite de respuesta y el catálogo de motivos de rechazo de f4.
- Cuenta bancaria: falta la lista de bancos y la lectura de la certificación bancaria (titular, número, fecha).
- Inicio: los pendientes vienen con otros textos y rutas que el diseño; falta el estado «notificaciones nuevas».

### Crear rifa (R7–R13)
- `BorradorRifa` no guarda archivos ni detalles: fotos y video (URI, peso, duración, orden), archivos de evidencias y su subida, chasis y motor, lectura del asistente, póliza propia (aseguradora, vigencia, PDF) y medio de pago. Falta un servicio de subida de archivos.
- `CategoriaPremio` no cubre las 8 categorías del diseño («Bicicletas y deporte», «Instrumentos musicales»). El backend ya tiene `/categorias`: conviene que el repositorio las lea de ahí.
- Falta la lectura de factura por el asistente y la cotización de póliza como llamada (hoy el porcentaje sale de las reglas y la vigencia mínima de 4 meses está fija).
- `pagarYEnviar` no devuelve comprobante ni monto pagado y usa el «hoy» de las pantallas en vivo, no el del recorrido de creación.
- `Rifa` no guarda el detalle de la observación de la revisión («Qué corregir»).
- Tamaños: la app ya usa el catálogo `reglas.tamanos` (incluido 100.000 «por validar»); la API debe entregarlo con los parámetros.

### Vender y cerrar (R14–R18)
- R14: falta la hora de vencimiento de las reservas; los compradores recientes del diseño y el enlace corto (`clover.co/r/mdv-mt03-2027`) no coinciden con el ejemplo.
- R15: faltan horas y código del reporte previo, hora de publicación y aviso al ganador, y cédula y celular del ganador (`Comprador` no los trae).
- R16: `Entrega` solo tiene tres estados; faltan «propuesta», «confirmada» y «con observaciones», además de dirección, serial, horas de firmas y estado de la declaración del ganador.
- R17: falta la referencia del comprobante de transferencia; el tipo de cuenta no coincide con el diseño.
- R18: faltan el detalle de las rifas pasadas, documentos con estado y vencimiento, reputación (a tiempo, reclamos) y los casos de soporte del diseño.

### Videos, mensajes y asistente (R19–R28)
- Videos: `Video` no tiene texto ni línea de estado; no hay subida real ni revisión previa del asistente como llamada.
- Mensajes: `Mensaje.avisos` no dice el orden de los fragmentos ocultos; no hay archivar, silenciar ni código de reporte.
- Canal (R24): no hay novedades ni lecturas («Lo vieron N»); hoy se publica con `enviarMensaje('CV-canal')`.
- Grupos: faltan vista previa, fecha, sin leer, invitar y límite de grupos.
- Preguntas: falta el total de respondidas y quién respondió; ocultar una pregunta.
- Asistente: no hay factura leída, lista de pendientes, guion ni subtítulos como llamadas (todo guionizado en la app, siempre marcado «Inteligencia artificial»).
- Respuestas automáticas: el registro no trae alias, tema ni «Pasada a ti»; no existe «cuándo contesta» (al instante / 10 minutos); el tema «ganador» no está en `TemaAutomatico`.
- Notificaciones: no hay preferencias de notificaciones en el repositorio (la pantalla las guarda en memoria).
