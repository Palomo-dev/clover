# Módulo `soporte_control` · plan

Sesión: soporte_control (prioridad 3, M2 «Reclamos y fraude» + M3 «Configuración y fiscalización» de
`docs/ENTREGA-backend.md` §12.7). Pantallas: **C16** (reclamos), **R18** (soporte), **A9**, **A11** (escritura),
**A12**. Código solo en `backend/app/modulos/soporte_control/` y `backend/tests/soporte_control/`.

Fuentes leídas: `docs/arquitectura.md`, `docs/ENTREGA-backend.md` §6–§12, `docs/api/*`, `diseno/panel/g2.md`
(A9, A10, A11, A12), `diseno/comp/f2.md` (C16), `diseno/rifa/f6.md` (R18), `apps/panel/BRECHAS-api.md`,
`apps/rifadores-web/BRECHAS-api.md`, `apps/compradores-*/BRECHAS-api.md`, y el código de `aprobaciones`,
`acceso/permisos*`, `catalogo` (parámetros, festivos, motivos), `auditoria`.

Principios que no se negocian:
- Las alertas **señalan, no condenan**: ninguna regla bloquea a nadie. Solo una persona con `reclamos.bloquear`
  bloquea, con motivo de la lista, y queda en la bitácora.
- Todo cambio de configuración pide motivo, queda **pendiente** en `/admin/aprobaciones` (servicio que ya existe)
  y **solo rige cuando otra persona lo aprueba** (y, si trae `vigente_desde`, desde esa fecha).
- El fiscalizador nunca escribe (`403 SOLO_LECTURA` en cada ruta de escritura nueva, probado una por una) y
  cada consulta y exportación suya queda en la bitácora.
- Los reportes para la autoridad no exponen datos personales de compradores (ni nombres, ni documentos, ni
  correos). Del rifador: razón social o nombre y NIT si es persona jurídica, como A12.
- Dinero en pesos enteros, fechas con zona (`reloj.ahora()`), errores con `codigo` estable y mensaje en
  español tuteando.

## 1. Modelo de datos (tablas propias)

Prefijo de módulo en los nombres para no chocar con otras sesiones: `sop_`.

| Tabla | Para qué | Columnas clave |
| --- | --- | --- |
| `sop_casos` | Reclamos (C16), casos de soporte (R18) y casos abiertos desde el panel (A9) | `id` uuid · `codigo` «CS-000418» (id del panel) · `numero_publico` «REC-2026-0047» (comprador) o «SP-0003» (rifador) · `perfil` comprador\|rifador\|panel · `tipo` (pago, boleto, sorteo, entrega, cuenta, liquidacion, rifa, otro) · `asunto` · `descripcion` · `usuario_id` (quien reclama) · `rifa_id` · `referencia` (pago, boleto o reserva, texto) · `adjuntos` (lista ARC-…) · `estado` · `area` (operaciones, finanzas, cumplimiento) · `responsable_id` · `recibido_en` · `vence_en` (plazo interno del equipo) · `respuesta_antes_de` (plazo legal que ve el usuario) · `resultado` · `motivo_codigo`/`motivo_detalle` · `respuesta_final` · `cerrado_en`/`cerrado_por` |
| `sop_mensajes_caso` | Hilo del caso | `caso_id` · `autor_id` · `autor_tipo` usuario\|equipo\|sistema · `texto` · `adjuntos` · `interno` (nota del equipo, no la ve el usuario) · `creado_en` |
| `sop_eventos_caso` | Historial corto del caso y de la alerta para A9 («Tomó el caso», «Abrió el caso») | `caso_id` o `alerta_id` · `actor_id` · `accion` · `detalle` · `ocurrido_en` (además, todo va a la bitácora) |
| `sop_alertas` | Alertas de fraude y bloqueos en chats (A9, pestañas 2 y 3) | `codigo` «CS-000423» (misma secuencia que los casos: el panel los muestra en la misma cola) · `clase` fraude\|chat · `regla` · `origen` regla\|asistente\|mensajes\|equipo · `nivel` alto\|medio\|bajo · `confianza` 0–100 · `titulo` · `explicacion` · `evidencia` JSONB (sin datos sensibles: últimos 4) · `usuarios` (lista de ids) · `rifa_id` · `huella` (regla + sujetos, para no repetir) · `conteo` · `estado` · `responsable_id` · `vence_en` · `decision` · `motivo_*` · `decidida_por`/`decidida_en` · `caso_id` (si nace de un caso) |
| `sop_bloqueos` | Bloqueo de una cuenta (decisión de una persona) | `usuario_id` · `estado` vigente\|levantado · `motivo_codigo`/`motivo_detalle` · `alerta_id`/`caso_id` de origen · `bloqueado_por`/`bloqueado_en` · `levantado_por`/`levantado_en`/`levantamiento_motivo_*` · índice único parcial: un bloqueo vigente por cuenta |
| `sop_cambios_config` | Historial de configuración (quién cambió qué) y cambios programados con `vigente_desde` | `seccion` parametro\|loteria\|tamano\|categoria\|permiso\|rol_persona · `objeto` · `antes` · `despues` · `aprobacion_codigo` · `pedido_por` · `aprobado_por` · `vigente_desde` · `estado` programado\|aplicado\|anulado · `aplicado_en` |
| `sop_exportaciones` | Registro de exportaciones de A12 (y del PDF de la bitácora) | `codigo` «EX-000012» · `reporte` · `formato` · `filtros` · `filas` · `huella` SHA-256 del archivo · `pedida_por` · `pedida_en` |

