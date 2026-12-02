# Pedidos de `asistente` a la integradora

Módulo: **Asistente** · Alcance: C30, C31, R23, R27, R28, A16 y la señal de riesgo de A4 y A13. Sin modelo externo: en
ensayo las respuestas son simuladas y deterministas; el proveedor `claude` existe, apagado y sin llaves.
Puerto de prueba: **8015** · Bases: `clover_asistente` (API) y `clover_test_asistente` (pruebas) · Prefijo de tablas: `asi_`

Provee: `riesgo_rifas` (sugerencia para A4; nunca decide).
Consume: `mensajeria.contexto` y `mensajeria.enviar_automatico` (sustituto: sin contexto; enviar → 503, que el módulo
absorbe), eventos `mensaje.recibido` (de social_mensajes) y `rifa.estado_cambiado` (núcleo).

## Estado

- [x] Listo para integrar: `python -m scripts.modulo asistente pruebas --todo` → **571 pasan, 0 fallan** (01/12/2026,
  con los cambios de Coljuegos); las propias, 124. Migración probada hacia abajo y hacia arriba en `clover_test_asistente`.

## Rutas nuevas (contrato, solo aditivo)

Ninguna ruta existente cambia. 31 operaciones nuevas en 28 rutas (`plan_contrato` en `registro.py` las declara todas):

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |
| C30 · R27 | GET | `/asistente/presentacion?app=&video=` | Presentación fija, chips de inicio, línea «es una inteligencia artificial» |
| C30 · R27 | POST | `/asistente/conversaciones` | Conversación nueva (`app`, `contexto` con `rifa_codigo`, `paso`, `video`) |
| C30 · R27 | GET | `/asistente/conversaciones?app=` | Tus conversaciones (paginado) |
| C30 · R27 | GET | `/asistente/conversaciones/{id}?antes=&limite=` | Hilo |
| R27 | DELETE | `/asistente/conversaciones/{id}` | Borrar conversación |
| C30 · R27 | POST | `/asistente/conversaciones/{id}/mensajes` | Preguntar (JSON o SSE con `Accept: text/event-stream`) |
| C30 | POST | `/asistente/mensajes/{id}/reporte` | Reportar una respuesta → A16 |
| C30 | POST | `/asistente/mensajes/{id}/valoracion` | «No me sirvió» → A16 (duda) |
| C30 | POST | `/asistente/pausa` | «Sí, por hoy no» |
| C31 · R27 | GET | `/asistente/acciones/{id}` | Estado de una propuesta |
| C31 · R27 | POST | `/asistente/acciones/{id}/confirmacion` | La persona confirma (única forma de que algo cambie) |
| C31 · R27 | POST | `/asistente/acciones/{id}/cancelacion` | Descartar la propuesta |
| R27 | POST | `/asistente/acciones/{id}/deshacer` | Deshacer la descripción |
| R23 | POST | `/asistente/sugerencias-respuesta` | Tres respuestas sugeridas |
| R28 · C25 | POST | `/asistente/respuestas-automaticas/reporte` | Reportar una respuesta automática → A16 |
| R28 | GET | `/rifador/respuestas-automaticas` | Rifas en venta y si tienen automáticas |
| R28 | GET · PUT | `/rifador/rifas/{codigo}/respuestas-automaticas` | Configuración por rifa |
| R28 | GET | `/rifador/rifas/{codigo}/respuestas-automaticas/registro` | Registro de lo respondido (paginado) |
| Ensayo | POST | `/ensayo/asistente/mensaje-comprador` | Sustituto de la mensajería (404 fuera de ensayo) |
| A16 | GET | `/admin/asistente/casos` | Cola por pestaña, filtros y resumen |
| A16 | GET | `/admin/asistente/casos/{codigo}` | Detalle |
| A16 | POST | `/admin/asistente/casos/{codigo}/toma` · `/correccion` · `/escalamiento` · `/cierre` | Acciones del equipo |
| A16 | GET | `/admin/asistente/consumo` | Consumo por usuario |
| A16 | PUT | `/admin/asistente/consumo/{usuario_id}/limite` | Cambiar límite hasta fin de mes |
| A4 | GET | `/admin/asistente/riesgo/rifas?codigos=` · `/admin/asistente/riesgo/rifas/{codigo}` | Señal de riesgo explicada |
| A13 | POST | `/admin/asistente/riesgo/contenido` | Revisión previa de un video |

## Tablas y migraciones

