# Brechas del contrato de la API · compradores

Compara lo que piden las pantallas del comprador (C1 a C31, a través de `@clover/datos-compradores`) con lo que el servidor da. Revisado el 25/12/2026 contra una API real con su propia base. El cliente está en `packages/datos-compradores/src/api/`; `contrato.ts` se genera con `npm run contrato -w @clover/datos-compradores`.

**En modo API ya no sale ningún dato de ejemplo.** Lo que no tiene ruta falla con `no_implementado` («Todavía no está disponible.») o llega vacío. La lista de los que quedan está en `repo.faltantes`; `avisarmeDePais` ya está conectado.

## 1. Resuelto en la segunda ronda (01/12/2026)

| Pantalla | Brecha | Cómo se resolvió |
| --- | --- | --- |
| C1 | ~~La tarjeta no traía `valor_premio`, `cierre_ventas_en`, `reservados`, `estado` ni el id del rifador: el cliente pedía la ficha de cada tarjeta~~ | `GET /rifas`: una sola llamada, sin una petición por tarjeta |
| C1 | ~~Categorías distintas a las del dominio, una sola por filtro, sin tramos de cantidad, sin «recomendadas» ni «más vendidas»~~ | `GET /categorias/catalogo` (grupos) y `GET /rifas?grupo=&categorias=&cantidad_min=&cantidad_max=&orden=mas_vendidas\|recomendadas`. El cliente ya no traduce ni filtra en local |
| C2 | ~~Sin id del rifador, `ancho_numero`, `usa_serie` ni conteo de preguntas~~ | `GET /rifas/{codigo}`: `rifador_id`, `rifador.id` (`US-…`), `ancho_numero`, `usa_serie`, `cifras_ganadoras`, `preguntas` |
| C2 y C4 | ~~Disponibilidad solo por sondeo~~ | `GET /rifas/{codigo}/numeros/eventos` (SSE) y `GET /rifas/{codigo}/conteos` (ETag, 304). Se probó en vivo: 200 → 304 y un evento SSE recibido |
| C4 | ~~Bloques de un solo nivel; no había azar sin reservar~~ | `GET /rifas/{codigo}/numeros?desde=&hasta=&tamano_bloque=` y `GET /rifas/{codigo}/numeros/azar?cantidad=&excluir=` |
| C4 | ~~Las rutas de rango y de búsqueda estaban pendientes~~ | `…/numeros/rango` y `…/numeros/{numero}`: «listo» |
| C6 | ~~La reserva no traía `creado_en`~~ | `creada_en` en `ReservaCreada` y en `DetalleReserva` |
| C7 | ~~Talón sin fecha de compra ISO; valor como texto; código con prefijo `ENSAYO-`~~ | El talón trae `comprado_en`, `valor`, `titular` y `codigo_corto` (sin `ENSAYO-`) |
| C9 | ~~Boleto compacto sin código, titular, fecha ni valor: el cliente pedía el detalle de cada boleto~~ | `GET /boletos` trae `codigo_verificacion`, `codigo_corto`, `comprado_en`, `precio_pagado`, `titular` y `estado`. Queda una ficha por **rifa** distinta (§3.4) |
| C10 | ~~Fecha de compra solo como texto; línea de tiempo sin fechas ISO~~ | `GET /boletos/{id}`: `comprado_en`, `valor`, `rifador_id` y `fecha` ISO por paso |
| C15 | ~~Faltaban `rifa_codigo`, cantidad, vendidos, cierre, regla, resultado y fechas; el cliente las sacaba de los textos~~ | `GET /verificador/{codigo}`: `codigo_corto`, `rifa_codigo`, `cantidad_boletos`, `vendidos`, `cierre_ventas_en`, `fecha_sorteo`, `loteria`, `regla`, `cifras`, `ancho_numero`, `usa_serie`, `resultado_sorteo`, `comprado_en` y `rifador_id` |
| C16 | ~~No existían las preferencias, cambiar datos sueltos, cambiar correo o celular ni eliminar la cuenta~~ | `GET /usuarios/yo/cuenta`, `PATCH /usuarios/yo`, `POST /usuarios/yo/contacto` y `…/confirmacion`, `GET` y `PUT /usuarios/yo/notificaciones`, `DELETE /usuarios/yo` |
| Todas | ~~Errores sin documentar en el OpenAPI~~ | `ErrorRespuesta` en 400, 401, 403, 404, 409, 422 y 429, más `docs/api/ERRORES.md` |
| Todas | ~~Fechas en UTC (`Z`, `+00:00`)~~ | Todas salen con `-05:00`. El cliente ya no convierte |
| Contrato | ~~El generador no veía las salidas~~ | La API responde `application/json; charset=utf-8`. Se ajustó `generar-contrato.mjs` en el paquete, sin cambios en el backend |

