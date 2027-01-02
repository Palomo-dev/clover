# Proveedores recomendados

Investigado el 2026-12-28. Los precios son de lista, sin impuestos, y pueden cambiar. «Leído» quiere decir que se vio en la
página oficial ese día; lo que no se pudo confirmar lo dice.

**Regla antes de firmar con cualquiera:** pedir por escrito que aceptan *venta de boletas de rifas autorizadas, por
internet, en Colombia*. Que su reglamento no mencione las rifas no es un permiso.

## Resumen

| Para qué | Primera opción | Segunda opción | Dónde se conecta en Clover |
|---|---|---|---|
| Pagos | Kushki | PayU | `app/modulos/pagos/pasarela.py`, `CLOVER_PASARELA` |
| Banco (pagar premios y rifadores) | Cobre | Mono | `app/modulos/dinero_entrega/proveedores.py`, `CLOVER_BANCO` |
| Operador de la rifa | Grupo Empresarial en Línea (Paga Todo) | La Única; loterías departamentales | `app/modulos/operador/adaptadores.py` |
| Avisos al celular | Expo Push (elegido el 29/12/2026, conector listo) | Firebase y Apple directo | `app/modulos/avisos/proveedores.py`, `CLOVER_PUSH=expo` |
| Avisos en las webs | Propio, directo a cada navegador (01/01/2027). Sin contrato ni costo por aviso | — | `app/modulos/avisos/navegador.py`, `CLOVER_WEB_PUSH_LLAVE` |
| SMS | Infobip (conector listo) | Twilio de respaldo (conector listo); Inalambria Express | `app/modulos/avisos/proveedores.py`, `CLOVER_SMS` |
| Análisis de videos | Propio, con Python, en nuestro servidor | Amazon Rekognition + Amazon Transcribe; Sightengine | `social_contenido/vision/`, `social_contenido/escucha/`, `CLOVER_ANALISIS` |
| Sorteo en vivo | Mux (elegido y conectado el 29/12/2026) | Cloudflare Stream | `transparencia/adaptadores/transmision_mux.py`, `CLOVER_MUX_*` |
| Conversión de videos | Propia, en nuestro servidor | — | `social_contenido/conversion.py`, `CLOVER_SOCIAL_VIDEO` |

## Pagos

- **Kushki.** Es la única cuya página dice que atiende la industria de juegos y apuestas, con depósitos y pago de
  premios: <https://www.kushkipagos.com/industrias/juegos-apuestas>. Habla de Latinoamérica, no de Colombia en
  particular. Su documentación pide contraseña, que entrega el área comercial: <https://docs.kushki.com/co/>.
- **PayU.** API pública con pagos, consulta, reembolsos, disputas con aviso y pagos salientes en Colombia:
  <https://developers.payulatam.com/latam/es/docs.html>. No se pudo leer su política de actividades restringidas; páginas de
  terceros dicen que apuestas y loterías necesitan autorización expresa de PayU.
- **Placetopay (Evertec).** Tarjetas, PSE, efectivo y Bancolombia, con consulta de sesión:
  <https://docs.placetopay.dev/checkout/>. No se encontró qué dice de juegos de azar.
- **Mercado Pago.** Un buscador muestra que sus términos nombran «juegos de azar, apuestas, rifas» entre lo que no se
  puede cobrar; la página no se dejó leer directamente: <https://www.mercadopago.com.co/ayuda/299>. La parte técnica sirve
  (tarjeta, PSE, efectivo, avisos firmados y devoluciones):
  <https://www.mercadopago.com.co/developers/es/docs/checkout-pro-orders/overview>. Solo con permiso escrito.
  **Conectado el 02/01/2027 para probar** (`backend/app/modulos/pagos/mercadopago.py`, `mercadopago` en `CLOVER_PASARELA`);
  todavía no se ha ensayado con llaves de prueba. Cobra con tarjeta y PSE dentro de Clover; en Colombia su API no tiene
  Nequi ni Daviplata. Para PSE pide barrio y código postal, que el registro de Clover no tiene: mientras falten, esos pagos
  los cobra otra pasarela que pueda hacerlo aquí y, si no hay, se paga en la página de Mercado Pago. Lo que no hace por su
  API: recibir evidencias de contracargos y entregar un reporte del día.
- **Wompi.** Su reglamento de comercios (V4-2026) prohíbe los juegos de azar (14.2 y 14.8), permite suspender sin aviso
  (14.4) y retener el dinero hasta 180 días (6.7):
  <https://wompi.com/assets/downloadble/reglamento-Comercios-Colombia.pdf>. **Conectado el 31/12/2026 para probar**
  (`backend/app/modulos/pagos/wompi.py`, `CLOVER_PASARELA=wompi`) con sus llaves de pruebas, que no cobran. Con dinero
  real, solo con permiso escrito. Lo que no hace por su API: devolver (solo anula tarjetas), recibir evidencias de
  contracargos y entregar un reporte del día.
