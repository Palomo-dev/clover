# Backend · módulos de extensión (prioridad 3)

Reglas para las cinco sesiones que construyen módulos en paralelo. La integradora (sesión del backend) es dueña
del núcleo, de la API del 8000 y de la base principal; cada módulo es dueño de su carpeta. **Nadie edita un
archivo que no es suyo**: lo pide en su `INTEGRAR.md`.

## 1. Plazas

| # | Módulo | Alcance | Prefijo de tablas | Puerto | Base API | Base pruebas |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `dinero_entrega` | A7 (desembolsos, conciliación, devoluciones, contracargos), C12–C14, R16, A8 | `de_` | 8011 | `clover_dinero_entrega` | `clover_test_dinero_entrega` |
| 2 | `soporte_control` | A9, C16 (reclamos), R18 (soporte), A11 (escritura), A12 | `sop_` | 8012 | `clover_soporte_control` | `clover_test_soporte_control` |
| 3 | `social_contenido` | C17, C18, R20, R21, A13, C19, C21–C23, C20, R26 | `soc_` | 8013 | `clover_social_contenido` | `clover_test_social_contenido` |
| 4 | `social_mensajes` | C24–C28, R22–R25, C29, A14, A15 | `msj_` | 8014 | `clover_social_mensajes` | `clover_test_social_mensajes` |
| 5 | `asistente` | C30, C31, R27, R28, A16 | `asi_` | 8015 | `clover_asistente` | `clover_test_asistente` |
| 6 | `piloto` | Piloto cerrado: invitados, consentimiento, correo real, avisos (infra/) | `pil_` | 8016 | `clover_piloto` | `clover_test_piloto` |
| 7 | `transparencia` | Boletos sellados, sorteo con número aleatorio, transmisión, verificador (TC1–TC5, TR1–TR3, TA1–TA4) | `trn_` | 8017 | `clover_transparencia` | `clover_test_transparencia` |
| 9 | `avisos` | Centro de avisos, correo, notificación al celular y SMS simulado; rebotes de SES (`CLOVER_SES_TEMA_AVISOS`) | `avisos`, `avisos_` | 8019 | — | — |
| 11 | `revision_automatica` | Semáforo de identidad, papeles, videos, fotos y rifas; muestra diaria e interruptor (panel) | `rev_` | 8021 | — | `clover_test_revision_automatica` |
| 10 | `regalos` | Regalos del rifador a quienes le compraron: elección al azar, entrega y prueba | `reg_` | 8020 | — | — |
| 23 | `juego_responsable` | Límites de gasto, pausa, autoexclusión y su sección del panel | `jue_` | 8023 | — | — |
| 12 | `respaldo` | Respaldo de entrega Clover: compromiso, casos, compra entre dos personas y fondo | `res_` | 8022 | — | — |
| 24 | `identidad` | Lector propio de la cédula, prueba de vida y comparación del rostro, con modelos que corren en el servidor. Los usan el registro del jugador, la entrega del premio y el alta de rifadores; lo dudoso lo mira una persona | `ide_` | 8024 | — | — |

Las diez bases ya existen. La API del **8000** y las bases `clover`, `clover_test` y `clover_recorrido` son de
la integradora: el código se niega a usarlas si hay un módulo en construcción activo.

## 2. Dónde vive un módulo

```
backend/app/modulos/<m>/
  registro.py        MODULO = Modulo(...)   ← lo único que el núcleo lee
  INTEGRAR.md        tus pedidos a la integradora
  modelos.py         tus tablas (se importa solo si el módulo está activo)
  rutas*.py, servicio*.py, esquemas.py …   libre
  migraciones/       tu rama de Alembic (la crea scripts.modulo … revision)
backend/tests/<m>/   tus pruebas (solo se recogen si el módulo está activo)
```

Un módulo está **activo** si está en `app/modulos_integrados.py` (lo edita solo la integradora, al integrar) o en
la variable `CLOVER_MODULOS`. `python -m scripts.modulo <m> …` la pone por ti. Inactivo, tu código no se importa:
ni la API del 8000 ni las pruebas de nadie lo ven.

## 3. Cómo se declara (sin editar archivos compartidos)

```python
# app/modulos/<m>/registro.py
from app.core.modulos import Modulo
from app.modulos.<m> import rutas

def _al_iniciar() -> None:          # una vez al armar la app; idempotente
    from app.core import eventos, proveedores
    eventos.suscribir("sorteo.confirmado", servicio.al_confirmar_sorteo)
    proveedores.registrar("entregas", servicio.Entregas())

MODULO = Modulo(
    nombre="<m>",
    descripcion="…",
    routers=[rutas.router],                       # se incluyen con el formato de error común
    permisos={"finanzas": ["desembolsos.aprobar"]},   # SOLO permisos nuevos; se suman a la matriz de A11
    motivos=[{"lista": "contracargo_rechazo", "codigo": "sin_soporte", "texto": "…", "minimo_detalle": 10}],
    parametros=[{"clave": "contracargo_dias_respuesta", "valor": 10, "unidad": "días",
                 "fuente": "supuesto", "referencia": "…", "descripcion": "…"}],
    tablas_catalogo={"de_bancos"},                # tablas tuyas que NO se vacían entre pruebas
    sembrar_catalogo=semilla.catalogo,            # fn(db): inserta lo que falte (ON CONFLICT DO NOTHING), sin commit
    sembrar_ensayo=semilla.ensayo,                # fn(db) -> [líneas]: datos de ejemplo, idempotente y aditivo
    trabajos={"vencer_entregas": trabajos.vencer},    # fn(db) -> int, hace su commit
    al_iniciar=_al_iniciar,
    plan_contrato=[("A7", "GET", "/admin/desembolsos", "Bandeja de desembolsos")],
)
```