Lo que **no** es mío y solo leo (consultas de lectura, permitido por arquitectura §1): `usuarios`,
`perfiles_rifador`, `cuentas_bancarias`, `rifas`, `reservas`, `pagos`, `boletos`, `sorteos`,
`capturas_resultado`, `liquidaciones`, `reportes_ventas`, `parametros`, `loterias`, `tamanos_rifa`,
`categorias_premio`, `permisos_rol`, `usuario_roles`, `festivos`, `eventos_auditoria`.

## 2. Máquinas de estados (`MaquinaEstados` + `CHECK` en la base)

**Caso de soporte**

```
abierto ──► en_tramite ──► esperando_usuario ──► en_tramite
   │            │                 │
   │            ├──► escalado ────┤──► en_tramite
   └────────────┴─────────────────┴──► resuelto | cerrado_sin_accion | retirado
```

- `abierto`: recibido. `en_tramite`: una persona lo tomó o respondió. `escalado`: espera a otra área
  («Esperando a Finanzas»). `esperando_usuario`: el equipo pidió información; si el usuario responde vuelve a
  `en_tramite`.
- Terminales: `resuelto` (con acción), `cerrado_sin_accion` (motivo de `cerrar_sin_accion`), `retirado` (lo
  cerró quien reclamó, C16 «Cerrar el reclamo»).
- Plazos con **días hábiles** (`catalogo.servicio.sumar_dias_habiles`: lunes a viernes sin festivos):
  - `respuesta_antes_de` = 15 días hábiles (C16, «referencia del régimen de peticiones y quejas», supuesto).
  - `vence_en` = 2 días hábiles (plazo interno de la cola de A9, supuesto).
  - Si existe el parámetro `plazo_respuesta_reclamo_dias_habiles` se usa; si no, la constante (supuesto).

**Alerta (fraude o chat)**

```
abierta ──► en_revision ──► escalada
   │             │             │
   └─────────────┴─────────────┴──► descartada | accion_tomada
```

- `accion_tomada` = una persona bloqueó una o más cuentas (o mantuvo el bloqueo del chat).
- `descartada` pide motivo (`descartar_alerta`; en chats «levantar el bloqueo» pide `levantar_bloqueo_chat`).
- `escalada` pide motivo (`escalar`) y área (Cumplimiento, Finanzas).

**Bloqueo de cuenta:** `vigente → levantado` (motivo `levantar_bloqueo_cuenta`). Uno vigente por cuenta.

