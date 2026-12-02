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
dentro de un SAVEPOINT: si falla, se deshace solo lo suyo, queda en los registros y la operación sigue. No hace
commit. `datos` es JSON simple (ids y códigos en texto), sin datos sensibles.

| Evento | Quién lo publica | Datos |
| --- | --- | --- |
| `rifa.estado_cambiado` | núcleo (`rifas.ciclo.cambiar_estado`) | `rifa_codigo, rifa_id, rifador_id, desde, hacia, motivo, actor_id` |
| `pago.estado_cambiado` | núcleo (`pagos`) | `referencia, tipo, desde, hacia, monto, rifa_id, pagador_id, motivo` |
| `sorteo.confirmado` | núcleo (A6, confirmar resultado) | `sorteo_id, rifa_codigo, rifa_id, intento, resultado, numero_ganador` |
| `sorteo.corregido` | núcleo (A6, corrección aprobada) | `sorteo_id, rifa_codigo, rifa_id, aprobacion, resultado` |
| `entrega.creada` | dinero_entrega | `rifa_codigo, entrega, ganador_id` |
| `entrega.ganador_verificado` · `entrega.agendada` · `entrega.acta_registrada` · `entrega.cerrada` | dinero_entrega | `rifa_codigo, entrega` |
| `entrega.vencida` | dinero_entrega | `rifa_codigo, entrega, plazo` (`reclamo` o `entrega`) |
| `entrega.incumplimiento` | dinero_entrega | `rifa_codigo, entrega, motivo_codigo, rifador_id` (para el caso de A9) |
| `dinero.desembolso_transferido` | dinero_entrega | `rifa_codigo, desembolso, valor` |
| `dinero.devolucion_pagada` | dinero_entrega | `devolucion, valor` |
| `dinero.contracargo_recibido` | dinero_entrega | `contracargo, rifa_codigo, valor` |
| `dinero.caso_pedido` | dinero_entrega | `rifa_codigo, partida, tipo, motivo_codigo, detalle` (A7 «Abrir caso» → A9) |
| `reclamo.abierto` | soporte_control | `codigo, numero, perfil, tipo, usuario_id, rifa_codigo, referencia` (C16, R18 o caso abierto desde A9) |
| `cuenta.bloqueada` | soporte_control | `usuario_id, usuario_codigo, motivo_codigo` (una persona bloquea en A9) |
| `cuenta.desbloqueada` | soporte_control | `usuario_id, usuario_codigo` |
| `alerta.decidida` | soporte_control | `codigo, clase, regla, decision, evidencia_ref, mensaje_ref, proponer_advertencia, actor_id` |
| `video.enviado` | social_contenido | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado, riesgo` (R20) |
| `video.publicado` | social_contenido | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado` (A13 aprueba) |
| `video.rechazado` | social_contenido | ídem + `motivos` |
| `video.retirado` | social_contenido | ídem + `origen` (`rifador`, `sistema`, `moderacion`, `deshacer`) |
| `pregunta.creada` | social_contenido | `pregunta_codigo, rifa_codigo, rifa_id, rifador_id, autor_id` (C20) |
| `pregunta.respondida` | social_contenido | `pregunta_codigo, rifa_codigo, autor_id, automatica, editada` (R26 o el asistente) |
| `pregunta.ocultada` | social_contenido | `pregunta_codigo, rifa_codigo, origen` (`rifador` o `moderacion`) |
| `seguimiento.creado` | social_contenido | `seguidor_id, seguido_id` |
| `usuario.bloqueado` · `usuario.desbloqueado` | social_contenido | `bloqueador_id, bloqueado_id` (bloqueo **entre personas**, C23; no es `cuenta.bloqueada` de A9) |
| `mensaje.recibido` | social_mensajes | `mensaje_id, secuencia, conversacion_id, conversacion_codigo, tipo_conversacion, tipo_mensaje, autor_id, destinatarios[], rifa_codigo, rifador_id, es_automatico, hubo_filtro` |
| `mensaje.filtrado` | social_mensajes | `mensaje_id, conversacion_id, tipo_conversacion, autor_id, receptor_id, tipos[], rifa_codigo, rifa_id, rifador_id` (sin texto; `tipos` ⊂ `telefono, correo, enlace_pago, dato_pago, contacto`) |
| `canal.novedad_publicada` | social_mensajes | `mensaje_id, conversacion_id, rifa_codigo, rifador_id` (R24) |
| `reporte.creado` | social_mensajes | `reporte_codigo, caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, riesgo` (C29) |
| `reporte.resuelto` | social_mensajes | `caso_codigo, objeto_tipo, objeto_id, decision, sancion?` (A14) |
| `reporte.pasado_a_reclamos` | social_mensajes | `caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, actor_id` (A14 → A9; nadie lo escucha todavía) |
| `sancion.aplicada` · `sancion.levantada` | social_mensajes | `codigo, usuario, tipo, dias?, motivo, hasta` · `codigo, usuario, tipo, motivo` (A14/A15) |
| `grupo.cerrado` · `grupo.en_revision` | social_mensajes | `conversacion_id, motivo` |