- **Modelos:** clases de `app.core.db.Base` en `modelos.py`, tablas con tu prefijo. Puedes poner `ForeignKey` a
  tablas del núcleo (`usuarios.id`, `rifas.id`, `sorteos.id`, `boletos.id`, `pagos.id`, `archivos.id`…), nunca
  al revés. Nunca alteres una tabla del núcleo: pídelo.
- **Rutas:** recursos en español. Bajo `/admin/…` lo del panel, `/rifador/…` lo del rifador, `/cuenta/…` o el
  recurso público lo del comprador. Una ruta que ya existe no se puede redefinir (la prueba del marco lo detecta).
- **Permisos, motivos, parámetros:** códigos nuevos y propios. Los parámetros llevan fuente «ley» o «supuesto».
  Se siembran solos al migrar y al empezar las pruebas.
- **Semilla de ensayo:** la llama `scripts.sembrar` después de la del núcleo.

### Trabajos en segundo plano (`app/trabajos.py`)

Corren dentro de la API, en **carriles**: cada carril tiene su hilo, y dentro de él los trabajos van uno tras otro.

| Carril | Cada | Qué va ahí |
| --- | --- | --- |
| `sorteo` | 5 s | Cierre de ventas, sorteo con número aleatorio, transmisión |
| `personas` | 5 s | Reservas que vencen, pagos simulados, elección y plazos de regalos, propuestas del asistente que vencen |
| `avisos` | 5 s | Avisos programados, reparto y salida al celular |
| `correos` | 5 s | Correos de avisos y del piloto, avisos a la autoridad, recordatorio de la cuenta bancaria |
| `pulsos` y `vivos` | 5 s | Del en vivo: dejar el pulso al lado del video; volver a prender el que se cayó e insistir en el corte que falló |
| `plazos` | 30 s | Entregas, respaldo, cambios programados, desembolsos y pagos |
| `respuestas` | 30 s | Lo que le pregunta a un modelo: respuestas automáticas y revisión automática |
| `videos` | 30 s | Convertir los videos y reconocer lo que muestran |
| `dinero` y `operador` | 30 s | Lo que le habla por red a la pasarela, al banco y al operador |
| `sellado` | 30 s | Sello de boletos, listas y PDF |
| `fondo` | 30 s | Todo lo que no está en la lista: purgas, comparaciones, gustos, fraude |

- **Dónde corren.** En internet, en su propio proceso: `python -m app.modulos.piloto.arranque trabajos` (servicio `trabajos` de
  AWS), con la API en `CLOVER_TRABAJOS_INTERVALO_SEGUNDOS=0`. En el computador, dentro de la API. Por eso un trabajo no le puede
  dejar nada en memoria a la API ni al revés: todo pasa por la base.
- **Elige el carril.** Un trabajo nuevo cae en `fondo`. Si lo espera una persona o tiene hora, pide en `INTEGRAR.md` que se
  agregue a `CARRILES` con su nombre completo (`<m>.<trabajo>`).
- **Firma:** `fn(db) -> int` (cuántos procesó), con su commit. Usa la sesión que recibe. Si algo puede pasar en una petición a la
  vez, sigue tomando candado de fila: el del trabajo solo evita que corra dos veces.
- **Varias instancias:** antes de correr, cada trabajo toma `pg_try_advisory_lock` en su propia conexión. Si otra instancia lo
  tiene, lo salta. Necesita conexión directa a PostgreSQL, no un PgBouncer por transacción.
- **Si es largo**, guarda por tandas cortas y pregunta `trabajos.sigue()` después de cada commit. El turno dura 10 s; si queda
  algo, vuelve en 1 s. Al apagar la API termina la tanda en curso y no más.
- **Si falla**, queda en el registro como `trabajo_fallido` con su nombre y se intenta en la vuelta siguiente. Los demás siguen.
  Uno de más de 30 s deja `trabajo_lento`.
- **Conexiones:** hasta 8 por instancia, del mismo grupo de la API. Tiempos: `CLOVER_TRABAJOS_INTERVALO_SEGUNDOS` (0 apaga todo) y
  `CLOVER_TRABAJOS_INTERVALO_RAPIDO_SEGUNDOS`.
- **En las pruebas** el ciclo está apagado: llama tu función, o `trabajos.ejecutar_carril("avisos")`.

## 4. Migraciones sin choques

Cada módulo tiene su **rama** de Alembic en `app/modulos/<m>/migraciones/` (`branch_labels=("<m>",)`, ids
`<m>_0001`, `<m>_0002`…). La primera cuelga de la cabeza del núcleo (hoy `0009`; las ramas ya creadas pueden seguir colgadas de `0007`). Solo se cargan las ramas de
los módulos activos: tu migración a medio hacer no la ve nadie más.

```powershell
.venv\Scripts\python -m scripts.modulo <m> revision -m "crea tablas de entregas"   # escribe el upgrade/downgrade
.venv\Scripts\python -m scripts.modulo <m> migrar                                  # sube heads en clover_<m> y siembra
```

- Revisiones aditivas, con `downgrade` que funcione. Nombres de restricciones con `op.f(...)` (la convención
  ya agrega `ck_`, `fk_`…). Nada destructivo sobre datos de otros.
- No uses `alembic` a secas: no ve las ramas. Usa `scripts.modulo` o `scripts.migrar`.
- **Al integrar**, la integradora sube tu rama en la base principal y une las cabezas con un `merge`.

## 5. Pruebas aisladas

Cada sesión usa **su** base de pruebas (`CLOVER_DATABASE_URL_PRUEBAS`; `scripts.modulo` la pone):