**Cambio de configuración:** lo lleva la aprobación genérica (`pendiente → aprobada | rechazada | cancelada`).
Al aprobarse: si no trae `vigente_desde` o ya llegó la fecha → se aplica en la misma transacción y queda
`aplicado` en `sop_cambios_config`; si la fecha es futura → queda `programado` y un trabajo lo aplica ese día.

## 3. Reglas de fraude (sencillas y explicables)

Corren en un trabajo en segundo plano y a pedido (`POST /admin/fraude/evaluaciones`). Cada regla escribe una
explicación en español con los hechos y su evidencia; **solo crean alertas**. Umbrales como constantes con
fuente «supuesto» (pasarán a parámetros cuando la integradora lo habilite):

| Regla | Disparo | Nivel · confianza |
| --- | --- | --- |
| `reservas_vencidas` | ≥ 5 reservas vencidas de una cuenta en 24 h | medio · 70; ≥ 10 → alto · 85 |
| `pagos_rechazados` | ≥ 3 pagos rechazados seguidos de un pagador (los últimos N, en 24 h) | medio · 72; ≥ 5 → alto · 88 |
| `documento_compartido` | El mismo número de documento en ≥ 2 cuentas (comprador con otro tipo de documento, o rifador cuyo documento es el de otra cuenta) | alto · 94 |
| `cuenta_bancaria_compartida` | Cuentas activas de ≥ 2 rifadores con el mismo banco, tipo y últimos 4 dígitos (coincidencia parcial: el número completo no se guarda) | medio · 60 |
| `compra_masiva` | 2 o más compras de una cuenta que suman más de 100 boletos en 10 min | medio · 76 |
| `contacto_fuera` | Lo reporta el módulo de mensajes (teléfono o enlace de pago) | enlace de pago: alto · 89; teléfono: medio · 68 |

No se repite una alerta abierta con la misma huella (regla + sujetos + rifa). Si una alerta se descartó, solo
vuelve a abrirse si la evidencia creció (`conteo` mayor).

## 4. Endpoints por pantalla

Todas las rutas `/admin/*` piden permiso de la matriz de A11 (`requiere_permiso`), y las de escritura dan
`403 SOLO_LECTURA` al fiscalizador. Listas paginadas con `?pagina=&por_pagina=`.

**C16 (comprador) y R18 (rifador)** · sesión de app; las rutas del rifador exigen el rol rifador:

| Método y ruta | Qué hace |
| --- | --- |
| `GET /cuenta/reclamos/tipos` · `GET /rifador/soporte/tipos` | Tipos de reclamo con su texto (chips de C16 y R18) y el plazo |
| `POST /cuenta/reclamos` · `POST /rifador/soporte` | Abrir: tipo, rifa (opcional), qué pasó (20–1.000), hasta 3 adjuntos `ARC-…` → número y «respuesta antes del» |
| `GET /cuenta/reclamos` · `GET /rifador/soporte` | Mis reclamos o casos (abiertos y cerrados) |
| `GET /cuenta/reclamos/{numero}` · `GET /rifador/soporte/{numero}` | Detalle con el hilo (sin notas internas) |
| `POST …/{numero}/mensajes` (las dos apps) | Agregar información (si esperaba al usuario, vuelve a «en trámite») |
| `POST …/{numero}/cierre` (las dos apps) | El usuario cierra su reclamo |

**A9 Reclamos y fraude**