## 2. Fallos del servidor que se ven en pantalla

La migración `0035` (25/12/2026) resolvió los demás: premios de la siembra, fotos que no abrían, «En venta», nombre en el comprobante, prefijo `ENSAYO-`, bloque sugerido y demora del cierre de ventas. Está todo conectado.

1. **404 que el navegador anota en consola:** `GET /verificador/CLV-9999-ZZZZ` (`CODIGO_NO_ENCONTRADO`) y `GET /rifas/{codigo}/resultado` antes del sorteo (`SORTEO_NO_PROGRAMADO`). Son correctos, pero ensucian la consola.

Los de comprar y recibir están en la sección 8.

## 3. Brechas de forma que quedan

1. **Rifador por id (C19).** No hay `GET /rifadores/US-…`; el perfil se arma con las rutas sociales y el catálogo.
2. **Garantías (C3).** `filas[].comprobante` trae pares `{etiqueta, valor}`, sin documento. Las pantallas muestran los datos; solo el respaldo tiene PDF (`/respaldos/{codigo}/documento.pdf`).
3. ~~**Fotos de la rifa.** Solo había ruta para la portada~~: resuelto con `0035` (`fotos_url` en la rifa y en cada premio).
4. **C9: una ficha por rifa.** `GET /boletos` ya trae casi todo; el cliente todavía pide `GET /rifas/{codigo}` por cada rifa distinta.
5. ~~**Resultado oficial de la lotería** sin enlace~~: llega `resultados_url`. Hoy está vacío en todas las loterías; el botón sale solo si llega.
6. **Perfil público de un comprador solo por alias.** `GET /compradores/US-…` → `404 PERFIL_NO_DISPONIBLE`. El cliente recuerda el alias de cada id que ya vio; un enlace directo con el id no abre.
7. **Fotos en el primer mensaje a alguien nuevo:** el servidor las rechaza hasta que la otra persona acepta.
8. ~~**Datos del jugador** sin dirección ni PEP~~: resuelto con `0035`.
9. **Documentos sueltos.** No existen `/boletos/{id}/documentos` ni `/cuenta/documentos`; el cliente arma la lista con las rutas de PDF que conoce.
10. **Reserva tras un pago rechazado:** queda en `cancelada`, igual que si la persona la cancela.
11. **Prueba del sorteo aleatorio.** `GET /rifas/{codigo}/prueba-sorteo` no trae el bloque ni un enlace a la lista de vendidos. Lo que falta se muestra como «No disponible». La grabación llega sin enlace de video y solo cuando el panel termina la transmisión.
12. ~~**`nota_video`** hablaba de una cadena de bloques que no había~~: resuelto con `0035`.
13. **Prueba del sello en PDF.** Con el sellador simulado, `GET /boletos/{id}/prueba-sello.pdf` → `409 SELLO_SIN_REGISTRO`. Es lo esperado; la app solo ofrece ese PDF cuando el registro es el real, así que falta probarlo con uno real.

## 4. Sin ruta o sin pantalla

| Qué | Qué falta |
| --- | --- |
| ~~Código para recibir el premio~~ | Hecho: `/boletos/{id}/premio/entrega` y la entrega de un combo (sección 8) |
| Preguntas frecuentes (C16) | El contenido |

### Dónde se enchufa lo que otras personas están agregando

| Módulo | Rutas | Dónde |
| --- | --- | --- |
| ~~Respaldo~~ | `/respaldos/{codigo}`, `/premios/{boleto_id}/respaldo` | Hecho: `/rc/{codigo}`, `/verificador` y `/boletos/{id}/premio/respaldo` (sección 8) |
| Revisión automática | `verificacion` de `/premios/{boleto_id}` | `reclamoDe` en `api/mapeo.ts`: ya lee aprobado, en revisión, rechazo y foto por repetir |
| Más PDF | cualquiera | `documentos` en `api/index.ts`; las pantallas bajan con `repo.descargar(ruta)` |

## 5. Errores