- **Bold.** Su reglamento también excluye los juegos de azar (revisado antes de este documento).

**Llave Bre-B directa** (02/01/2027, `backend/app/modulos/breb/`, apagada). La persona transfiere a la llave de Clover un
valor único y el correo del banco lo confirma: sin pasarela ni costo por pago. Cada noche se compara con el extracto.
Devolver se hace desde el banco, a mano. No confirmado: cómo escribe cada banco sus correos y su extracto (Bancolombia
espera su primer correo real), y el código QR de Bre-B: se guarda el que entrega el banco, Clover no arma ninguno.

**Bancolombia** (`bancolombia`, apagado). Por Mercado Pago, `boton_bancolombia`: de $ 1.000 a $ 30.000.000, en la página del
banco y con 12 minutos para pagar:
<https://www.mercadopago.com.co/developers/es/docs/checkout-api-payments/integration-configuration/bancolombia-button.md>.
No confirmado: que también salga en la página de pago de Mercado Pago. Sin ensayar con llaves de prueba.

**Varias a la vez** (decisión del 30/12/2026). `CLOVER_PASARELA` acepta varios nombres separados por comas y cada pago nuevo
le toca a uno al azar, entre los que aceptan ese medio. Un número dice cuántos le tocan: con `mercadopago:3,wompi:1`, tres
de cada cuatro van a Mercado Pago. Si a la que le tocó le falta un dato para cobrar en Clover, cobra otra. El pago sigue
hasta el final con la que lo abrió; si no abre, el siguiente intento va a otra. El corte diario espera el reporte de todas.

Lo que Clover necesita de la pasarela: cobrar con nuestra referencia, consultar un cobro, devolver al mismo medio, avisos
firmados, contracargos y un reporte de lo abonado.

## Banco

- **Cobre.** Pide una llave que evita pagar dos veces, acepta nuestra referencia, firma sus avisos y puede confirmar que una
  llave Bre-B pertenece a una cédula: <https://docs.cobre.com/account-verification-1886570m0.md>,
  <https://docs.cobre.com/notifications-subscriptions-1886572m0.md>. Dos cuidados: no tiene ambiente de pruebas (se prueba
  con dinero real) y para cuentas bancarias corrientes no se encontró la verificación del titular.
- **Mono.** Transferencias por ACH, Transfiya y Mono Turbo, con ambiente de pruebas y llave contra pagos dobles:
  <https://docs.mono.la/docs/guides/banking/flows/sending-transfers>. También paga por Bre-B y muestra de quién es la llave
  antes de pagar: <https://www.mono.la/productos/pagar-con-bre-b/>.

Cobre va primero porque compara sola la llave con la cédula de quien gana; Mono, para empezar los ensayos y de respaldo.
Ninguna dice si acepta rifas: hay que preguntarles por escrito.

## Operador

Una rifa autorizada solo puede operarla una persona jurídica ya autorizada (Decreto 1486 de 2024, art. 3). No se encontró
ninguna API pública de Coljuegos ni de las loterías: la conexión se acuerda en el contrato con el operador.

En el listado oficial de Coljuegos de septiembre de 2026 ([archivo](coljuegos/rifas-autorizadas-2026-09.pdf)) aparecen dos
empresas con rifas nacionales autorizadas: **Grupo Empresarial en Línea S.A.** (rifas Paga Todo) y **Grupo de
Entretenimiento La Única S.A.S.** Los listados de cada mes están en
<https://www.coljuegos.gov.co/documentos/200339/juegos-promocionales-y-rifas-autorizados/>.

Para rifas de un solo departamento, la puerta es la lotería o la sociedad departamental; en Bogotá, la Lotería de Bogotá.

Preguntas para el operador: si reciben ventas de una plataforma ajena, con qué API, quién pone el sistema certificado,
quién recauda, cuánto cobran y quién pone la garantía. Las demás están en [DUDAS.md](coljuegos/DUDAS.md).

## Avisos al celular

**Expo Push.** Ya usamos Expo, y un solo servicio cubre iPhone y Android. Hasta 600 avisos por segundo y 100 por llamada;
el resultado se consulta 15 minutos después y se borra a las 24 horas. Activar la seguridad reforzada, para que nadie envíe
sin nuestra llave: <https://docs.expo.dev/push-notifications/sending-notifications/>. Igual hace falta la cuenta de Apple
Developer y un proyecto de Firebase.

El conector (`PushExpo`) manda, repite lo que falló y a los 15 minutos borra los teléfonos que ya no tienen la app. Las dos
apps registran el teléfono al ingresar y lo quitan al salir. Para que llegue el primero faltan, en las cuentas del dueño:

1. El proyecto en Expo: `eas init` en cada app escribe su `extra.eas.projectId` en `app.json`. Sin él, no se registra nada.
2. Firebase (FCM V1) para Android y la cuenta paga de Apple Developer para iPhone, cargadas con `eas credentials`.
3. Instalar una versión propia de la app: en Expo Go no llegan. <https://docs.expo.dev/push-notifications/push-notifications-setup/>
4. `CLOVER_PUSH=expo` y, si se enciende la seguridad reforzada, `CLOVER_EXPO_TOKEN`.

## SMS

| Proveedor | Precio leído | Documentación |
|---|---|---|
| **Infobip** | US$ 0,00386 en promedio | <https://www.infobip.com/sms/pricing>, <https://www.infobip.com/docs/api/channels/sms/outbound-sms/send-message/send-sms-messages> |
| Twilio | US$ 0,0592 por parte de mensaje | <https://www.twilio.com/en-us/sms/pricing/co>, <https://www.twilio.com/docs/messaging/api> |
| Inalambria Express | 6.000 por $ 149.994 | <https://www.inalambria.express/co/precios>, <https://www.inalambria.express/co/api-sms> |
| Onurix | de $ 15,97 a $ 5,79 más IVA; pide RUT, contrato y Cámara de Comercio | <https://www.onurix.com/precios/> |
| Plivo | US$ 0,0471; Movistar US$ 0,3789 | <https://www.plivo.com/sms/pricing/co/> |

Precios leídos el 29/12/2026. LabsMobile y Hablame se descartaron: su registro no funcionó.

**10.000 registros, con un SMS cada uno** (dólar a $ 3.407): Infobip ≈ US$ 39; Inalambria ≈ $ 300.000; Twilio ≈ US$ 592. Cada
reenvío y cada ingreso posterior también cuesta. El código por correo casi no cuesta.

Los textos salen sin las tildes que obligan a partir el mensaje: con una sola «ó» costaría el doble (`texto_de_sms`). Falta
preguntarle por escrito al elegido si acepta rifas autorizadas. Los códigos de ingreso salen por SMS solo con el correo real
encendido, `CLOVER_SMS` puesto y `CLOVER_PILOTO_CERRADO=false`.

## Análisis de videos

Sirve para revisar un video **antes** de mostrarlo: contenido prohibido (sexo, violencia), promesas falsas en lo que se dice o
se lee, y que el premio sea el publicado. Nunca rechaza solo: lo dudoso va a una persona. Lo hace nuestro servidor con Python y
modelos abiertos, sin pagar por minuto. Cuánto acierta y qué se le pasa está en
[los modelos que ven](../backend/app/modulos/social_contenido/vision/modelos_ia/LEEME.md) y en
[los que oyen](../backend/app/modulos/social_contenido/escucha/modelos_ia/LEEME.md). Los proveedores quedan de respaldo:

- **Amazon Rekognition**, contenido prohibido en video guardado: US$ 0,10 por minuto.
  <https://docs.aws.amazon.com/rekognition/latest/dg/moderation.html>. El análisis *en vivo* cerró para clientes nuevos el
  30 de abril de 2026; el de video guardado no está en esa lista.
- **Amazon Transcribe**, para leer lo que se dice: US$ 0,006 por minuto. <https://aws.amazon.com/transcribe/pricing/>.
- **Claude**, que Clover ya usa, para revisar cuadros del video contra las reglas y el premio publicado.
  <https://platform.claude.com/docs/en/build-with-claude/vision>.
- **Sightengine**, si se quiere un solo proveedor: desde US$ 29 al mes, con avisos firmados. <https://sightengine.com/docs/>.

## Transmisión

**Mux.** Sirve para transmitir los sorteos en vivo. Los videos de Descubrir no pasan por ahí: se convierten en nuestro servidor.
**El plan gratis no deja transmitir**, ni siquiera la señal de prueba (comprobado el 29/12/2026): hay que pasar la cuenta a
«pay as you go», que no tiene mensualidad y según su página trae US$ 20 de crédito al mes. Media hora para 200 personas cuesta cerca de US$ 1. Firma sus avisos y espera a que vuelva la señal si se corta. No
recibe una segunda señal de respaldo dentro de la misma transmisión: por eso creamos dos, y se pagan las dos mientras
reciban video. Sus condiciones no mencionan rifas: preguntarles por escrito antes de salir. <https://www.mux.com/docs>, <https://www.mux.com/pricing>.

La misma media hora costaría cerca de US$ 6 en Cloudflare Stream (<https://developers.cloudflare.com/stream/>) y US$ 18 en
Amazon IVS (<https://docs.aws.amazon.com/ivs/>).

## Orden sugerido

1. Operador: sin él no hay rifas autorizadas, y puede imponer la pasarela o el sistema de sorteo.
2. Kushki y PayU a la vez, con la misma pregunta por escrito.
3. Cobre, cuando la pasarela diga cómo abona el dinero.
4. Expo (con Firebase y Apple) y Amazon: basta con abrir las cuentas. Mux ya está paga y conectada.
5. Infobip: abrir la cuenta y recargarla. Mientras tanto, los códigos llegan por correo.
