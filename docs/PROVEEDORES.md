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
| Avisos al celular | Expo Push | Firebase y Apple directo | `app/modulos/avisos/canales.py`, `CLOVER_PUSH` |
| SMS | LabsMobile | Hablame; Twilio de respaldo | `app/modulos/avisos/canales.py`, `CLOVER_SMS` |
| Análisis de videos | Amazon Rekognition + Amazon Transcribe + Claude | Sightengine | `app/core/analisis.py` |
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
- **Mercado Pago.** Sus páginas de políticas no se dejaron leer. Solo sirve si lo aprueban por escrito:
  <https://www.mercadopago.com.co/developers/es/docs>.
- **Wompi y Bold.** Su reglamento excluye los juegos de azar (revisado antes de este documento). No conectarlos sin un
  permiso escrito.

Lo que Clover necesita de la pasarela: cobrar con nuestra referencia, consultar un cobro, devolver al mismo medio, avisos
firmados, contracargos y un reporte de lo abonado.

## Banco

- **Cobre.** Pide una llave que evita pagar dos veces, acepta nuestra referencia, firma sus avisos y puede confirmar que una
  llave Bre-B pertenece a una cédula: <https://docs.cobre.com/account-verification-1886570m0.md>,
  <https://docs.cobre.com/notifications-subscriptions-1886572m0.md>. Dos cuidados: no tiene ambiente de pruebas (se prueba
  con dinero real) y para cuentas bancarias corrientes no se encontró la verificación del titular.
- **Mono.** Transferencias por ACH, Transfiya y Mono Turbo, con ambiente de pruebas y llave contra pagos dobles:
  <https://docs.mono.la/docs/guides/banking/flows/sending-transfers>. No se encontró verificación del titular.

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

## SMS

| Proveedor | Precio leído | Documentación |
|---|---|---|
| LabsMobile | desde 7,4 pesos | <https://labsmobile.com/en/sms-api/api-versions/http-rest-post-json> |
| Hablame | 6 pesos, compra mínima de 50.000 | <https://www.hablame.co/sms/> (la página para programadores no abrió) |
| Twilio | US$ 0,0592 por parte de mensaje | <https://www.twilio.com/docs/messaging/api> |

Ninguna página leída prohíbe las rifas. Falta confirmar con cada uno el aviso de entrega y el volumen mínimo de esos precios.

## Análisis de videos

- **Amazon Rekognition**, contenido prohibido en video guardado: US$ 0,10 por minuto.
  <https://docs.aws.amazon.com/rekognition/latest/dg/moderation.html>. El análisis *en vivo* cerró para clientes nuevos el
  30 de abril de 2026; el de video guardado no está en esa lista.
- **Amazon Transcribe**, para leer lo que se dice: US$ 0,006 por minuto. <https://aws.amazon.com/transcribe/pricing/>.
- **Qué producto, marca y tipo de video es** ya lo reconoce Clover en su propio servidor, con Python: no necesita proveedor
  (`backend/app/modulos/social_contenido/vision/`).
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
4. Expo y Amazon: basta con abrir las cuentas. Mux ya está abierta: falta pasarla a «pay as you go».
5. SMS: al final, porque los códigos ya llegan por correo.