Los códigos de `docs/api/ERRORES.md` se traducen a `ErrorDatos` en `CODIGOS_API` (`api/index.ts`). El original queda en `detalle.codigoApi` y el mensaje del servidor se muestra tal cual. Un código nuevo sin traducir cae en `desconocido`, con su mensaje.

## 6. Norma de Coljuegos

1. **Plazos:** ~~cierre 3 horas antes, reclamo de 30 días~~. `GET /parametros` ya trae `cierre_ventas_regla` = `dia_habil_anterior`, `cierre_ventas_hora` = 23:00 y `plazo_reclamo_premio_meses` = 12. `reserva_minutos` = 10 sigue con fuente «supuesto».
2. **Vigencia del código de ingreso:** no hay parámetro. La app usa `expira_en` y `reenviar_desde` de `POST /acceso/codigos`; el «Espera 10 minutos» del bloqueo local sigue escrito a mano.
3. **Huella del boleto:** ~~no llegaba~~. Llega con el sello y su comprobación.

## 7. Cuenta y comunidad (25/12/2026)

Conectado y recorrido con clics contra la API real (base `clover_con_com`): regalos completos, gustos, avisos, idioma y país, tu gente, comunidad, grupos, solicitudes, bloquear y reportar. Los métodos están en `packages/datos-compradores/src/api/cuenta-comunidad.ts` y `api/social.ts`.

### Fallos del servidor

Resueltos el 25/12/2026 (ver `docs/api/CAMBIOS.md`): regalos sin haber comprado (lista vacía), perfil de quien nunca lo abrió («comprador.0040»), foto y miembros de un grupo en la conversación y «Tú: Compartiste una rifa». El canal de una rifa ya se crea una sola vez aunque lleguen dos peticiones juntas.

Queda:

1. **Asistente simulado:** a «¿Puedo comprar la moto Yamaha RF-00142 desde aquí?» responde «No encontré motos en venta», y la rifa está en venta. Se revisa con el modelo real.
2. **Siembra:** RG-0142-2 está con Clover antes de vencer su plazo (27/12/2026). La web ya no lo cuenta como vencido.

## 8. Comprar y recibir (25/12/2026)

Conectado y recorrido con clics contra la API real: compra, combo, identidad, propuestas de fecha, código, confirmación y respaldo hasta «Clover cumplió».

### Fallos del servidor

Resueltos el 25/12/2026 (ver `docs/api/CAMBIOS.md`): la foto de la declaración se guarda en PDF, la dirección de quien ganó sirve para aceptar la fecha, el aviso de la entrega y el respaldo: un premio equivalente vale lo mismo o más que el prometido.

`GET /boletos` con 1.570 boletos tarda 0,08 s en el servidor: la demora que se vio (1,4 a 10,5 s) era del computador con todo prendido. Se vuelve a medir en AWS.

### Lo que falta en la API

| Qué | Qué falta |
| --- | --- |
| Verificador del respaldo | `GET /verificador/{codigo}/sello` no trae el valor del boleto ni el del premio |
| Identidad en el celular | No hay ruta para empezarla en la web y seguirla en el celular |
| El caso del respaldo | Los pasos llegan sin `detalle` y no dice quién lo atiende |
| Comprar desde otro país | No hay una marca de «fuera de Colombia»: llega como lugar desconocido |
| Vivienda | No hay archivo de la minuta. Con la API, «Pedirla» abre el chat |
| Papeles de cada premio | Llega el tipo de papel, no el archivo. El visor dice «Resumen de lo que revisó Clover» |

## 9. Por retomar

- **Sin recorrer:** el aviso `pais_abierto` (nadie abre un país en la siembra), la cámara y los permisos reales del navegador, y `navigator.share`.
- **A 768 y 390** se recorrió con clics la compra (a 768, hasta la pasarela); a 390, también pedir el respaldo y crear un grupo. Lo demás se revisó a la vista, sin repetir cada clic.
- **Menores de la web:** `/avisos` ocupa 680 px a la izquierda; en inglés, algunos textos de la ficha del combo siguen en español; «Invita con el enlace» sigue a la vista aunque se apague el enlace.
- **App móvil de compradores:** tiene su propia copia de `filaDePremio`, sin los estados nuevos de la propuesta y del acta.

Para repetirlo: la web corre aparte con `CLOVER_DIST=.next-3121`, `NEXT_PUBLIC_CLOVER_DATOS=api` y `NEXT_PUBLIC_CLOVER_API_URL`. Entrar a la misma cuenta desde otro lado cierra la sesión del navegador.