| Método y ruta | Permiso | Qué hace |
| --- | --- | --- |
| `GET /admin/casos/resumen` | `reclamos.ver` | Conteos para el encabezado y las pestañas |
| `GET /admin/casos?pestana=soporte\|alertas\|chats&segmento=abiertos\|cerrados&mios=&rifa=&responsable=&q=` | `reclamos.ver` | Cola unificada ordenada por vence (soporte) o por riesgo (alertas) |
| `GET /admin/casos/{codigo}` | `reclamos.ver` | Detalle: caso (mensaje, lo que encontramos, hilo, historial) o alerta (explicación, evidencia, cuentas, relacionados) |
| `POST /admin/casos` | `reclamos.resolver` | Abrir un caso desde el panel (motivo `abrir_caso`) |
| `POST /admin/casos/{codigo}/asignacion` | `reclamos.resolver` | Tomar o reasignar (persona del equipo con permiso) |
| `POST /admin/casos/{codigo}/mensajes` | `reclamos.resolver` | Responder al usuario o nota interna |
| `POST /admin/casos/{codigo}/escalamiento` | `reclamos.resolver` | Escalar a un área con motivo (`escalar`) |
| `POST /admin/casos/{codigo}/resolucion` | `reclamos.resolver` | Resolver (con acción, respuesta) o cerrar sin acción (motivo `cerrar_sin_accion`) |
| `POST /admin/casos/{codigo}/decision` | `reclamos.resolver` (+ `reclamos.bloquear` para bloquear) | Alerta: descartar (motivo), bloquear cuentas (motivo `bloquear_cuenta`), escalar; chat: mantener o levantar el bloqueo |
| `POST /admin/fraude/evaluaciones` | `reclamos.resolver` | Corre las reglas ahora; devuelve cuántas alertas abrió (no bloquea a nadie) |
| `GET /admin/bloqueos` | `reclamos.ver` | Cuentas bloqueadas |
| `POST /admin/usuarios/{codigo}/bloqueo` | `reclamos.bloquear` | Bloquear con motivo (desde una alerta o un caso) |
| `POST /admin/usuarios/{codigo}/bloqueo/levantamiento` | `reclamos.bloquear` | Levantar con motivo («Deshacer» de A9) |

**A11 Configuración (escritura)**

| Método y ruta | Permiso | Qué hace |
| --- | --- | --- |
| `GET /admin/configuracion` | `configuracion.ver` | Todo A11: loterías con rifas abiertas, porcentajes y límites, tamaños con rifas abiertas, categorías permitidas y prohibidas, matriz, equipo, cambios pendientes y programados |
| `POST /admin/configuracion/cambios` | según la sección (abajo) | Pide un cambio con motivo → aprobación pendiente `DA-…` |
| `GET /admin/configuracion/historial` | `configuracion.ver` | Quién cambió qué, cuándo, antes y después, y con qué aprobación |
| Aprobar, rechazar o retirar | (ya existen) | `POST /admin/aprobaciones/{id}/aprobacion`, `…/rechazo`, `…/cancelacion` |

Acciones que registro en la doble aprobación (todas con lista de motivos `configuracion`):

| Acción | Pide | Aprueba | Qué cambia al aprobarse |
| --- | --- | --- | --- |
| `configuracion.parametro` | `configuracion.proponer` | `configuracion.aprobar` | Valor de un parámetro, con `vigente_desde` opcional. Los de fuente «ley» solo con motivo `norma_autoridad` |
| `configuracion.loteria` | `configuracion.proponer` | `configuracion.aprobar` | Habilitar o deshabilitar, día y hora; agregar una lotería |
| `configuracion.tamano` | `configuracion.proponer` | `configuracion.aprobar` | Estado de un tamaño («por validar» ↔ «habilitado») |
| `configuracion.categoria` | `configuracion.editar` | `configuracion.aprobar` | Habilitar o quitar una categoría; agregar una nueva |
| `configuracion.permiso` | `configuracion.editar` | `configuracion.aprobar` | Dar o quitar un permiso a un rol (las reglas de separación no se apagan) |
| `configuracion.rol_persona` | `configuracion.editar` | `configuracion.aprobar` | Cambiar el rol del panel de una persona |

Nota: el diseño de A11 pide doble aprobación solo para porcentajes, loterías y límites; el encargo pide que
**todo** cambio pase por la segunda aprobación. Sigo el encargo (más estricto) y lo dejo dicho en la entrega.

**A12 Fiscalización** (lectura; `fiscalizacion.ver`; exportar `fiscalizacion.exportar` o `bitacora.exportar`)