Suscriptores integrados: `dinero_entrega` escucha `sorteo.confirmado`, `sorteo.corregido`, `rifa.estado_cambiado` y
`pago.estado_cambiado`; `piloto` escucha `pago.estado_cambiado` (compra aprobada → correo «boleto emitido») y
`sorteo.confirmado` (resultado a cada titular y aviso al ganador). Los del piloto solo encolan: nunca fallan la
operación. `soporte_control` escucha `pago.estado_cambiado` (regla de pagos rechazados), `mensaje.contacto_bloqueado`
(de social_mensajes, aún no publicado) y `acceso.bloqueado` (A-07 de Coljuegos: el núcleo todavía no lo publica).
`social_contenido` escucha `rifa.estado_cambiado` (al salir de «en venta» retira los videos publicados y en revisión
de esa rifa; el trabajo `social_contenido.retirar_videos_sin_venta` repasa por si el evento falló). `social_mensajes`
escucha `rifa.estado_cambiado` (crea el canal al pasar a venta, publica «Ventas cerradas», lo cierra al liquidar o
cancelar) y `sorteo.confirmado` (publica el resultado en el canal). `soporte_control` escucha además
`mensaje.filtrado` (adaptador de la integradora: teléfono o dato/enlace de pago → alerta «contacto_fuera» de A9;
`mensaje.contacto_bloqueado` nadie lo publica). `asistente` escucha `mensaje.recibido` (R28: si escribe un comprador en
el chat de una rifa con respuestas automáticas, contesta, pasa o espera; si escribe el rifador, cancela lo pendiente;
ignora `es_automatico`) y `rifa.estado_cambiado` (al salir de «en venta» cancela las respuestas pendientes). El
asistente no publica eventos.

Un módulo puede publicar los suyos (`entrega.cerrada`, `mensaje.recibido`, `reclamo.abierto`…): los declara en
su `INTEGRAR.md` con sus datos y la integradora los agrega a esta tabla.

### Proveedores (`app/core/proveedores.py`)

`proveedores.obtener(nombre)` devuelve la implementación del dueño si está activo, o el sustituto.
El dueño la registra en `al_iniciar` con `proveedores.registrar(nombre, impl)`.