```powershell
.venv\Scripts\python -m scripts.modulo <m> pruebas            # tests/<m>/ contra clover_test_<m>
.venv\Scripts\python -m scripts.modulo <m> pruebas --todo     # toda la suite + la tuya: antes de pedir integración
.venv\Scripts\python -m scripts.modulo <m> pruebas -k entrega # lo demás va a pytest
```

- El arnés (`tests/conftest.py`) migra la base, siembra el catálogo y vacía las tablas antes de cada prueba
  (salvo las de catálogo). Fixtures: `cliente` (TestClient), `db` (Session). Fábricas en `tests/fabricas.py`
  (`crear_usuario(db, roles=(…,))`, `crear_admin`, `crear_rifador`, `crear_rifa`, `vender`, `ir_a`…).
- Con un módulo en construcción activo, el arnés se niega a usar `clover_test`.
- Prueba los sustitutos: tu módulo debe funcionar sin los demás (§7).

## 6. Puerto propio

```powershell
.venv\Scripts\python -m scripts.modulo <m> api      # crea bases, migra, siembra (núcleo + tuya) y sirve en tu puerto
.venv\Scripts\python -m scripts.modulo <m> entorno  # imprime las variables por si corres algo a mano
```

Archivos subidos en ensayo: `backend/almacen/<m>/`. Recorrido de ensayo contra tu API:
`python -m scripts.recorrido_ensayo --api http://127.0.0.1:<puerto>` (usa tu base, no la principal).

## 7. Dependencias entre módulos: eventos y proveedores

Nadie importa el código de otro módulo de extensión. Se habla por **eventos** (el núcleo o un módulo avisa que algo
pasó) o por **proveedores** (interfaces con dueño). Todo tiene un **sustituto** que funciona hoy.

### Eventos (`app/core/eventos.py`)

`eventos.suscribir(nombre, fn)` en `al_iniciar`; `fn(db, datos)` corre en la misma transacción de quien publica,
dentro de un SAVEPOINT: si falla, se deshace solo lo suyo, la operación sigue y el aviso queda en `eventos_fallidos`.
El trabajo `reintentar_eventos` lo repite (1 min, 5 min, 15 min, 1 h, 4 h y 12 h); si se acaban los intentos queda
«agotado» y en la bitácora. Por eso **cada suscriptor se debe poder repetir sin duplicar**, y si habla de un estado
pregunta `eventos.ya_paso(estado_actual, hacia)`: el reintento puede llegar cuando ya cambió. No hace commit. `datos` es JSON simple (ids y códigos en texto), sin datos sensibles.