| Método y ruta | Qué hace |
| --- | --- |
| `GET /fiscalizacion/resumen` | «Datos al …», rifas autorizadas, ventas y derechos pagados |
| `GET /fiscalizacion/rifas` | Rifas radicadas en adelante (las en revisión no se muestran), filtros fechas, lotería, estado, rifador, texto |
| `GET /fiscalizacion/rifas/{codigo}` | Ficha: datos legales, ventas, resultado, derechos, liquidación, comprobantes |
| `GET /fiscalizacion/ventas` | Boletos vendidos, recaudado, pasarela y diferencia, con totales de la página |
| `GET /fiscalizacion/resultados` | Premio mayor, cifras, boleto ganador, fuentes (n de 2), estado |
| `GET /fiscalizacion/derechos` | Total emitido, derechos, fecha de pago del rifador, comprobante, con totales |
| `GET /fiscalizacion/rifas/{codigo}/acta.pdf` | Acta del resultado en PDF (deja «Consultó») |
| `POST /fiscalizacion/exportaciones` | Reporte (rifas, ventas, resultados, derechos, bitácora, ficha) en PDF o CSV, máx. 12 meses, con marca de agua (usuario, fecha y hora) y huella; deja registro |
| `GET /fiscalizacion/exportaciones` | Exportaciones hechas (quién, cuándo, huella) |

La pestaña «Bitácora» de A12 sigue con `GET /admin/bitacora/eventos` (ya existe). El **PDF de la bitácora**
sale de `POST /fiscalizacion/exportaciones` con `reporte=bitacora&formato=pdf`; pido a la integradora que
`POST /admin/bitacora/exportaciones` con `formato=pdf` llame a mi contrato en vez de responder `422`.
El PDF lo genero sin librerías nuevas (texto, fuente Helvetica, WinAnsi para las tildes).

## 5. Permisos por rol

No hacen falta permisos nuevos; uso los de la matriz de A11:

| Permiso | Operaciones | Finanzas | Moderación | Cumplimiento | Superadmin | Fiscalización |
| --- | --- | --- | --- | --- | --- | --- |
| `reclamos.ver` | Sí | Sí | Sí | Sí | Sí | — (A12 no ve A9) |
| `reclamos.resolver` | Sí | — | — | Sí | Sí | — |
| `reclamos.bloquear` | Sí | — | — | Sí | Sí | — |
| `configuracion.ver` | Sí | Sí | Sí | Sí | Sí | — |
| `configuracion.proponer` | — | Sí | — | Sí | Sí | — |
| `configuracion.editar` | — | — | — | — | Sí | — |
| `configuracion.aprobar` | — | — | — | — | Sí | — |
| `fiscalizacion.ver` | — | — | — | Sí | Sí | Sí |
| `fiscalizacion.exportar` / `bitacora.exportar` | — | Sí (bitácora) | — | Sí | Sí | Sí |

## 6. Lo que escucho de otros módulos y lo que ofrezco

Contrato que publico (`soporte_control/contrato.py`):

```
cuenta_bloqueada(db, usuario_id) -> bool                  # para compras, reservas, chats y premios
exigir_cuenta_activa(db, usuario_id)                     # lanza 403 CUENTA_BLOQUEADA
reportar_contacto_externo(db, *, emisor_id, receptor_id, rifa_id, tipo, extracto, conversacion_ref,
                          confianza=None) -> alerta        # lo llama social_mensajes; no hace commit
registrar_alerta(db, *, origen, regla, nivel, confianza, titulo, explicacion, usuarios, rifa_id,
                 evidencia) -> alerta                      # asistente o equipo; no hace commit
abrir_caso_sistema(db, *, usuario_id, tipo, asunto, descripcion, rifa_id=None, referencia=None) -> caso
exportar_bitacora_pdf(db, filtros, actor) -> (bytes, filas)
```

Lo que necesito de otros (detalle en `INTEGRAR.md`):
- **Integradora:** registrar mis modelos, rutas, migración y trabajos; interfaz de escritura del catálogo
  (parámetros, loterías, tamaños, categorías) y de acceso (permisos de rol, roles de una persona); estado
  «deshabilitada» para categorías; opción `otro` en las listas de motivos de A9 y A11; parámetro
  `plazo_respuesta_reclamo_dias_habiles`; que `acceso`, `boletos` y `pagos` consulten `cuenta_bloqueada`.
