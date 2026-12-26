# Pedidos de `soporte_control` a la integradora

Módulo: **Soporte y control** · Alcance: A9, C16 (reclamos), R18 (soporte), A11 (escritura) y A12.
Puerto de prueba: **8012** · Bases: `clover_soporte_control` (API) y `clover_test_soporte_control` (pruebas) · Prefijo de tablas: `sop_`

Provee: el contrato `bloqueos_cuenta` (pedido abajo), el PDF de la bitácora (`contrato.exportar_bitacora_pdf`) y
eventos propios. Consume: `aprobaciones.registrar_accion` (seis acciones de A11), `entregas.pausar` (sustituto:
no pausa, y la respuesta lo dice), eventos `pago.estado_cambiado` y `mensaje.contacto_bloqueado`.

Detalle del módulo: `PLAN.md` (diseño) y `ENTREGA.md` (qué quedó, supuestos y lo que falta).

## Estado

- [x] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo soporte_control pruebas --todo`).
  Conteo real en `ENTREGA.md` §4. Ojo con los pedidos 1 a 3 de «Pedidos al núcleo»: sin ellos el módulo
  funciona, pero un bloqueo de cuenta todavía no impide comprar ni chatear.

## Rutas nuevas (contrato, solo aditivo)

Ninguna ruta existente cambia. 37 rutas nuevas (también en `registro.py → plan_contrato`):

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |
| C16 | GET | `/cuenta/reclamos/tipos` | Tipos de reclamo, plazo en días hábiles y límites del formulario |
| C16 | POST | `/cuenta/reclamos` | Abrir un reclamo (tipo, qué pasó 20–1.000, rifa, referencia, hasta 3 adjuntos `ARC-…`) |
| C16 | GET | `/cuenta/reclamos` | Mis reclamos (paginado) |
| C16 | GET | `/cuenta/reclamos/{numero}` | Detalle con el hilo (sin notas internas) |
| C16 | POST | `/cuenta/reclamos/{numero}/mensajes` | Agregar información |
| C16 | POST | `/cuenta/reclamos/{numero}/cierre` | Cerrar mi reclamo |
| R18 | GET/POST | `/rifador/soporte/tipos`, `/rifador/soporte`, `/rifador/soporte/{numero}`, `…/mensajes`, `…/cierre` | Lo mismo para el rifador (exige el rol; casos «SP-0003») |
| A9 | GET | `/admin/casos/resumen` | Conteos de la pantalla y el aviso «nada se bloquea…» |
| A9 | GET | `/admin/casos?pestana=soporte\|alertas\|chats&segmento=&mios=&rifa=&responsable=&q=` | Cola por pestaña |
| A9 | GET | `/admin/casos/{codigo}` | Detalle de un caso («lo que encontramos», hilo, historial) o de una alerta (explicación, evidencia, cuentas) |
| A9 | POST | `/admin/casos` | Abrir un caso desde el panel (lista `abrir_caso`) |
| A9 | POST | `/admin/casos/{codigo}/asignacion` | Tomar o reasignar |
| A9 | POST | `/admin/casos/{codigo}/mensajes` | Responder al usuario o nota interna |
| A9 | POST | `/admin/casos/{codigo}/escalamiento` | Escalar a un área (lista `sop_escalar_caso`) |
| A9 | POST | `/admin/casos/{codigo}/resolucion` | Resolver con acción o cerrar sin acción (lista `cerrar_sin_accion`) |
| A9 | POST | `/admin/casos/{codigo}/decision` | Alerta: descartar, bloquear cuentas o escalar; chat: mantener o levantar el bloqueo |
| A9 | POST | `/admin/fraude/evaluaciones` | Correr las reglas ahora (solo abren alertas) |
| A9 | GET | `/admin/bloqueos` | Cuentas bloqueadas |
| A9 | POST | `/admin/usuarios/{codigo}/bloqueo` | Bloquear una cuenta (lista `bloquear_cuenta`) |
| A9 | POST | `/admin/usuarios/{codigo}/bloqueo/levantamiento` | Levantar el bloqueo (lista `levantar_bloqueo_cuenta`). Equivale al `DELETE …/bloqueo` que pidió el panel en BRECHAS |
| A11 | GET | `/admin/configuracion` | Todo A11: loterías y tamaños con rifas abiertas, parámetros, categorías (permitidas y prohibidas), matriz, equipo, pendientes y programados |
| A11 | POST | `/admin/configuracion/cambios` | Pedir un cambio (sección, objeto, cambio, `vigente_desde`, motivo) → aprobación `DA-…` pendiente |
| A11 | GET | `/admin/configuracion/historial` | Quién cambió qué, antes y después, con qué aprobación |
| A12 | GET | `/fiscalizacion/resumen` | Encabezado y banda de solo lectura |
| A12 | GET | `/fiscalizacion/rifas`, `/ventas`, `/resultados`, `/derechos` | Pestañas con filtros (`desde, hasta, loteria, estado, rifador, q`) y `totales_pagina` |
| A12 | GET | `/fiscalizacion/rifas/{codigo}` | Ficha completa |
| A12 | GET | `/fiscalizacion/rifas/{codigo}/acta.pdf` | Acta del resultado en PDF |
| A12 | POST | `/fiscalizacion/exportaciones` | Reporte en PDF o CSV con marca de agua y huella (también la bitácora en PDF) |
| A12 | GET | `/fiscalizacion/exportaciones` | Exportaciones hechas |

Aprobar, rechazar o retirar un cambio de A11 usa las rutas que ya existen de `/admin/aprobaciones`.

## Tablas y migraciones

- Rama `soporte_control`, una revisión: `soporte_control_0001` (cuelga de `0007`). Solo agrega.
- Tablas: `sop_casos`, `sop_mensajes_caso`, `sop_eventos_caso`, `sop_alertas`, `sop_bloqueos`, `sop_cambios_config`,
  `sop_exportaciones`. Secuencias: `sop_caso_codigo_seq` (CS-…), `sop_reclamo_seq` (REC-AAAA-…),
  `sop_soporte_seq` (SP-…), `sop_exportacion_seq` (EX-…).
- `downgrade` probado: baja la rama y la vuelve a subir en `clover_test_soporte_control`.
- Ninguna tabla es de catálogo (`tablas_catalogo` vacío): todas se vacían entre pruebas.

## Permisos nuevos por rol

Ninguno. Uso los de la matriz de A11: `reclamos.ver`, `reclamos.resolver`, `reclamos.bloquear`, `configuracion.ver`,
`configuracion.proponer`, `configuracion.editar`, `configuracion.aprobar`, `fiscalizacion.ver`,
`fiscalizacion.exportar`, `bitacora.ver`, `bitacora.exportar`.

Nota: en A9 y A11 las lecturas NO aceptan `fiscalizacion.ver` como acceso extra (`exigir(…, fiscalizacion_ve=False)`):
la autoridad ve A12 y nada más (datos mínimos). Si alguna pantalla del panel contaba con que el fiscalizador leyera
esas colas, ya no lo hará en estas rutas nuevas.

## Listas de motivos nuevas

- `sop_escalar_caso`: `requiere_finanzas`, `requiere_cumplimiento`, `posible_fraude`, `riesgo_legal`, `otro`.
- `sop_rechazo_configuracion`: `sin_soporte`, `contradice_norma`, `valor_equivocado`, `no_es_momento`, `otro`.
- **No agrego `otro` a listas del núcleo** (el marco lo prohíbe: `test_modulos_marco`). Lo pido en «Pedidos al
  núcleo» (punto 8).

## Parámetros nuevos (con fuente «ley» o «supuesto»)

Todos «supuesto», en `declaraciones.py`:

| Clave | Valor | Para qué |
| --- | --- | --- |
| `sop_plazo_respuesta_reclamo_dias_habiles` | 15 | Plazo que ve el usuario (C16) |
| `sop_plazo_interno_caso_dias_habiles` | 2 | «Vence» de la cola de A9 |
| `sop_plazo_alerta_dias_habiles` | 2 | «Vence» de una alerta |
| `sop_regla_reservas_vencidas` | `{ventana_horas: 24, medio: 5, alto: 10}` | Regla de reservas vencidas |
| `sop_regla_pagos_rechazados` | `{ventana_horas: 24, medio: 3, alto: 5}` | Regla de pagos rechazados seguidos |
| `sop_regla_compra_masiva` | `{ventana_minutos: 10, boletos: 100, compras: 2}` | Regla de compra masiva: dos o más compras de la misma persona que suman más de 100 boletos |
| `sop_exportacion_meses_maximo` | 12 | Rango máximo de una exportación |

Se pueden cambiar desde A11 con doble aprobación (sección `parametro`).

## Eventos que publica y que escucha

Publica (para la tabla de `docs/backend-modulos.md` §7):

| Evento | Cuándo | Datos |
| --- | --- | --- |
| `reclamo.abierto` | Se abre un reclamo, un caso de soporte o un caso del panel | `codigo, numero, perfil, tipo, usuario_id, rifa_codigo, referencia` |
| `cuenta.bloqueada` | Una persona bloquea una cuenta | `usuario_id, usuario_codigo, motivo_codigo` |
| `cuenta.desbloqueada` | Una persona levanta el bloqueo | `usuario_id, usuario_codigo` |
| `alerta.decidida` | Una persona decide una alerta | `codigo, clase, regla, decision, evidencia_ref, mensaje_ref, proponer_advertencia, actor_id` |

Escucha:

| Evento | Dueño | Qué hago |
| --- | --- | --- |
| `pago.estado_cambiado` | núcleo | Si `hacia = rechazado` en un pago de boletos, reviso la regla de pagos rechazados de ese pagador |
| `acceso.bloqueado` | **núcleo (A-07 de `docs/coljuegos/PLAN.md`, a publicar)** | Abro una alerta «Ingreso bloqueado por intentos fallidos» en A9, una por cuenta y día. Datos que espero: `usuario_id` (null si el destino no tiene cuenta: no abro nada), `canal` («correo» \| «celular» \| «panel»), `motivo` («codigos_fallidos» \| «contrasenas_fallidas» \| «segundo_factor_fallido»; otro valor se muestra genérico), `hasta` opcional (ISO). Nunca mandes el correo ni el celular en el evento |
| `mensaje.contacto_bloqueado` | **social_mensajes (nuevo, a pedir)** | Abro una alerta en «Bloqueos en chats». Datos que espero: `emisor_id, receptor_id, rifa_codigo?, tipo («telefono» \| «enlace_pago»), extracto (ya enmascarado), conversacion_ref, mensaje_ref, confianza? (0–100)` |

`social_mensajes` debería escuchar `alerta.decidida` con `decision = levantar_bloqueo` para desenmascarar el mensaje
(`mensaje_ref`) y `proponer_advertencia = true` para abrir la propuesta en Sanciones (A15).

## Proveedores que registra y que usa

- **Pido una interfaz nueva `bloqueos_cuenta`** en `app/core/proveedores.py`:
  `cuenta_bloqueada(db, usuario_id) -> bool`; sustituto: `False` (nadie bloqueado). Mi implementación es
  `contrato.BloqueosCuenta`; `registro.py` ya intenta registrarla (hoy `registrar` lanza `ValueError` porque la
  interfaz no existe, y lo ignoro).
- Usa `entregas.pausar` (dueño dinero_entrega) cuando la decisión de una alerta pide pausar una entrega. Con el
  sustituto, la respuesta dice `entrega_pausada.pausada = false`.

## Propósitos de archivo nuevos

- `adjunto_reclamo` con los límites de `DOCUMENTOS` (PDF, JPG o PNG, 10 MB): adjuntos de C16 y R18.

## Pedidos al núcleo

1. **Que un bloqueo de cuenta tenga efecto** (hoy solo queda registrado). Al integrar `bloqueos_cuenta`, consultarlo
   en: reservar y pagar (`boletos`, `pagos`), publicar o enviar rifas (`rifas`) y reclamar premio (dinero_entrega).
   Respuesta sugerida: `403 CUENTA_BLOQUEADA` («Tu cuenta está bloqueada mientras revisamos un caso. Escríbenos desde
   Cuenta y soporte.»), como `contrato.exigir_cuenta_activa`. Los reclamos (`/cuenta/reclamos`) deben seguir
   abiertos para una cuenta bloqueada (apelar). Prueba: bloquear a Laura en A9 y reservar → 403.
2. **Contrato de escritura del catálogo y de acceso para A11.** Hoy `soporte_control/escritura_nucleo.py` escribe
   `parametros`, `loterias`, `tamanos_rifa`, `categorias_premio`, `permisos_rol` y `usuario_roles` (solo dentro de
   `al_aprobar` de una doble aprobación, con bitácora). Es la misma excepción que ya hace
   `aprobaciones/configuracion.py`. Pido funciones públicas (`catalogo.servicio.cambiar_parametro/loteria/tamano/
   categoria`, `acceso.servicio.cambiar_permiso_rol/rol_panel`) y reemplazo el cuerpo de las seis funciones del
   adaptador sin tocar nada más.
3. **Estado «deshabilitada» para `categorias_premio`.** El CHECK solo admite `habilitada | por_validar`; «quitar» una
   categoría en A11 la deja «por_validar», que en local y ensayo sigue siendo usable. Con un tercer estado, quitar
   sería quitar de verdad.
4. **PDF de la bitácora en A10:** que `POST /admin/bitacora/exportaciones` con `formato=pdf` llame a
   `soporte_control.contrato.exportar_bitacora_pdf(db, filtros, actor)` en vez de responder `422
   FORMATO_NO_DISPONIBLE` (el contrato devuelve `(bytes, filas)`, deja `bitacora.exportada` y la fila en
   `sop_exportaciones`). Mientras tanto el PDF sale por `POST /fiscalizacion/exportaciones {reporte: "bitacora",
   formato: "pdf"}`.
5. **Huella de la cuenta bancaria (rifadores).** Para la regla «misma cuenta bancaria» guardo solo banco, tipo y
   últimos 4 (es lo que existe). Una huella HMAC del número completo en `cuentas_bancarias` haría la comparación
   exacta sin guardar el número.
6. **`scripts/sembrar.py` imprime con la codificación de la consola** (cp1252 en Windows): una línea de semilla con
   «→» lo tumbó a mitad de camino. Ya quité el carácter de mis líneas; sugiero `PYTHONIOENCODING=utf-8` en
   `scripts.modulo` o `errors="replace"` al imprimir.
7. **Exportar del contrato:** al regenerar `docs/api/`, las respuestas de mis rutas son `object` (devuelvo dict con
   la forma documentada en el resumen de cada ruta y en este archivo); los cuerpos sí están tipados.

8. **Opción `otro` («Otro motivo») en seis listas del núcleo** que usan A9 y A11 y que el panel ya ofrece
   (`apps/panel/BRECHAS-api.md` §0.3; `abrir_caso` ya la tiene por la 0008): `bloquear_cuenta`, `cerrar_sin_accion`,
   `configuracion`, `descartar_alerta`, `levantar_bloqueo_chat`, `levantar_bloqueo_cuenta`. Va en
   `catalogo/motivos_base.py` o en una migración como la 0008. Hoy, con «Otro motivo», el servidor responde `MOTIVO_DESCONOCIDO`. La lista está en
   `declaraciones.LISTAS_NUCLEO_SIN_OTRO`.

## Cambios de contrato para CAMBIOS.md

- Nuevo, solo aditivo: las 37 rutas de arriba, los eventos y el propósito de archivo `adjunto_reclamo`.
- Listas de motivos nuevas `sop_escalar_caso` y `sop_rechazo_configuracion` (`GET /admin/motivos`).
- A11: los cambios por `/admin/configuracion/cambios` crean aprobaciones con acciones nuevas
  (`configuracion.parametro`, `.loteria`, `.tamano`, `.categoria`, `.permiso`, `.rol_persona`); la acción vieja
  `configuracion.cambiar_parametro` sigue igual y también aparece en `pendientes` de `GET /admin/configuracion`.
- A12: el panel puede dejar los datos de ejemplo de las pestañas Rifas, Ventas, Resultados y Derechos.

## Cómo probarlo a mano

```powershell
.venv\Scripts\python -m scripts.modulo soporte_control pruebas
```

```powershell
.venv\Scripts\python -m scripts.modulo soporte_control api
```

Con la API arriba (otra terminal, desde `backend\`):

```powershell
$env:PYTHONIOENCODING="utf-8"; $env:CORREO_FISCAL="fiscal.01@autoridad.example"; .venv\Scripts\python -m tests.soporte_control.recorrido_vivo --api http://127.0.0.1:8012
```

El recorrido entra con las cuentas de ensayo (Laura, agomez, crios, dcardenas, fiscal.01) y prueba C16 → A9 →
reglas → A11 (Camila propone, Daniel aprueba) → A12 (consultas, PDF, bitácora en PDF y `SOLO_LECTURA`).