| Evento | Quién lo publica | Datos |
| --- | --- | --- |
| `rifa.estado_cambiado` | núcleo (`rifas.ciclo.cambiar_estado`) | `rifa_codigo, rifa_id, rifador_id, desde, hacia, motivo, actor_id` |
| `pago.estado_cambiado` | núcleo (`pagos`) | `referencia, tipo, desde, hacia, monto, rifa_id, pagador_id, motivo` |
| `sorteo.confirmado` | núcleo (A6, confirmar resultado; con número aleatorio, `sorteos.aleatorio.confirmar`) | `sorteo_id, rifa_codigo, rifa_id, intento, resultado, numero_ganador` |
| `sorteo.corregido` | núcleo (A6, corrección aprobada) | `sorteo_id, rifa_codigo, rifa_id, aprobacion, resultado` |
| `sorteo.reprogramado` | transparencia | `rifa_codigo, rifa_id, nueva_fecha` |
| `entrega.creada` | dinero_entrega | `rifa_codigo, entrega, ganador_id` |
| `entrega.ganador_verificado` · `entrega.agendada` · `entrega.acta_registrada` · `entrega.cerrada` | dinero_entrega | `rifa_codigo, entrega` |
| `entrega.vencida` | dinero_entrega | `rifa_codigo, entrega, plazo` (`reclamo` o `entrega`) |
| `entrega.paso` | dinero_entrega | `rifa_codigo, entrega, desde, hacia, motivo` (cada cambio de estado de la entrega) |
| `entrega.incumplimiento` | dinero_entrega | `rifa_codigo, entrega, motivo_codigo, rifador_id` (para el caso de A9) |
| `dinero.desembolso_transferido` | dinero_entrega | `rifa_codigo, desembolso, valor` |
| `dinero.rifa_liquidada` | núcleo (`sorteos`, al liquidar) | `rifa_codigo, ventas, comision, neto` |
| `dinero.pago_programado` · `dinero.pago_a_una_persona` · `dinero.pagos_solos_apagados` | dinero_entrega | el pago quedó con fecha · volvió a una persona (`motivo`: `cambio_antes_de_salir`, `no_salio`, `frenado`, `apagado`) · alguien apagó el interruptor |
| `juego.*` | juego_responsable | límites, pausas, autoexclusión, regreso, cobros que llegan tarde y cuentas repetidas; `avisos/control.py` los vuelve mensajes |
| `respaldo.*` | respaldo | del compromiso: `pendiente, firmado, activo, por_vencer, cerrado, anulado`; del caso: `pedido, en_uso, rifador_llamado, cotizado, equivalente_propuesto, respuesta_ganador, compra_primera_aprobacion, compra_aprobada, compra_rechazada, entrega_agendada, recibido, entregado, entregado_por_clover, caso_cancelado, cobro_registrado`; tope, póliza y fondo: `tope_pedido, tope_aprobado, tope_negado, poliza_recibida, poliza_aceptada, poliza_rechazada, fondo_aportado` |
| `regalo.*` | regalos | de la ronda: `programado, fecha_cambiada, solicitado, cerrado, ganador_elegido, entregando, cumplido, cancelado`; de cada persona: `recordar_datos, datos_cambiados, entrega_por_entregar, entrega_enviado, entrega_cumplido, entrega_atrasado, entrega_en_revision, entrega_vencido, recordar_entrega, a_una_persona, plazo_de_entrega_cerca, recordar_confirmar, informacion_agregada, respuesta_del_rifador, mensaje_de_clover, mensaje_al_rifador, ultimo_plazo, freno_puesto, freno_levantado, sancion_aplicada` |
| `dinero.devolucion_pagada` | dinero_entrega | `devolucion, valor` |
| `dinero.contracargo_recibido` | dinero_entrega | `contracargo, rifa_codigo, valor` |
| `dinero.caso_pedido` | dinero_entrega | `rifa_codigo, partida, tipo, motivo_codigo, detalle` (A7 «Abrir caso» → A9) |
| `reclamo.abierto` | soporte_control | `codigo, numero, perfil, tipo, usuario_id, rifa_codigo, referencia` (C16, R18 o caso abierto desde A9) |
| `cuenta.bloqueada` | soporte_control | `usuario_id, usuario_codigo, motivo_codigo` (una persona bloquea en A9) |
| `cuenta.desbloqueada` | soporte_control | `usuario_id, usuario_codigo` |
| `alerta.decidida` | soporte_control | `codigo, clase, regla, decision, evidencia_ref, mensaje_ref, proponer_advertencia, actor_id` |
| `video.enviado` | social_contenido | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado, riesgo` (R20) |
| `video.reconocido` | social_contenido | `video_id, video_codigo` (el reconocedor terminó de mirarlo) |
| `video.publicado` | social_contenido | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado` (A13 aprueba) |
| `video.rechazado` | social_contenido | ídem + `motivos` |
| `video.retirado` | social_contenido | ídem + `origen` (`rifador`, `sistema`, `moderacion`, `deshacer`) |
| `video.premios_confirmados` | social_contenido | `video_codigo, video_id, rifa_id` (una persona confirmó los premios del video) |
| `identidad.decidida` | núcleo (`rifadores`) | `verificacion_id, rifador_id, estado` (`aprobada` o `rechazada`), `motivo_codigo, actor_id` (`null` si pasó sola) |
| `usuario.cuenta_eliminada` | acceso | `usuario_id` |
| `sesion.reemplazada` | acceso | `usuario_id, momento` (entró desde otro dispositivo y se cerró la sesión de antes) |
| `revision.terminada` | revision_automatica | `area, objeto, objeto_id, rifador_id, revision_codigo, color, accion, modo, razones[]` (claves, sin texto), `version_reglas`. En observación sale con `accion: solo_anotada`: no avisar |
| `revision.area_apagada` · `revision.area_encendida` | revision_automatica | `area, desde, hacia, motivo_codigo, sola` (`true`: la apagaron los errores de la muestra). La primera es para avisarle al equipo |
| `revision.muestra_elegida` | revision_automatica | `area, de, elegidas` |
| `revision.error_confirmado` | revision_automatica | `area, objeto, objeto_id, revision_codigo, condicion, version_reglas, oculto` (`true`: el video o la foto dejó de verse) |
| `rifa.abierta` | rifas | `usuario_id, rifa_id` (una persona con sesión abrió una rifa en venta; solo para «Lo que te gusta») |
| `reserva.creada` | boletos | `usuario_id, rifa_id` (apartó números con sesión; ni cuáles ni cuántos) |
| `pregunta.creada` | social_contenido | `pregunta_codigo, rifa_codigo, rifa_id, rifador_id, autor_id` (C20) |
| `pregunta.respondida` | social_contenido | `pregunta_codigo, rifa_codigo, autor_id, automatica, editada` (R26 o el asistente) |
| `pregunta.ocultada` | social_contenido | `pregunta_codigo, rifa_codigo, origen` (`rifador` o `moderacion`) |
| `automatica.pasada` | asistente | `registro_id, rifa_codigo, rifador_id, conversacion_id, motivo` (clave, sin texto; `cuando_autorizacion`, `queja`…). Una respuesta automática no contestó y le pasó la pregunta al rifador: `avisos` se lo cuenta |
| `foto.recibida` | social_mensajes | `foto_id, conversacion_id` (de un grupo, una novedad o un grupo público: espera revisión) |
| `foto.decidida` | social_mensajes | `foto_id, estado` (`publicada` o `rechazada`), `actor_id` (`null` si pasó sola) |
| `usuario.cuenta_actualizada` | acceso | `usuario_id, campos[]` (nombres de los campos, sin valores; `social_contenido` copia el alias) |
| `seguimiento.creado` | social_contenido | `seguidor_id, seguido_id` |
| `amistad.creada` | social_contenido | `usuario_id` (a quien se le avisa: ya seguía al otro), `amigo_id` (quien acaba de seguirlo). Sale además de `seguimiento.creado`: avisar uno de los dos |
| `usuario.bloqueado` · `usuario.desbloqueado` | social_contenido | `bloqueador_id, bloqueado_id` (bloqueo **entre personas**, C23; no es `cuenta.bloqueada` de A9) |
| `mensaje.recibido` | social_mensajes | `mensaje_id, secuencia, conversacion_id, conversacion_codigo, tipo_conversacion, tipo_mensaje, autor_id, destinatarios[], rifa_codigo, rifador_id, es_automatico, hubo_filtro` |
| `mensaje.solicitud_recibida` | social_mensajes | `conversacion_id, conversacion_codigo, de_id, para_id, mensaje_id`. Va en vez de `mensaje.recibido` |
| `mensaje.solicitud_aceptada` | social_mensajes | `conversacion_id, conversacion_codigo, de_id` (a quien se le avisa), `para_id` (quien aceptó). El rechazo no se publica: no se le avisa a nadie |
| `grupo.invitacion` | social_mensajes | `grupo_id, grupo_codigo, usuario_id, invitado_por` |
| `grupo.solicitud_recibida` | social_mensajes | `grupo_id, grupo_codigo, usuario_id` (quien pide), `administradores[]` (a quienes se les avisa) |
| `grupo.solicitud_aceptada` | social_mensajes | `grupo_id, grupo_codigo, usuario_id`. No aceptar no se publica |
| `mensaje.filtrado` | social_mensajes | `mensaje_id, conversacion_id, tipo_conversacion, autor_id, receptor_id, tipos[], rifa_codigo, rifa_id, rifador_id` (sin texto; `tipos` ⊂ `telefono, correo, enlace_pago, dato_pago, contacto`) |
| `canal.novedad_publicada` | social_mensajes | `mensaje_id, conversacion_id, rifa_codigo, rifador_id` (R24) |
| `reporte.creado` | social_mensajes | `reporte_codigo, caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, riesgo` (C29) |
| `reporte.resuelto` | social_mensajes | `caso_codigo, objeto_tipo, objeto_id, decision, sancion?` (A14) |
| `reporte.pasado_a_reclamos` | social_mensajes | `caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, actor_id` (A14 → A9; nadie lo escucha todavía) |
| `sancion.aplicada` · `sancion.levantada` | social_mensajes | `codigo, usuario, tipo, dias?, motivo, hasta` · `codigo, usuario, tipo, motivo` (A14/A15) |
| `grupo.cerrado` · `grupo.en_revision` | social_mensajes | `conversacion_id, motivo` |

