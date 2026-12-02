# Brechas del contrato de la API · compradores

Es para la sesión del backend. Compara lo que piden las pantallas del comprador (C1 a C31, a través de `@clover/datos-compradores`) con el contrato de la **segunda ronda**: `docs/api/openapi.json`, 128 de 128 rutas «listo», regenerado el 01/12/2026. El cliente está en `packages/datos-compradores/src/api/` (`index.ts`, `mapeo.ts` y `contrato.ts`, que se genera con `npm run contrato -w @clover/datos-compradores`).

Lo resuelto va **tachado**, con la ruta que lo resolvió. Lo pendiente está en §2 a §5.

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

## 2. Datos que todavía no cuadran con la historia común

Respuestas reales del 01/12/2026, segunda ronda.

1. **Cierre de ventas de la moto: 20:00 en la API, 18:00 en la historia.**
   - `GET /rifas/RF-00142` → `"cierre_ventas_en": "2027-01-15T20:00:00-05:00"`. Igual en la tarjeta y en el verificador.
   - Todas las rifas de la API cierran 3 horas antes del sorteo.
   - `diseno/comp/f2.md` (decisión 5) dice 18:00, 5 horas antes.
   - Hay que fijar una sola regla. La web muestra lo que diga la fuente.
   - **Con la norma (plan A-01) las dos quedan mal:** el cierre es un día hábil antes del sorteo. La API todavía calcula `cierre_ventas_en` con `cierre_ventas_horas_antes` = 3 (§6.1).
2. **iPhone 17 Pro (RF-00151).**
   - La API dice `estado: "en_venta"`, con las ventas abiertas y el cierre `2026-12-02T20:00:00-05:00`. Es coherente consigo misma (hoy es 01/12), pero la historia lo tiene con las ventas cerradas y el sorteo pendiente.
   - El código de Laura en la API es `CLV-0037-AKSN`; el de la historia, `CLV-0037-P4D9`, responde `no_existe`.
3. **Códigos de la historia que no existen en la API.**
   - El boleto anulado `CLV-0311-9TX4` (C15 «Boleto anulado») no existe.
   - El prefijo ya no estorba: `codigo_corto` = `CLV-0427-7KQ2` cuadra con la historia y el verificador acepta las dos formas.
4. **Otras diferencias con la historia:**
   - La moto tiene 645 vendidos en la API y 640 en la historia.
   - Laura no tiene ciudad en la API; la historia dice Medellín.
   - `GET /boletos` trae el titular como «Laura Restrepo», mientras el talón y el verificador dicen «Laura R.». El cliente lo normaliza a «Laura R.».
5. **«Faltan 1 día»** (`GET /rifas/RF-00151` → `"faltan": "Faltan 1 día"`), cuando `GET /boletos` dice «Falta 1 día». La web calcula su propio texto.

## 3. Brechas de forma que quedan

1. **Ruta pública del rifador (C19).**
   - No hay `GET /rifadores/{id}`.
   - Con el id `US-…`, el cliente arma el perfil con la ficha de una de sus rifas y la lista con el catálogo. No hay descripción, seguidores, videos ni rifas pasadas (`pasadas: []`).
   - Si el rifador no tiene rifas en venta, C19 cae a los datos de ejemplo.
2. **Garantías (C3) sin documento.**
   - `GET /rifas/{codigo}/garantias` → `filas[].comprobante` son pares `{etiqueta, valor}`, sin PDF ni enlace.
   - Ahora existe `GET /archivos/{referencia}/contenido`, pero la fila no trae una `referencia`.
3. **Línea de tiempo por rifa.** Solo existe dentro de un boleto (C10) o del verificador (C15). La fecha de entrega del premio no viene: el paso «Entrega del premio» llega sin fecha acordada.
4. **C9: una ficha por rifa.** La lista ya trae lo del boleto, pero el dominio pinta la rifa completa (premio, lotería, regla). El cliente pide `GET /rifas/{codigo}` una vez por cada rifa distinta. Con la tarjeta de `/rifas` dentro de cada sección de `/boletos` no haría falta.
5. **La tarjeta de `GET /rifas` no trae `descripcion` ni `reglas`.** No hacen falta en C1; si otra pantalla usara la tarjeta, tendría que pedir la ficha.
6. **Estados de reserva sin `enum`.**
   - `DetalleReserva.estado` y `ReservaCreada.estado` son `string`.
   - Un pago rechazado deja la reserva en `cancelada`, igual que si la persona cancela. Ejemplo: `GET /reservas/1f1bc7aa-…` → `{"estado": "cancelada", "vigente": false, "pago": {"estado": "rechazado", …}}`.
   - Falta el `enum` (`activa`, `pagada`, `cancelada`, `vencida`) o un estado `pago_rechazado`.
