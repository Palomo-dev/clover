# Contrato de la API de Clover · estado

Generado por `backend/scripts/exportar_contrato.py`. El OpenAPI completo de lo implementado está en
[openapi.json](openapi.json); con la API corriendo también en `http://127.0.0.1:8000/docs`.

**128 de 128 endpoints del alcance están listos.** «listo» = existe en la API y lo
cubren pruebas; «pendiente» = está en el plan con esa ruta y todavía no existe.

| Pantalla | Método | Ruta | Qué hace | Estado |
| --- | --- | --- | --- | --- |
| Todas | `GET` | `/entorno` | Entorno y banda de ensayo | listo |
| Todas | `GET` | `/parametros` | Porcentajes, límites legales, supuestos y tamaños, con su fuente | listo |
| Todas | `GET` | `/salud` | Comprobación de vida | listo |
| C5 · R2 · A1 | `POST` | `/acceso/codigos` | Enviar código de un solo uso | listo |
| C5 · R2 · A1 | `POST` | `/acceso/sesiones` | Ingresar o crear la cuenta con el código | listo |
| Todas | `DELETE` | `/acceso/sesiones/actual` | Cerrar sesión | listo |
| C5 · C16 | `GET` | `/usuarios/yo` | Mis datos | listo |
| C5 | `PUT` | `/usuarios/yo/datos` | Nombre, documento y mayoría de edad | listo |
| R2 | `POST` | `/rifador/registro` | Registro del rifador (natural o jurídica) | listo |
| R2 · R18 | `GET` | `/rifador/perfil` | Perfil del rifador | listo |
| R3 | `POST` | `/rifador/verificacion` | Enviar verificación de identidad (proveedor simulado) | listo |
| R4 | `GET` | `/rifador/verificacion` | Estado de la verificación | listo |
| R5 | `PUT` | `/rifador/cuenta-bancaria` | Registrar cuenta bancaria | listo |
| R5 | `GET` | `/rifador/cuenta-bancaria` | Cuenta bancaria (enmascarada) | listo |
| R6 | `GET` | `/rifador/inicio` | Inicio: rifas activas, ventas de hoy, tareas, cupo del mes | listo |
| R7 | `POST` | `/rifador/rifas` | Crear borrador | listo |
| Mis rifas | `GET` | `/rifador/rifas` | Mis rifas (paginado) | listo |
| R13 | `GET` | `/rifador/rifas/{codigo}` | Detalle y línea de tiempo | listo |
| R7 | `PUT` | `/rifador/rifas/{codigo}/premio` | Premio | listo |
| R8 | `PUT` | `/rifador/rifas/{codigo}/numeros` | Números y precio | listo |
| R8 | `POST` | `/simulaciones` | Simulador de derechos, comisión, póliza y neto | listo |
| R8 | `GET` | `/tamanos-rifa` | Catálogo de tamaños con su regla | listo |
| R9 | `GET` | `/loterias` | Loterías y primera fecha posible | listo |
| R9 | `GET` | `/loterias/{codigo}/fechas` | Fechas válidas de sorteo | listo |
| R9 | `PUT` | `/rifador/rifas/{codigo}/sorteo` | Lotería y fecha | listo |
| R10 | `POST` | `/rifador/rifas/{codigo}/evidencias` | Agregar evidencia | listo |
| R10 | `DELETE` | `/rifador/rifas/{codigo}/evidencias/{evidencia_id}` | Quitar evidencia | listo |
| R11 | `PUT` | `/rifador/rifas/{codigo}/poliza` | Póliza aliada o propia | listo |
| R12 | `GET` | `/rifador/rifas/{codigo}/resumen` | Resumen y desglose del pago previo | listo |
| R12 | `POST` | `/rifador/rifas/{codigo}/pago-previo` | Pagar y enviar a revisión | listo |
| R13 | `POST` | `/rifador/rifas/{codigo}/reenvio` | Reenviar después de observaciones | listo |
| R13 | `POST` | `/rifador/rifas/{codigo}/publicacion` | Publicar rifa autorizada | listo |
| R15 | `GET` | `/rifador/rifas/{codigo}/sorteo` | Cierre, reporte, resultado y ganador | listo |
| R17 | `GET` | `/rifador/rifas/{codigo}/liquidacion` | Liquidación | listo |
| C1 | `GET` | `/categorias` | Categorías de premio | listo |
| C1 | `GET` | `/rifas` | Catálogo con filtros (paginado) | listo |
| C2 | `GET` | `/rifas/{codigo}` | Ficha de la rifa | listo |
| C3 | `GET` | `/rifas/{codigo}/garantias` | Sello de garantías con comprobantes | listo |
| C4 | `GET` | `/rifas/{codigo}/numeros` | Conteos y bloques de números | listo |
| C4 | `GET` | `/rifas/{codigo}/numeros/rango` | Estado de un rango de números (máx. 1.000) | listo |
| C4 | `GET` | `/rifas/{codigo}/numeros/{numero}` | Buscar un número y cercanos disponibles | listo |
| C4 | `POST` | `/rifas/{codigo}/reservas` | Reservar (con o sin sesión; al azar) | listo |
| C5 · C6 · C8 | `GET` | `/reservas/{reserva_id}` | Reserva y tiempo restante | listo |
| C5 | `POST` | `/reservas/{reserva_id}/asociacion` | Asociar reserva anónima a la cuenta | listo |
| C4 | `DELETE` | `/reservas/{reserva_id}` | Cancelar reserva | listo |
| C6 | `POST` | `/reservas/{reserva_id}/pagos` | Pagar la reserva | listo |
| C7 · C8 | `GET` | `/reservas/{reserva_id}/resultado` | Boleto emitido o pago fallido / reserva vencida | listo |
| C6 · R12 | `GET` | `/pagos/{referencia}` | Estado de un pago | listo |
| Pasarela | `POST` | `/pasarela/notificaciones` | Aviso firmado de la pasarela (idempotente) | listo |
| C9 | `GET` | `/boletos` | Mis boletos (paginado) | listo |
| C10 | `GET` | `/boletos/{boleto_id}` | Detalle de boleto con QR | listo |
| C15 | `GET` | `/verificador/{codigo}` | Verificador público | listo |
| C11 | `GET` | `/rifas/{codigo}/resultado` | Resultado del sorteo | listo |
| A3 | `GET` | `/admin/verificaciones` | Cola de verificaciones (paginado) | listo |
| A3 | `POST` | `/admin/verificaciones/{verificacion_id}/decision` | Aprobar o rechazar verificación | listo |
| A4 | `GET` | `/admin/rifas` | Cola de rifas (paginado) | listo |
| A4 | `GET` | `/admin/rifas/{codigo}` | Expediente de la rifa | listo |
| A4 | `POST` | `/admin/rifas/{codigo}/decision` | Aprobar, devolver o rechazar | listo |
| A5 | `POST` | `/admin/rifas/{codigo}/radicacion` | Radicar ante el operador | listo |
| A5 | `GET` | `/admin/operador/tramites` | Trámites ante el operador | listo |
| A5 | `GET` | `/admin/operador/modo` | Modo de operador del entorno | listo |
| A6 | `POST` | `/admin/rifas/{codigo}/cierre-ventas` | Cierre de ventas y reporte previo | listo |
| A6 | `GET` | `/admin/sorteos` | Sorteos (paginado) | listo |
| A6 | `GET` | `/admin/sorteos/{sorteo_id}` | Sorteo con capturas | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/capturas` | Capturar resultado (fuente 1 o 2) | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/confirmacion` | Confirmar resultado y ganador | listo |
| A7 · R17 | `POST` | `/admin/rifas/{codigo}/liquidacion` | Calcular y registrar liquidación | listo |
| A7 | `GET` | `/admin/rifas/{codigo}/liquidacion` | Ver liquidación | listo |
| A10 · A12 | `GET` | `/admin/bitacora` | Bitácora | listo |
| A10 · A12 | `GET` | `/admin/bitacora/integridad` | Integridad de la cadena de huellas | listo |
| Ensayo | `GET` | `/ensayo/buzon` | Buzón simulado (códigos) | listo |
| Ensayo | `GET` | `/ensayo/reloj` | Hora del sistema en ensayo | listo |
| Ensayo | `PUT` | `/ensayo/reloj` | Adelantar el reloj | listo |
| Ensayo | `POST` | `/ensayo/pasarela/{referencia}/resultado` | Pasarela simulada | listo |
| A1 | `POST` | `/acceso/panel/ingreso` | Panel: usuario y contraseña (envía el segundo factor) | listo |
| A1 | `POST` | `/acceso/panel/segundo-factor` | Panel: código del segundo factor; abre la sesión | listo |
| A11 | `GET` | `/admin/permisos` | Matriz de permisos por rol | listo |
| A11 | `GET` | `/admin/equipo` | Equipo del panel | listo |
| A2 | `GET` | `/admin/pendientes` | Pendientes por cola (no escribe en la bitácora) | listo |
| Panel | `GET` | `/admin/motivos` | Listas de motivos estructurados | listo |
| Panel | `GET` | `/admin/aprobaciones/acciones` | Acciones con doble aprobación | listo |
| Panel | `POST` | `/admin/aprobaciones` | Pedir una doble aprobación | listo |
| Panel | `GET` | `/admin/aprobaciones` | Doble aprobación: cola (paginado) | listo |
| Panel | `GET` | `/admin/aprobaciones/{ident}` | Doble aprobación: detalle | listo |
| Panel | `POST` | `/admin/aprobaciones/{ident}/aprobacion` | Segunda aprobación (quien pide no aprueba) | listo |
| Panel | `POST` | `/admin/aprobaciones/{ident}/rechazo` | Rechazar con motivo | listo |
| Panel | `POST` | `/admin/aprobaciones/{ident}/cancelacion` | Retirar el pedido (solo quien pidió) | listo |
| A10 · A12 | `GET` | `/admin/bitacora/eventos` | Bitácora paginada con actor y rifa | listo |
| A10 · A12 | `GET` | `/admin/bitacora/eventos/{evento_id}` | Un evento de la bitácora | listo |
| A10 · A12 | `POST` | `/admin/bitacora/exportaciones` | Exportar la bitácora (CSV; deja registro) | listo |
| A4 | `POST` | `/admin/rifas/{codigo}/reapertura` | Pedir la reapertura (doble aprobación) | listo |
| A4 | `POST` | `/admin/rifas/{codigo}/reapertura/aprobacion` | Aprobar la reapertura | listo |
| A4 | `POST` | `/admin/rifas/{codigo}/reapertura/rechazo` | Rechazar la reapertura | listo |
| A5 | `GET` | `/admin/tramites` | Trámites por paso (paginado) | listo |
| A5 | `POST` | `/admin/rifas/{codigo}/respuesta-operador` | Registrar la respuesta del operador | listo |
| A5 | `POST` | `/admin/rifas/{codigo}/desistimiento` | Desistir del trámite | listo |
| Ensayo | `POST` | `/ensayo/operador/{codigo}/respuesta` | Respuesta simulada del operador | listo |
| A6 | `POST` | `/admin/rifas/{codigo}/reporte-previo` | Reenviar el reporte previo | listo |
| A6 | `GET` | `/admin/sorteos/calendario` | Calendario del mes | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/pedidos-captura` | Pedir una nueva captura | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/correccion` | Pedir la corrección del resultado | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/correccion/aprobacion` | Aprobar la corrección | listo |
| A6 | `POST` | `/admin/sorteos/{sorteo_id}/correccion/rechazo` | Rechazar la corrección | listo |
| R2 · R5 · R7 · R10 · R11 · R19 · C13 · C21 | `POST` | `/archivos` | Subir un archivo (devuelve ARC-…) | listo |
| Todas | `GET` | `/archivos/{referencia}` | Metadatos de un archivo | listo |
| Todas | `GET` | `/archivos/{referencia}/contenido` | Descargar un archivo propio o permitido | listo |
| R7 · R10 · C21 | `DELETE` | `/archivos/{referencia}` | Borrar un archivo propio | listo |
| C1 · R7 · A11 | `GET` | `/categorias/catalogo` | Lista única de categorías y grupos | listo |
| A5 · A7 · R4 | `GET` | `/calendario/festivos` | Festivos de Colombia | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/ventas` | Ventas por día y compradores distintos | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/ventas/recientes` | Ventas recientes (paginado) | listo |
| R7–R12 | `DELETE` | `/rifador/rifas/{codigo}` | Descartar un borrador | listo |
| R18 | `GET` | `/rifador/historial` | Rifas anteriores (paginado) | listo |
| R18 | `GET` | `/rifador/documentos` | Documentos y su estado | listo |
| R19 | `GET` | `/rifador/perfil-publico` | Perfil público | listo |
| R19 | `PATCH` | `/rifador/perfil-publico` | Editar el perfil público | listo |
| C2 · C4 | `GET` | `/rifas/{codigo}/conteos` | Conteos livianos con ETag | listo |
| C2 · C4 | `GET` | `/rifas/{codigo}/numeros/eventos` | Disponibilidad en vivo (SSE) | listo |
| C4 | `GET` | `/rifas/{codigo}/numeros/azar` | Números libres al azar (sin reservar) | listo |
| C16 | `GET` | `/usuarios/yo/cuenta` | Datos de la cuenta | listo |
| C16 · C18 | `PATCH` | `/usuarios/yo` | Cambiar datos sueltos | listo |
| C16 | `POST` | `/usuarios/yo/contacto` | Cambiar correo o celular: envía el código | listo |
| C16 | `POST` | `/usuarios/yo/contacto/confirmacion` | Cambiar correo o celular: confirma | listo |
| C16 | `GET` | `/usuarios/yo/notificaciones` | Preferencias de notificación | listo |
| C16 | `PUT` | `/usuarios/yo/notificaciones` | Guardar preferencias | listo |
| Notificaciones | `POST` | `/usuarios/yo/dispositivos` | Registrar el token push | listo |
| Notificaciones | `DELETE` | `/usuarios/yo/dispositivos/{token}` | Quitar el token push | listo |
| C16 | `DELETE` | `/usuarios/yo` | Eliminar la cuenta | listo |

## Convenciones del contrato

- **Autenticación:** `Authorization: Bearer <token>`; el token sale de `POST /acceso/sesiones`
  (`app`: `compradores`, `rifadores` o `panel`). En ensayo el código llega a `GET /ensayo/buzon`.
- **Errores:** siempre `{"error": {"codigo": "NUMEROS_NO_DISPONIBLES", "mensaje": "…", "detalles": {…}}}`.
  El `codigo` es estable y es lo que deciden las apps; el `mensaje` está en español, tuteando, y se puede
  mostrar tal cual. Validación de campos: `DATOS_INVALIDOS` (422) con `detalles.campos`.
- **Listados paginados:** `?pagina=1&por_pagina=20` (máximo 100) → `{"items", "total", "pagina",
  "por_pagina", "paginas"}`.
- **Dinero:** pesos enteros (`80000`), nunca decimales. **Fechas:** ISO 8601 con zona (`-05:00`).
- **Números de boleto:** texto con ceros a la izquierda según el tamaño (`"0427"`, `"75427"`), nunca menos
  de 4 cifras. El tamaño y su regla vienen de `GET /parametros` → `tamanos_rifa`.
- **Entorno:** `GET /entorno` → `banda.visible` y `banda.texto` para pintar la banda de ensayo.
- **Parámetros:** `GET /parametros` → `parametros` (con `fuente`: «ley» o «supuesto», y `texto` como
  «14 %») y `tamanos_rifa`. Las apps no escriben porcentajes, límites ni tamaños a mano.
- **Reserva sin sesión:** `POST /rifas/{codigo}/reservas` sin token devuelve `token_reserva` una sola vez;
  se manda en `X-Token-Reserva` para consultarla o asociarla a la cuenta.
- **CORS:** orígenes en `CLOVER_CORS_ORIGENES` (lista separada por comas).