Suscriptores integrados: `dinero_entrega` escucha `sorteo.confirmado`, `sorteo.corregido`, `rifa.estado_cambiado` y
`pago.estado_cambiado`. `piloto` ya no escucha: los avisos de compra, resultado y premio son de `avisos`, que escucha
los de pago, rifa, sorteo, entrega, regalos, mensajes, solicitudes, grupos, canal, preguntas, videos, sesión, cuenta y sello,
y `configuracion.cambio_aplicado` para «Avísame cuando abran» (la
lista exacta está en `app/modulos/avisos/negocio.py`, `SUSCRIPCIONES`). Nadie más manda avisos por su cuenta: o publica un
evento, o usa el proveedor `avisos`. `soporte_control` escucha `pago.estado_cambiado` (regla de pagos rechazados), `mensaje.contacto_bloqueado`
(de social_mensajes, aún no publicado) y `acceso.bloqueado` (A-07 de Coljuegos: el núcleo todavía no lo publica).
`social_contenido` escucha `rifa.estado_cambiado` (al salir de «en venta» retira los videos publicados y en revisión
de esa rifa; el trabajo `social_contenido.retirar_videos_sin_venta` repasa por si el evento falló). `social_mensajes`
escucha `rifa.estado_cambiado` (crea el canal al pasar a venta, publica «Ventas cerradas», lo cierra al liquidar o
cancelar), `sorteo.confirmado` (publica el resultado en el canal), `seguimiento.creado` (seguir a quien me mandó una
solicitud de mensaje es aceptarla) y `usuario.bloqueado` (la solicitud entre los dos queda rechazada). `soporte_control` escucha además
`mensaje.filtrado` (adaptador de la integradora: teléfono o dato/enlace de pago → alerta «contacto_fuera» de A9;
`mensaje.contacto_bloqueado` nadie lo publica). `asistente` escucha `mensaje.recibido` (R28: si escribe un comprador en
el chat de una rifa con respuestas automáticas, contesta, pasa o espera; si escribe el rifador, cancela lo pendiente;
ignora `es_automatico`) y `rifa.estado_cambiado` (al salir de «en venta» cancela las respuestas pendientes). Solo
publica `automatica.pasada`. `transparencia` escucha `pago.estado_cambiado` (compra aprobada → la huella de cada boleto,
en la misma transacción; nunca el PDF) y `rifa.estado_cambiado` (cierre de ventas → lista de vendidos cerrada y su lote;
cancelación → el sorteo pendiente se cancela). Su resultado sale como `sorteo.confirmado` y la nueva fecha como
`sorteo.reprogramado` (`rifa_codigo, rifa_id, nueva_fecha`). `revision_automatica` escucha `video.enviado`, `video.reconocido`,
`video.publicado`, `video.rechazado`, `foto.recibida`, `foto.decidida`, `rifa.estado_cambiado` e `identidad.decidida` (encola, y compara con lo que decidió el
equipo). `social_contenido` escucha además `rifa.abierta`, `reserva.creada`, `pregunta.creada`, `pago.estado_cambiado` (solo si participó; el monto no se lee)
y `usuario.cuenta_eliminada` (borra lo aprendido).

Un módulo puede publicar los suyos (`entrega.cerrada`, `mensaje.recibido`, `reclamo.abierto`…): los declara en
su `INTEGRAR.md` con sus datos y la integradora los agrega a esta tabla.

### Proveedores (`app/core/proveedores.py`)

`proveedores.obtener(nombre)` devuelve la implementación del dueño si está activo, o el sustituto.
El dueño la registra en `al_iniciar` con `proveedores.registrar(nombre, impl)`.

