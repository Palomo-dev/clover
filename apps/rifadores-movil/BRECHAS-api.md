# Brechas con la API · app móvil de rifadores

> **Actualización del 25/12/2026.** Lo que sigue es la revisión del 01/12/2026 y en buena parte ya está resuelto. La lista vigente, común a las dos apps, está en `apps/rifadores-web/BRECHAS-api.md`. Con la API, esta app ya sube archivos y videos, y usa datos reales en mensajes, canal, grupos, preguntas, respuestas automáticas, asistente, historial, soporte y entrega. Solo del móvil falta:
>
> - **Descargar documentos:** no hay librería para guardar o compartir archivos (`expo-file-system`, `expo-sharing`). La app dice que se descargan desde el navegador.
> - **Registrar el acta de entrega:** la app no puede convertir la firma dibujada en imagen. Se propone y se acepta la fecha en el celular, y el acta se registra en la web.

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

## Norma de Coljuegos (bloque (a) de `docs/coljuegos/PLAN.md`) · lo que falta en el paquete o la API (01/12/2026)

La app ya usa lo que `@clover/datos-rifadores` trae (A-01, A-02, A-06, A-13, A-16, A-19, A-21; ver `ENTREGA.md`). Para lo demás falta el dato; la app no lo dibuja con datos inventados:

1. **A-10 · estados de los números:** `EstadoNumero` solo tiene Disponible, Reservado y Vendido. Falta `estado_coljuegos` (A, D, R, V, N, G) en `GET /rifas/{codigo}/numeros` (bloques) y en el rango, y su tipo en el paquete. La app tiene listo el texto de cada estado (`TEXTO_ESTADO_NUMERO` en `src/flujos/f6/`).
2. **A-14 · ventas en pausa:** falta `ventas_suspendidas` (global) y `ventas_suspendidas_en` + motivo por rifa en `Rifa`, y el estado visible «Ventas en pausa».
3. **A-17 · estados del premio:** `Entrega.estado` no trae `pendiente_por_reclamar`, `prescrito` ni `entregado` (listo `TEXTO_ESTADO_PREMIO`, sin uso).
4. **A-18 · código del ganador:** falta el campo en `Entrega` y cómo lo valida `registrarEntrega` (o `POST /rifador/rifas/{codigo}/entrega/acta`).
5. **A-19 · fecha límite de la declaración:** falta `declaracion_vence_en`; hoy la app solo dice «N días hábiles» porque no cuenta festivos.
6. **A-20 · ganador no vendido:** `EstadoRifa` no tiene «Próximo a reprogramar» ni «Cancelada», y `ResultadoSorteo` no trae la nueva fecha ni la respuesta de `solicitar_reprogramacion`.
7. **A-21 · liquidación:** `Liquidacion` no trae los montos de gastos de administración ni de timbre; la app los calcula con `cargosSobreDerechos` hasta que la API los publique. Falta también cómo se ajustan al cierre y si se devuelven cuando la rifa no se autoriza (el paquete los marca como supuesto).
8. **A-11 y A-26 · datos de la rifa:** lugar del sorteo, fechas de inicio y fin de venta, acto administrativo y plan de premios no están en `Rifa` ni en `BorradorRifa`; R8, R9 y R12 no los piden todavía.
9. **Foto del chasis o serial:** no hay propósito de archivo propio; si la API la sube como `evidencia` (solo PDF), la rechazaría. Falta confirmar el propósito.
10. **Datos de ejemplo desalineados:** en `packages/datos-rifadores/src/ejemplo/datos.ts`, `RESULTADO_MOTO.cierreVentas` y `RESULTADO_GRANDE` siguen en la regla de 3 horas (`2027-01-15T20:00`), mientras la rifa trae `2027-01-14T23:00`. La app usa primero el de la rifa.
11. **Plazo de revisión del acta** («hasta 5 días hábiles», supuesto del diseño) sigue escrito en la app porque no hay parámetro.

## Transparencia del sorteo (TR1–TR3) · lo que falta (01/12/2026)

1. **Cierre con número aleatorio:** `guardarBorrador` de ejemplo no calcula `cierreVentas` sin lotería (debería usar `horaSorteo`). En la API, el guardado del borrador no envía `tipoSorteo` ni `horaSorteo` (solo `loteria` y `fecha`).
2. **Enviar la rifa:** `pagarYEnviar` de ejemplo ignora `tipoSorteo` y `horaSorteo` y crea la rifa con lotería de Medellín a las 23:00.
3. **Datos de ejemplo:** `listarRifas` no trae RF-00231 (la de número aleatorio) y `obtenerSello` solo responde para RF-00142; para revisar se usan `?variante=`.
4. **API:** el repositorio de API no mapea `tipo_sorteo`, el día del sorteo, la reprogramación, el sello ni `avisarSorteoAleatorio` (hoy responden con los datos de ejemplo del paquete).
5. **Costo del sorteo aleatorio:** cuando `sorteoAleatorio.costo` exista, falta decidir si se suma a los pagos previos de R12; hoy solo se mostraría como «$ X por sorteo».