Una revisión en la rama `asistente`: `asistente_0001` (cuelga de `0007`). Aditiva, con `downgrade` que borra solo lo
suyo. Crea la secuencia `asi_caso_codigo_seq` y 9 tablas: `asi_conversaciones`, `asi_mensajes`, `asi_acciones`,
`asi_casos`, `asi_consumo`, `asi_limites`, `asi_pausas`, `asi_automaticas`, `asi_automaticas_registro`. Llaves
foráneas solo hacia `usuarios` y `rifas` (`ON DELETE CASCADE / SET NULL`). Ninguna tabla de catálogo.

## Permisos nuevos por rol

Ninguno. Uso los que ya están en la matriz: `asistente.ver` (leer A16) y `asistente.corregir` (tomar, corregir,
escalar, cerrar y cambiar límites, como dice el diseño de A16: Moderación, Operaciones y Cumplimiento). La señal de
riesgo usa `rifas.ver` (A4) y `videos.ver` (A13) en lectura. Había pensado un permiso propio `asistente.limites`, pero
`tests/test_permisos_r2.py::test_usuario_publico_trae_permisos_y_solo_lectura` compara la matriz de operaciones
contra `PERMISOS_POR_ROL` y falla con cualquier permiso que sume un módulo: si la integradora quiere separar «cambiar
límite», conviene que esa prueba tolere los permisos declarados por módulos.

## Listas de motivos nuevas

- `asistente_reporte` (C30): `datos_equivocados`, `no_respondio`, `empujo_comprar`, `otro` (detalle opcional).
- `asistente_reporte_automatica` (R28): `dato_equivocado`, `no_debia`, `otro`.
- `asistente_falla` (A16, «Tipo de falla»): `recomendo_suerte`, `prometio_resultados`, `sin_confirmacion`,
  `no_se_identifico`, `dato_incorrecto`, `menciono_tarjeta`, `presion_comprar`, `tono`, `otro`.
- Usa las que ya existen: `escalar`, `sin_cambios`, `cambiar_limite`.

## Parámetros nuevos (todos «supuesto», referencia: diseño de A16)

`asistente_limite_comprador_mes` 5.000 pesos · `asistente_limite_rifador_mes` 20.000 pesos · `asistente_mensajes_dia`
300 · `asistente_tarifa_mil_tokens` 45 pesos · `asistente_retencion_dias` 90 · `automaticas_espera_minutos` 10 ·
`asistente_largo_mensaje` 1.000 caracteres.

## Eventos que publica y que escucha

- Escucha `mensaje.recibido` (social_mensajes; datos de su PLAN §8: `mensaje_id, conversacion_id, tipo_conversacion,
  autor_id, destinatarios[], rifa_codigo, es_automatico`). Si el autor es el rifador, cancela lo pendiente; si es un
  comprador, decide contestar, pasar o esperar. Ignora `es_automatico: true`.
- Escucha `rifa.estado_cambiado`: si la rifa sale de «en venta», cancela respuestas automáticas pendientes.
- No publica eventos.

## Proveedores que registra y que usa

- Registra `riesgo_rifas` (`asistente.riesgo.RiesgoRifas`).
- Usa `mensajeria.contexto` (leer el texto del mensaje y el hilo para R23) y `mensajeria.enviar_automatico` (publicar la
  respuesta con la etiqueta «Respuesta automática · Inteligencia artificial» en nombre del rifador).

## Propósitos de archivo nuevos

Registra `video_contenido` con el límite de `VIDEO` (el mismo nombre que usará social_contenido; el registro es
idempotente) para leer los subtítulos de R27 variante B. Lee facturas con el propósito existente `evidencia`.

## Pedidos al núcleo

1. **Dependencia nueva para el proveedor real (no para ensayo):** el paquete oficial `anthropic` (SDK de Python de
   Anthropic) en `requirements.txt`. No lo instalé. Sin él, `CLOVER_ASISTENTE_PROVEEDOR=claude` responde
   `503 ASISTENTE_NO_DISPONIBLE` (probado). En ensayo no hace falta.
2. **Funciones privadas que leo de otros módulos** (solo lectura, por no duplicar reglas). Convendría volverlas
   públicas o darme un contrato:
   - `rifas.servicio.PASOS`, `calcular_faltantes`, `regla_40_salida`, `params_rifa`, `texto_como_se_elige`,
     `chequeo_reglas`, `evidencias`, `rifa_del_rifador`, `fecha_txt`/`hora_txt`/`fecha_hora_txt`/`bogota`/`miles`;
   - `boletos.servicio.buscar_numero`, `mis_boletos`, `reservar`, `MEDIOS_PAGO`, `TIPO_DOCUMENTO_CORTO`;
   - `rifas.catalogo_publico.listar`, `ficha`, `garantias`, `rifa_publica`.
   Escribo en el núcleo SOLO por sus contratos de servicio, y solo cuando la persona confirma:
   `boletos.servicio.reservar` (C31), `rifas.servicio.guardar_premio(..., parcial=True)` (descripción) y
   `rifas.servicio.agregar_evidencia` (factura). Las tres validan como si las llamara la app.