| Interfaz | Dueño | Métodos | Sustituto |
| --- | --- | --- | --- |
| `relaciones` | social_contenido | `esta_bloqueado(db, a, b)`, `puede_escribir(db, de, a)`, `sigue_a(db, x, y)`, `sigue_desde(db, x, y) -> fecha \| None`, `usuario_suspendido(db, u)`, `bloquear(db, de, a) -> bool` (sin commit; «Bloquear también» de C29), `como_escribir(db, de, a) -> directo \| solicitud \| no`, `fichas(db, ids) -> {id: {alias, foto_url, muestra_rifas}}` (la foto, solo si la muestra), `seguidos` y `seguidores(db, u, q, limite) -> [ids]` (compradores, sin bloqueados) | nadie bloqueado, todos pueden escribir, nadie sigue a nadie, nadie suspendido; `bloquear` no hace nada, lo anota en el registro y devuelve `False` |
| `preguntas` | social_contenido | `contar(db, rifa_id) -> int` (ficha C2), `pendientes_rifador(db, rifador_id) -> int \| None` (R6/R22), `responder_automatico(db, pregunta_codigo, texto)` (asistente, R28; sin commit) | `0`; `None`; responder → `503 MODULO_NO_DISPONIBLE` |
| `avisos` | avisos | `avisar(db, usuario_id, tipo, titulo, detalle, *, clave, enlace, asunto, cuerpo, destacado, correo_a…)`: deja el aviso en la app y encola correo y celular según el tipo (`tipos.py`) y las preferencias; sin commit, nunca falla y la misma `clave` no avisa dos veces. Un dato delicado va solo en `cuerpo` o `destacado` (correo), jamás en `titulo` ni `detalle`. `leer_grupo(db, usuario_id, grupo)` marca leídos los de un chat | Manda solo el correo, con el notificador |
| `sanciones` | social_mensajes | `vigente(db, usuario) -> {tipo, hasta, motivo, codigo, preventiva} \| None` (la expulsión por aprobar sale como `suspension` con `preventiva: true`). El núcleo la consulta en `acceso.servicio`: expulsión → no pide código, no abre sesión y la sesión abierta no sirve (`403 CUENTA_EXPULSADA`), salvo `usuario_para_apelar` (`/cuenta/sanciones…`); suspensión → entra, pero no compra (reservar, asociar, pagar), no crea, envía ni publica rifas, no sube videos ni pregunta o responde (`403 CUENTA_SUSPENDIDA`) | `None` |
| `grupos` | social_mensajes | `de_perfil(db, usuario, visor)`, `en_comun(db, a, b) -> int`, `publicos(db, visor, q, categorias, limite)`: los grupos como los ve `visor` (perfil y comunidad) | `[]`; `0` |
| `mensajeria` | social_mensajes | `contexto(db, conversacion_id, limite)`, `enviar_automatico(db, conversacion_id, texto, en_nombre_de, etiqueta)` | `[]`; enviar → `503 MODULO_NO_DISPONIBLE` |
| `riesgo_rifas` | asistente | `sugerencia(db, rifa_codigo) -> {accion, motivo, confianza, senales, modelo, cuando} \| None` | `None` (A4 muestra `sugerencia: null`) |
| `entregas` | dinero_entrega | `pausar(db, rifa_codigo, motivo, actor_id)`, `reanudar(…)`, `estado(db, rifa_codigo)`, `entregadas(db, rifa_ids) -> {rifa_id: [{orden, premio, entregada_en, ciudad}]}` (perfil del rifador; de la dirección solo sale el municipio), `identidad_ganador(…)` y `actas(…)` (sorteo del rifador y paquete de la autoridad), `a_tiempo(db, rifador_id) -> {a_tiempo, total}` (perfil) | no hace nada (`False`/`None`; `0 de 0`) |
| `bloqueos_cuenta` | soporte_control | `cuenta_bloqueada(db, usuario_id) -> bool` (bloqueo vigente de A9). El núcleo lo consulta al pedir código, al abrir sesión, en cada sesión abierta y al pagar una reserva: `403 CUENTA_BLOQUEADA_POR_REVISION` | nadie bloqueado |
| `fiscalizacion` | soporte_control | `documento_de_rifa(db, lector, referencia) -> {consulta, rifa_codigo} \| None`: si ese archivo es la factura o la póliza del premio de una rifa que la autoridad puede ver. Lo usa `archivos` | `None` (la autoridad no abre archivos) |
| `revision_automatica` | revision_automatica | `identidad(db, verificacion, perfil, respuesta) -> bool` (¿pasa sola?), `de(db, area, objeto_id) -> dict \| None` (color y razones para la cola), `exigir_para_aprobar(db, area, objeto_id, actor, explicacion)` (`REVISION_FRENADA`, `MISMA_PERSONA`). Nunca rechaza | `False`; `None`; nada: todo lo ve una persona |
| `juego_responsable` | juego_responsable | `exigir_puede_comprar(db, usuario, monto)`, `exigir_limite(db, usuario, precio, cantidad, moneda, minimo, reserva_id)`, `cobro_tarde(db, usuario)`, `bloqueo(db, usuario)`, `silencia(db, usuario, tipo, de_grupo)` | nadie está frenado |
| `respaldos` | respaldo | `bloque(db, rifa)` (lo que se muestra), `exigir_para_publicar(db, rifa)`, `activar(db, rifa, actor)`, `tope_ampliado(db, rifa)`, `usado(db, rifa_id)`, `compra_en_curso(db, entrega_id)` | nada que mostrar ni exigir |
| `asuntos_abiertos` | soporte_control | `de_rifa(db, rifa_id, rifador_id)`: reclamos y alertas abiertos de una rifa o de su rifador: con uno solo, el pago no sale solo. `reclamos_resueltos(db, rifador_id) -> {resueltos, total}` (perfil público) | sin módulo de control, el pago lo ve una persona; `None` |
| `regalos` | regalos | `resumen(db, rifador_id)` (perfil público), `archivo_en_uso(db, referencia)`, `ve_foto(db, usuario, referencia)` (la foto de un regalo, para quien tiene boleto) | `None`; `False`; `False` |
| `transferencias` | breb | Pagar con la llave Bre-B: `se_ofrece(db, monto)`, `abrir(db, reserva, usuario, tope, detalle)`, `en_curso(db, pago)`, `dejar(db, pago)`, `bloque(db, pago)` (lo que ve quien paga), `devuelta(db, transferencia_id, bien)` | el medio no existe |