| Interfaz | Dueño | Métodos | Sustituto |
| --- | --- | --- | --- |
| `relaciones` | social_contenido | `esta_bloqueado(db, a, b)`, `puede_escribir(db, de, a)`, `sigue_a(db, x, y)`, `usuario_suspendido(db, u)`, `bloquear(db, de, a) -> bool` (sin commit; «Bloquear también» de C29) | nadie bloqueado, todos pueden escribir, nadie sigue a nadie, nadie suspendido; `bloquear` no hace nada, lo anota en el registro y devuelve `False` |
| `preguntas` | social_contenido | `contar(db, rifa_id) -> int` (ficha C2), `pendientes_rifador(db, rifador_id) -> int \| None` (R6/R22), `responder_automatico(db, pregunta_codigo, texto)` (asistente, R28; sin commit) | `0`; `None`; responder → `503 MODULO_NO_DISPONIBLE` |
| `sanciones` | social_mensajes | `vigente(db, usuario) -> {tipo, hasta, motivo, codigo, preventiva} \| None` (la expulsión por aprobar sale como `suspension` con `preventiva: true`). El núcleo la consulta en `acceso.servicio`: expulsión → no pide código, no abre sesión y la sesión abierta no sirve (`403 CUENTA_EXPULSADA`), salvo `usuario_para_apelar` (`/cuenta/sanciones…`); suspensión → entra, pero no compra (reservar, asociar, pagar), no crea, envía ni publica rifas, no sube videos ni pregunta o responde (`403 CUENTA_SUSPENDIDA`) | `None` |
| `mensajeria` | social_mensajes | `contexto(db, conversacion_id, limite)`, `enviar_automatico(db, conversacion_id, texto, en_nombre_de, etiqueta)` | `[]`; enviar → `503 MODULO_NO_DISPONIBLE` |
| `riesgo_rifas` | asistente | `sugerencia(db, rifa_codigo) -> {accion, motivo, confianza, senales, modelo, cuando} \| None` | `None` (A4 muestra `sugerencia: null`) |
| `entregas` | dinero_entrega | `pausar(db, rifa_codigo, motivo, actor_id)`, `reanudar(…)`, `estado(db, rifa_codigo)` | no hace nada (`False`/`None`) |
| `bloqueos_cuenta` | soporte_control | `cuenta_bloqueada(db, usuario_id) -> bool` (bloqueo vigente de A9). El núcleo lo consulta al pedir código, al abrir sesión, en cada sesión abierta y al pagar una reserva: `403 CUENTA_BLOQUEADA_POR_REVISION` | nadie bloqueado |

**Integrados:** `dinero_entrega`, `piloto`, `soporte_control`, `social_contenido`, `social_mensajes` y `asistente`
(01/12/2026): los seis. Los proveedores `entregas`, `bloqueos_cuenta`, `relaciones`, `preguntas`, `sanciones`,
`mensajeria` y `riesgo_rifas` (A4 muestra la sugerencia en `GET /admin/rifas/{codigo}`), sus eventos y
los objetivos de reporte `video`, `pregunta`, `perfil`, `mensaje`, `conversacion`, `grupo` y `canal` ya son reales
para los demás. Ojo: `relaciones` es el bloqueo **entre personas** (C23); `bloqueos_cuenta` es
el bloqueo de la **cuenta** por soporte (A9).

**Formatos extra de la bitácora:** un módulo integrado puede aportar un formato a `POST /admin/bitacora/exportaciones`
con `auditoria.consultas.registrar_formato(formato, FormatoExtra(generar, tipo_contenido, nombre_archivo))` en
`al_iniciar` (hoy «pdf», de soporte_control). El CSV es del núcleo.

**Objetivos de reporte** (para A12/A14): cada dueño de un contenido lo registra con
`proveedores.registrar_objetivo_reporte("video", impl)` (`describir(db, id)`, `ocultar(db, id, motivo, actor_id)`).
Quien recibe reportes usa `proveedores.objetivo_reporte(tipo)` y `tipos_reportables()`.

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
| Errores | `ErrorClover(codigo, mensaje, estado, detalles)`, `NoEncontrado`, `Conflicto` | mensaje en español, código estable |
| Paginación | `app.core.paginacion.Pagina[T]` + `Depends(paginacion)` | igual en toda la API |
| Dinero | `app.core.dinero.porcentaje(monto, pb)`, `formato_pesos` | pesos enteros, porcentajes en puntos básicos |

## 9. Dueños de archivos

**Solo de la integradora** (pídelo en `INTEGRAR.md`): `backend/app/core/`, `backend/app/main.py`,
`backend/app/modelos.py`, `backend/app/trabajos.py`, `backend/app/modulos_integrados.py`, los once paquetes del
núcleo en `backend/app/modulos/` (`acceso`, `aprobaciones`, `archivos`, `auditoria`, `boletos`, `catalogo`,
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