- **rifadores:** una huella HMAC del número de cuenta completo para comparar cuentas sin guardarlas.
- **social_mensajes:** llamar a `reportar_contacto_externo` cuando bloquee un teléfono o un enlace de pago, y
  ofrecer «levantar el bloqueo de un mensaje» para cuando una persona lo decida.
- **dinero_entrega:** enlazar devoluciones y contracargos con un caso (referencia); su acción de devolución
  con doble aprobación es la que usa «Devolver $ … a su medio de pago» de A9.
- **asistente:** las sugerencias del asistente entran por `registrar_alerta(origen="asistente")`.

## 7. Pruebas (en `backend/tests/soporte_control/`, base propia)

Obligatorias del encargo:
1. Un cambio de configuración **no rige** sin la segunda aprobación de otra persona (y la misma persona recibe
   `MISMA_PERSONA`); con `vigente_desde` futuro no rige hasta esa fecha.
2. El fiscalizador recibe `SOLO_LECTURA` en **cada** ruta de escritura nueva (recorrido de todas).
3. Una alerta **nunca** bloquea sin decisión humana: correr las reglas deja alertas y ninguna cuenta bloqueada;
   bloquear exige persona, permiso y motivo, y queda en la bitácora.
4. Los plazos **saltan fines de semana y festivos** (p. ej. un reclamo del viernes 04/12/2026 con el festivo
   del 08/12).

Además: hilo y estados del caso, permisos por rol, cada regla de fraude con su disparo y su no disparo, sin
duplicar alertas, datos mínimos en A12 (sin nombre ni documento de compradores), exportación con huella y
registro en la bitácora, PDF válido.

## 8. Ajustes por `docs/backend-modulos.md` (01/12/2026)

- Tablas con prefijo `sop_`; migración en la rama `soporte_control` (`soporte_control_0001`, cuelga de `0007`).
- Todo se declara en `registro.py`: rutas, parámetros (plazos y umbrales de las reglas, con fuente «supuesto»),
  motivos (dos listas propias `sop_`; la opción `otro` de las listas del núcleo se pide en INTEGRAR.md), trabajos (`evaluar_fraude`,
  `aplicar_cambios_programados`) y `al_iniciar` (acciones de doble aprobación y eventos).
- Rutas del comprador bajo `/cuenta/reclamos`, del rifador bajo `/rifador/soporte`, del panel bajo `/admin/…` y
  de la autoridad bajo `/fiscalizacion/…`.
- Nada de importar otros módulos de extensión: `social_mensajes` me avisa con el evento `mensaje.contacto_bloqueado`
  (lo declaro en `INTEGRAR.md`); pausar una entrega usa el proveedor `entregas` (sustituto: no hace nada).
- El bloqueo de cuenta se ofrece como interfaz nueva `bloqueos_cuenta` (`cuenta_bloqueada(db, usuario_id)`,
  sustituto `False`): la pido en `INTEGRAR.md` y mientras tanto vive en mi módulo.
- Escuchar `pago.estado_cambiado` para la regla de pagos rechazados (además del trabajo periódico).
- La escritura sobre tablas del catálogo y de acceso (parámetros, loterías, tamaños, categorías, permisos, roles)
  queda aislada en `escritura_nucleo.py` y se ejecuta solo dentro de `al_aprobar` de la doble aprobación; pido
  a la integradora el contrato oficial para reemplazarla.

## 9. Cómo avanzo

1. Esperar `docs/backend-modulos.md` y ajustar este plan a sus reglas (registro, migración, semilla, puerto
   8012, base propia).
2. Construir: modelos → migración → servicio de casos → alertas y reglas → configuración → fiscalización y PDF.
3. Probar en la base propia y en vivo en el 8012. Escribir `ENTREGA.md` e `INTEGRAR.md`.