**Frenos:** `proveedores.registrar_freno(nombre, fn)`; `fn(db, rifador_id)` devuelve por qué ese rifador no puede crear ni publicar.
Hoy los ponen `respaldo` (caso abierto o deuda con el fondo) y `regalos` (entrega atrasada).

**Integrados:** `dinero_entrega`, `piloto`, `soporte_control`, `social_contenido`, `social_mensajes` y `asistente`
(01/12/2026): los seis. Los proveedores `entregas`, `bloqueos_cuenta`, `relaciones`, `preguntas`, `sanciones`,
`mensajeria` y `riesgo_rifas` (A4 muestra la sugerencia en `GET /admin/rifas/{codigo}`), sus eventos y
los objetivos de reporte `video`, `pregunta`, `perfil`, `mensaje`, `conversacion`, `grupo` y `canal` ya son reales
para los demás. Ojo: `relaciones` es el bloqueo **entre personas** (C23); `bloqueos_cuenta` es
el bloqueo de la **cuenta** por soporte (A9).

`transparencia` está integrado (24/12/2026): ver `ENTREGA.md` del módulo.

**Reportes de Fiscalización:** un módulo aporta los suyos a `POST /fiscalizacion/exportaciones` con
`auditoria.reportes.registrar(ReporteFiscal(clave, titulo, campos, filas))` en `al_iniciar`. `filas(db, rifas, desde,
hasta)` recibe solo las rifas que la autoridad puede ver; el formato, la huella y el registro los pone soporte_control. Hoy:
`sorteos-y-pruebas`, `boletos-sellados` y `transmisiones`, de transparencia.

**Formatos extra de la bitácora:** un módulo integrado puede aportar un formato a `POST /admin/bitacora/exportaciones`
con `auditoria.consultas.registrar_formato(formato, FormatoExtra(generar, tipo_contenido, nombre_archivo))` en
`al_iniciar` (hoy «pdf», de soporte_control). El CSV es del núcleo.

**Objetivos de reporte** (para A12/A14): cada dueño de un contenido lo registra con
`proveedores.registrar_objetivo_reporte("video", impl)` (`describir(db, id)`, `ocultar(db, id, motivo, actor_id)`).
Quien recibe reportes usa `proveedores.objetivo_reporte(tipo)` y `tipos_reportables()`.

**Análisis de videos y papeles** (`app/core/analisis.py`): `analisis().video(...)` y `.documento(...)`. En desarrollo y
pruebas responde `AnalisisSimulado` (`SIMULADO.fijar(codigo, …)`, `SIMULADO.caido`), sin internet. En producción, mientras
no haya proveedor, lanza `AnalisisNoDisponible` y todo lo ve una persona.

¿Necesitas una interfaz que no está? Pídela en `INTEGRAR.md` con su sustituto; mientras tanto, defínela dentro de tu
módulo y no dependas de otro.

## 8. Servicios comunes y cómo llamarlos

| Para | Llama | Nota |
| --- | --- | --- |
| Bitácora | `auditoria.servicio.registrar(db, accion, entidad, entidad_id, actor, datos)` | append-only, encadenada; nunca datos sensibles |
| Permisos en rutas | `Depends(acceso.dependencias.requiere_permiso("x.y"))`; lectura: `lectura=True` | el fiscalizador recibe `403 SOLO_LECTURA` al escribir |
| Permisos en servicios | `acceso.permisos.exigir(db, usuario, "x.y")` / `puede(...)` | |
| Usuario actual | `Depends(acceso.dependencias.usuario_actual)` / `usuario_opcional` | |
| Doble aprobación | `aprobaciones.servicio.registrar_accion(accion, objeto_tipo, permiso_pedir, permiso_aprobar, al_aprobar, …, lista_motivos=…)` en `al_iniciar` | quien pide no aprueba; la acción corre al aprobar, en la misma transacción |
| Motivos | `catalogo.motivos.validar(db, lista, codigo, detalle)` | listas propias en `Modulo.motivos` |
| Parámetros | `catalogo.servicio.parametro(db, "clave")` (los tuyos); `parametros(db)` (los del núcleo) | nunca constantes en código |
| Archivos | `archivos.tipos.registrar_proposito("mi_proposito", archivos.tipos.VIDEO)` en `al_iniciar` (un propósito ya registrado, del núcleo o de otro módulo, no se redefine con otro límite: `ValueError`; úsalo tal cual o registra uno con otro nombre); `archivos.servicio.validar_referencia(db, ref, dueño_id, {"video_contenido"})`; para servir al público algo que tú ya decidiste mostrar, `archivos.servicio.abrir_publico(db, ref, propositos)` (nunca abre lo sensible) | el cliente sube a `POST /archivos` y te manda la referencia `ARC-…` |
| Reloj | `app.core.reloj.ahora()` (con zona y desplazamiento de ensayo), `hoy_bogota()` | nunca `datetime.now()` |
| Días hábiles | `catalogo.servicio.sumar_dias_habiles(db, desde, dias)`, `es_habil(db, dia)` | festivos de Colombia |
| Notificaciones | `acceso.notificador.notificador().enviar(db, canal, destino, asunto, cuerpo)` | en ensayo va al buzón simulado (`GET /ensayo/buzon`) |
| Libro contable | `pagos.servicio.asentar(db, descripcion, [(cuenta, debito, credito)], rifa_id=…)` | doble partida; descuadre → 500 |
| Pagos propios | `pagos.servicio.registrar_manejador(tipo, al_aprobar, al_rechazar)` | idempotencia y firma ya resueltas por el núcleo |
| Pagos y boletos (desde dinero) | `pagos.servicio.marcar_devuelto(db, pago, actor)`, `boletos.servicio.anular_boleto(db, boleto_id, motivo, actor)` | sin commit; el asiento lo hace quien mueve el dinero |
| Estados | `app.core.estados.MaquinaEstados` + `CHECK` en la tabla | transición inválida → `409 TRANSICION_NO_PERMITIDA` |
| Errores | `ErrorClover(codigo, mensaje, estado, detalles)`, `NoEncontrado`, `Conflicto` | mensaje en español, código estable; se traduce solo (§8 bis) |
| Idioma de la petición | `Depends(acceso.dependencias.idioma_pedido)` → `es`, `en`, `pt`; `core.idiomas.nombre(texto, idioma)` para nombres de catálogo | el guardado, luego `Accept-Language`, luego español |
| Países | `internacional.servicio.activo(db, codigo)`, `paises(db)` | solo Colombia activa; el lugar de venta va aparte, en `rifas/lugares.py` |
| Textos legales | `internacional.textos.aceptar(db, usuario, claves, idioma)`, `aceptaciones(db, usuario_id)`, `vigente(db, clave, idioma)` | guarda versión, idioma y huella; sin commit |
| Código para confirmar algo delicado | `acceso.confirmaciones` | atado a la persona y a los datos exactos, un solo uso |
| «Avísame cuando abran» | `internacional.servicio.pedir_aviso`, `quitar_aviso`, `avisos_de`, `interesados(db)` | una vez por persona y país; pedir y quitar hacen su commit |
| Avisos para mucha gente | `avisos.difusiones.registrar(tipo, a_quien, avisar_a)` y `abrir(db, clave, tipo, datos)` | una vez por clave; se reparten por tandas |
| Datos que no pasan la validación | nada: `app/core/validacion.py` traduce cada tipo de error | en un validador propio, `ValueError("Frase completa con punto.")` sale tal cual |
| Paginación | `app.core.paginacion.Pagina[T]` + `Depends(paginacion)` | igual en toda la API |
| Dinero | `app.core.dinero.porcentaje(monto, pb)`, `formato_pesos` | pesos enteros, porcentajes en puntos básicos |