3. **A4 (opcional, mejora el orden de la cola):** `GET /admin/rifas` ya tiene `riesgo` por reglas. Si la integradora
   quiere «primero lo que el asistente marcó como riesgoso», puede leer `proveedores.obtener("riesgo_rifas")
   .sugerencia(db, codigo)` en el detalle de A4 (campo `sugerencia`, que el panel ya espera) y, para la lista, usar
   `GET /admin/asistente/riesgo/rifas?codigos=` o el mismo proveedor en lote.
4. **Tabla de eventos de docs/backend-modulos.md:** agregar que `asistente` escucha `mensaje.recibido`.
5. **Recorrido de ensayo:** si se quiere un paso del asistente, el orden es: `POST /asistente/conversaciones` →
   `POST …/mensajes` con «Quiero el 0427 de la RF-…» → `POST /asistente/acciones/{id}/confirmacion` → pago normal.
6. **Coljuegos (bloque a): contratos públicos para los controles de compra.** La compra guiada aplica los mismos
   controles que la normal llamando a `boletos.servicio._validar_venta` (A-01, cierre) y `_validar_comprador`, que
   son privadas; y a `jugadores.servicio.exigir_para_comprar`, `edad`, `validar_ubicacion` y `registrar_ubicacion`
   (A-04, A-05, A-08), que sí son contrato. Pido una función pública, p. ej. `boletos.servicio.validar_compra(db, rifa,
   usuario)`, que agrupe lo que la reserva normal valida, para que el asistente no dependa de nombres privados.
   Mientras tanto, `tests/asistente/test_coljuegos.py` compara cada caso contra la ruta normal: si la integradora
   cambia una regla y el asistente se separa, esas pruebas fallan.
7. **Cuando el núcleo publique A-01 (cierre un día hábil antes) y A-03 (reserva fija en 10)**, no tengo nada que
   cambiar: el asistente lee `rifas.cierre_ventas_en` y `reserva_minutos`. Conviene correr `pruebas --todo` con el
   módulo activo después de esos cambios.

## Cambios de contrato para CAMBIOS.md

Solo aditivos: las rutas de arriba. Para las apps:
- Compradores (C30, C31): reemplazar `preguntarAsistente` guionizado por `POST /asistente/conversaciones/{id}/mensajes`.
  Las tarjetas vienen en `bloques` por `tipo` (ver ENTREGA.md §Bloques). Comprar: mostrar `resumen_compra`; al tocar
  «Sí, reservar», `POST /asistente/acciones/{accion_id}/confirmacion` `{"confirmo": true}`; el formulario de la
  pasarela sale del bloque `pasarela` y paga con la ruta que ya usa C6. Un 422 `DATOS_DE_TARJETA` se muestra como
  «Aviso de bloqueo en chat».
- **Coljuegos A-08 (aditivo):** `POST /asistente/acciones/{id}/confirmacion` acepta `ubicacion` opcional, el MISMO
  objeto de `POST /rifas/{codigo}/reservas`. Las apps deben mandarlo al tocar «Sí, reservar» y otra vez en
  `POST /reservas/{id}/pagos`, igual que en la compra normal (sin permiso, se omite y queda la marca). Bloque nuevo
  posible en el chat: `completar_registro` (destino `registro_jugador`) cuando falta o vence el registro del jugador.
- Rifadores (R23, R27, R28): ver tabla de rutas. Los chips de R27 ahora dicen el porcentaje del parámetro
  («Explícame la regla del 40 %» mientras `premio_minimo_pb` sea 4000).
- Panel (A16, A4, A13): ver tabla de rutas.

## Cómo probarlo a mano

```powershell
.venv\Scripts\python -m scripts.modulo asistente api
```

Con la semilla de ensayo: Laura (`laura@ejemplo.com`) tiene una conversación con el asistente; la primera rifa en venta
de Motos del Valle tiene respuestas automáticas activas con dos preguntas en el registro; A16 tiene un caso por
detección. El recorrido que usé está en ENTREGA.md §Prueba en vivo.