7. **C4 abre en un bloque agotado.**
   - `GET /rifas/RF-00142/numeros` → el primer bloque es `{"desde": 0, "hasta": 99, "disponibles": 0, "vendidos": 100, "texto": "Sin disponibles"}`, y así hasta el 0599.
   - Conviene un `bloque_sugerido`, o que la siembra reparta los vendidos.
8. **404 que el navegador anota en consola.** Son respuestas correctas del contrato, pero Chrome las registra como «Failed to load resource»:
   - `GET /verificador/CLV-9999-ZZZZ` → `404 CODIGO_NO_ENCONTRADO`.
   - `GET /rifas/RF-00151/resultado` antes del sorteo → `404 SORTEO_NO_PROGRAMADO` (sigue igual en la segunda ronda).
   - Conviene responder 200 con un estado (`{"existe": false}` o `{"estado": "sin_sorteo"}`).
9. **Cuenta (C16):**
   - Las preferencias `canales` (novedades del canal) y `correo` del diseño no existen en `/usuarios/yo/notificaciones`. El cliente las guarda en memoria.
   - El permiso del navegador es local, como debe ser.
10. **`buscarNumero`:** `BusquedaNumero` trae `cercanos_disponibles`, pero el dominio devuelve solo la celda. Si C4 quiere mostrar los cercanos, hay que ampliar el dominio. Esta brecha es del cliente, no del contrato.

## 4. Fuera de esta entrega del backend: siguen con datos de ejemplo

Estas pantallas no tienen ruta. El cliente las delega al respaldo de ejemplo (`faltantes` en `crearRepositorioApi`):

| Pantalla | Métodos del repositorio |
| --- | --- |
| ~~C12 Ganaste · C13 Verificación del ganador · C14 Entrega~~ | ~~`reclamo`, `enviarVerificacion`, `aceptarEntrega`, `proponerEntrega`, `subirDeclaracion`, `confirmarRecibido`~~. Ya van contra `/premios` (módulo «dinero y entrega», C12–C14 de `docs/api/CAMBIOS.md`); solo los ids del ejemplo (`b-0058`) siguen en el respaldo |
| C16 Cuenta, reclamos de soporte | `abrirReclamo`, `reclamoCuenta` |
| C17 Descubrir · C18 Intereses | `descubrir` y `guardarRifa`. Los intereses ya van a la API (`PATCH /usuarios/yo`) |
| C19 Perfil del rifador | `seguir`; el perfil completo (§3.1) |
| C20 Preguntas | `preguntas` y `preguntar`. La ficha ya trae el conteo (`preguntas: 0`) |
| C21 Mi perfil · C22 Otro comprador · C23 Privacidad | `perfilComprador`, `privacidad`, `guardarPrivacidad`, `bloquear`, `desbloquear` |
| C24 a C28 Mensajes, conversación, grupo, crear grupo, canal | `conversaciones`, `conversacion`, `mensajes`, `enviarMensaje`, `grupo`, `crearGrupo` |
| C29 Reportar | `reportar` |
| C30 Asistente · C31 Compra guiada | `preguntarAsistente` |

El respaldo de ejemplo usa sus propios ids (`moto-yamaha-mt03`), no los de la API (`RF-…`). Lo que se delega con un id de la API (preguntas, premio, perfil de comprador) responde `no_encontrado`, y las pantallas lo muestran como estado de error con «Reintentar».

## 5. Errores

Los códigos estables de `docs/api/ERRORES.md` se traducen a `ErrorDatos` en `CODIGOS_API` (`api/index.ts`), y el código original del backend queda en `detalle.codigo`. Los nuevos de esta ronda son:

| Backend | Dominio |
| --- | --- |
| `DATOS_NOMINATIVOS` | `datos_nominativos` |
| `CUENTA_CON_BOLETOS` | `cuenta_con_boletos` |
| `CUENTA_CON_RIFAS` | `cuenta_con_rifas` |
| `DESTINO_EN_USO` | `destino_en_uso` |
| 429 | `demasiadas_consultas` |