## 8 bis. Idiomas

El código se escribe en español. Las traducciones viven en `app/core/traducciones/`: `errores.py` (mensajes) y `nombres.py`
(categorías, días, festivos, países). Lo que no esté ahí sale en español, sin romper.

- **Mensaje nuevo que ve el público:** agrega a `ERRORES` el texto tal como está en el código, con `{}` donde va un dato, y sus
  versiones en inglés y portugués con `{0}`, `{1}`… Si cambias un mensaje ya traducido, `tests/test_idiomas_y_paises.py` te lo dice.
- **Categoría nueva:** agrégala a `NOMBRES`. El código (`motos`) no se traduce.
- **Texto legal:** se edita en `app/documentos/legales.py` y `legales_traducidos.py`, y **siempre sube `VERSION`**: hay personas que
  aceptaron la anterior. Una traducción nace «por revisar por abogado»; en Colombia vale el español.
- Los textos entran con la migración `0033` y con la semilla del catálogo: sin ellos nadie puede registrarse.
- El reglamento de la rifa, los avisos, los correos y los PDF van en español.

## 9. Dueños de archivos

**Solo de la integradora** (pídelo en `INTEGRAR.md`): `backend/app/core/`, `backend/app/main.py`,
`backend/app/modelos.py`, `backend/app/trabajos.py`, `backend/app/modulos_integrados.py`, los once paquetes del
núcleo en `backend/app/modulos/` (`acceso`, `internacional`, `aprobaciones`, `archivos`, `auditoria`, `boletos`, `catalogo`,
`operador`, `pagos`, `rifadores`, `rifas`, `sorteos`), `backend/alembic/` (cadena del núcleo y merges),
`backend/scripts/` (semilla principal, migrar, modulo, recorrido, exportar contrato), `backend/tests/` fuera de
`tests/<m>/` (arnés y fábricas), `backend/pyproject.toml`, `docs/api/` (contrato, `CAMBIOS.md`, `ERRORES.md`),
`docs/arquitectura.md`, `docs/ENTREGA-backend.md`, este documento, `docker-compose.yml`, la API del 8000 y las
bases `clover`, `clover_test`, `clover_recorrido`.

**De cada módulo:** `backend/app/modulos/<m>/` completo (incluida su rama de migraciones), `backend/tests/<m>/`,
sus dos bases y su puerto. Notas largas: en tu carpeta (`PLAN.md`, `ENTREGA.md`), no en `docs/`.

**Dependencias nuevas de Python:** no se instalan a mano; se piden en `INTEGRAR.md`.

## 10. Cómo se integra

1. El módulo marca «Listo para integrar» en su `INTEGRAR.md`, con `pruebas --todo` en verde.
2. La integradora lee el `INTEGRAR.md`, revisa el código y atiende los pedidos al núcleo.
3. Agrega el módulo a `INTEGRADOS`, sube la rama en `clover_test` y en `clover` (aditivo), une cabezas, corre
   toda la suite y el recorrido, regenera `docs/api/` y `CAMBIOS.md`, y reinicia el 8000.
4. Un módulo a la vez. Si algo falla, el módulo vuelve a `CLOVER_MODULOS` y la integradora lo dice en su informe.

## 11. Reglas de siempre

Dinero en pesos enteros; fechas con zona, negocio en `America/Bogota`; estados como máquinas explícitas con `CHECK`;
parámetros con su fuente; dominio en español sin tildes y lo técnico en inglés; se dice «boleto»; contrato solo
aditivo; nada externo (sin proveedores, llaves, nubes ni despliegues; el asistente sin modelo externo: simulado y
determinista en ensayo); datos sensibles marcados y mínimos; sin `pip install` global; sin commits ni push.