Los de la primera ronda no cambian: `no_encontrado`, `sin_sesion`, `no_disponible`, `reserva_vencida`, `codigo_invalido`, `rango_invalido`, `bloqueado` y `sin_conexion`.

## 6. Norma de Coljuegos (plan A-01 a A-14): lo que la API todavía no da

Revisado contra la API del 8000 el 01/12/2026 (respuestas reales). La web y el paquete ya leen cada dato si llega, con los nombres del plan (`docs/coljuegos/PLAN.md`); mientras no llegue, la web muestra lo que dice la fuente y no lo corrige a mano.

1. **Plazos de la norma sin cambiar en `GET /parametros`.**
   - `plazo_reclamo_premio_dias` = 30 (supuesto). La norma (A-02) pide un año: `plazo_reclamo_premio_meses` = 12, fuente «ley». La web dice lo que traiga el premio (`plazo`) y el texto de los parámetros: hoy, «30 días».
   - `cierre_ventas_horas_antes` = 3 (supuesto) y no existen `cierre_ventas_regla` ni `cierre_ventas_hora` (A-01). `GET /rifas/RF-00142` → `"cierre_ventas_en": "2027-01-15T20:00:00-05:00"`, 3 horas antes del sorteo de las 23:00. La web muestra esa fecha.
   - `reserva_minutos` = 10 con fuente «supuesto»; A-03 pide fuente «ley» (§3.3.2 p.30). El valor ya cuadra.
   - No hay parámetro para la vigencia del código de ingreso ni para el bloqueo por intentos. La web toma `expira_en` y `reenviar_desde` de `POST /acceso/codigos` (antes decía «5 minutos» y «45 s»; la API da 10 minutos y 60 s). El texto «Espera 10 minutos» del bloqueo local sigue escrito a mano.
2. **Registro del jugador: campos fuera del contrato.** `DatosJugadorEntrada` (`PUT /cuenta/jugador`) no tiene `direccion_residencia` (A-05), el tipo PEP (`tipo_documento` solo admite `cc`, `ce`, `ppt` y `pasaporte`) ni `autoriza_datos`. La web los pide y el paquete no los envía.
3. **Regla de registro apagada en el 8000.** `POST /reservas/{id}/pagos` no exige el registro (`DATOS_JUGADOR_INCOMPLETOS`, `DATOS_JUGADOR_POR_ACTUALIZAR`) en la API de ensayo del iPhone del usuario. La web igual manda a «Completa tu registro» antes de pagar.
4. **Huella del boleto (A-09).** Ni `GET /boletos`, ni `GET /boletos/{id}`, ni `GET /verificador/{codigo}` traen `hash_boleto`, `hash` o `hash_coincide`. C7, C10 y C15 no muestran nada hasta que lleguen. Las capturas de `capturas/norma/` los agregan en el navegador.
5. **Estado de la norma (A-10).** Ninguna vista de números, boleto o verificador trae `estado_coljuegos` (A, D, R, V, N, G). Sin él, la web solo puede decir Disponible, Reservado, Vendido y Tuyo: «No vendido» y «Ganador» en la cuadrícula esperan ese dato. C11 decide «Ganador» por el resultado, como antes.
6. **Ventas suspendidas (A-14).** `GET /rifas/{codigo}`, `GET /rifas/{codigo}/conteos`, la tarjeta de `GET /rifas` y `GET /parametros` no traen `ventas_suspendidas`. El error `423 VENTAS_SUSPENDIDAS` ya está en `ERRORES.md` y el cliente lo traduce (con `detalles.motivo`).
7. **Medios de pago con código de la norma (A-12).** `medios_pago` sigue siendo una lista de códigos (`["pse", "tarjeta", "nequi", "daviplata"]`), sin `codigo_coljuegos` ni `estado`; tampoco lo trae `medios_pago` de `GET /reservas/{id}` (`{clave, nombre, descripcion}`). C6 guarda el código si llega; hoy no llega.
8. **Ubicación de la compra (A-08): sin forma de leerla.** Reservar y pagar la aceptan y se probó que viaja (§ «Norma de Coljuegos» de `ENTREGA.md`). Ni `GET /reservas/{id}` ni el pago la devuelven, así que la app no puede confirmar el municipio que guardó la API.
9. **C12–C14 sin premio.** `GET /premios/{boleto}` responde 404 para un boleto que no ganó. La web ya no lo pide si el boleto no es ganador y muestra «Este boleto no tiene un premio por reclamar». Un `GET /premios` vacío responde 200, como debe.

