# Contrato de la API de Clover · estado

Generado por `backend/scripts/exportar_contrato.py`. El OpenAPI completo de lo implementado está en
[openapi.json](openapi.json); con la API corriendo también en `http://127.0.0.1:8000/docs`.

**374 de 374 endpoints del alcance están listos.** «listo» = existe en la API y lo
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
| C5 | `GET` | `/municipios` | Buscar municipios DIVIPOLA (DANE) | listo |
| C5 | `GET` | `/municipios/departamentos` | Departamentos DIVIPOLA | listo |
| C5 | `GET` | `/municipios/ubicacion` | Municipio de una latitud y longitud | listo |
| C5 | `GET` | `/municipios/{codigo}` | Un municipio por código DANE | listo |
| C5 | `GET` | `/cuenta/jugador` | Mi registro de jugador | listo |
| C5 | `PUT` | `/cuenta/jugador` | Guardar y confirmar mis datos de jugador | listo |
| C5 | `POST` | `/cuenta/jugador/lecturas` | Leer el documento (escaneo) | listo |
| C5 | `POST` | `/cuenta/jugador/confirmacion` | Confirmar que mis datos siguen iguales (12 meses) | listo |
| C12 | `GET` | `/premios` | Mis premios por reclamar o entregados (C12) | listo |
| C12 | `GET` | `/premios/{boleto_id}` | Premio con sus tres pasos, plazo y entrega (C12–C14) | listo |
| C13 | `POST` | `/premios/{boleto_id}/verificacion` | Enviar la verificación de identidad del ganador (C13) | listo |
| C14 | `POST` | `/premios/{boleto_id}/entrega/aceptacion` | Aceptar la propuesta de entrega del rifador (C14) | listo |
| C14 | `POST` | `/premios/{boleto_id}/entrega/contrapropuesta` | Proponer otra fecha y franja (C14) | listo |
| C12 | `POST` | `/premios/{boleto_id}/codigo` | Generar un código de verificación nuevo; se muestra una sola vez (C12, A-18) | listo |
| C14 | `PUT` | `/premios/{boleto_id}/declaracion` | Subir la declaración jurada firmada (C14) | listo |
| C14 | `POST` | `/premios/{boleto_id}/recibido` | Confirmar que recibió el premio (C14, irreversible) | listo |
| R16 | `GET` | `/rifador/rifas/{codigo}/entrega` | Entrega del premio (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/propuesta` | Proponer fecha, hora y lugar (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/aceptacion` | Aceptar la contrapropuesta del ganador (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/acta` | Registrar la entrega con el acta (R16) | listo |
| R16 | `PUT` | `/rifador/rifas/{codigo}/entrega/declaracion-ganador` | Subir la declaración del ganador firmada en papel (R16) | listo |
| R17 | `GET` | `/rifador/rifas/{codigo}/desembolso` | Desembolso: línea, estado y comprobante (R17) | listo |
| A8 | `GET` | `/admin/entregas` | Cola de entregas (A8) | listo |
| A8 | `GET` | `/admin/entregas/reporte-premios` | Reporte «Premios por tiquete»: Pagado, Por pagar o Prescrito (A8, RQ-269) | listo |
| A8 | `GET` | `/admin/entregas/{codigo}` | Detalle de la entrega de una rifa (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/cierre` | Cerrar la entrega (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/correccion` | Pedir corrección del acta (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/incumplimiento` | Abrir caso de incumplimiento (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/pausa` | Pausar la entrega por fraude o corrección (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/reanudacion` | Reanudar la entrega (A8) | listo |
| C13 | `POST` | `/admin/entregas/{codigo}/verificacion/decision` | Decidir la revisión manual del ganador (C13) | listo |
| A6 | `GET` | `/admin/rifas/{codigo}/ganador-no-vendido` | Estado de la regla «ganador no vendido» (A6) | listo |
| A6 | `POST` | `/admin/rifas/{codigo}/ganador-no-vendido/resolucion` | Decidir qué pasa si el ganador no se vendió (A6) | listo |
| A7 | `GET` | `/admin/finanzas/resumen` | Encabezado de finanzas: pendientes, corte y conteos (A7) | listo |
| A7 | `GET` | `/admin/finanzas/desembolsos` | Desembolsos por segmento (A7) | listo |
| A7 | `GET` | `/admin/finanzas/desembolsos/{codigo}` | Detalle del desembolso de una rifa (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/solicitud` | Pedir el desembolso (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/aprobacion` | Aprobar el desembolso: 1 de 1, 1 de 2 o 2 de 2 (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/retencion` | Retener el desembolso (A7) | listo |
| A7 | `DELETE` | `/admin/finanzas/desembolsos/{codigo}/retencion` | Liberar el desembolso (A7, «Deshacer») | listo |
| A7 | `POST` | `/admin/finanzas/cortes` | Leer el corte de la pasarela (A7) | listo |
| A7 | `GET` | `/admin/finanzas/conciliacion` | Conciliación por rifa (A7) | listo |
| A7 | `GET` | `/admin/finanzas/conciliacion/{codigo}` | Conciliación de una rifa con sus partidas (A7) | listo |
| A7 | `POST` | `/admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}` | Resolver una partida: explicacion, devolucion, anulacion o caso (A7) | listo |
| A7 | `POST` | `/admin/finanzas/conciliacion/{codigo}/cierre` | Conciliar la rifa (A7) | listo |
| A7 | `GET` | `/admin/finanzas/devoluciones` | Devoluciones (A7) | listo |
| A7 | `POST` | `/admin/finanzas/devoluciones` | Pedir una devolución (A7) | listo |
| A7 | `GET` | `/admin/finanzas/devoluciones/{codigo}` | Detalle de una devolución (A7) | listo |
| A7 | `POST` | `/admin/finanzas/devoluciones/{codigo}/aprobacion` | Aprobar la devolución: 1 de 2 o 2 de 2 (A7) | listo |
| A7 | `POST` | `/admin/finanzas/devoluciones/{codigo}/retencion` | Retener una devolución (A7) | listo |
| A7 | `DELETE` | `/admin/finanzas/devoluciones/{codigo}/retencion` | Liberar una devolución (A7) | listo |
| A7 | `POST` | `/admin/finanzas/devoluciones/{codigo}/reintento` | Reintentar una devolución que falló (A7) | listo |
| A7 | `GET` | `/admin/finanzas/contracargos` | Contracargos (A7) | listo |
| A7 | `GET` | `/admin/finanzas/contracargos/{codigo}` | Detalle de un contracargo (A7) | listo |
| A7 | `POST` | `/admin/finanzas/contracargos/{codigo}/respuesta` | Responder con evidencia (A7) | listo |
| A7 | `POST` | `/admin/finanzas/contracargos/{codigo}/aceptacion` | Aceptar el contracargo y anular el boleto (A7) | listo |
| A7 | `GET` | `/admin/finanzas/libro` | Saldos del libro y si cuadra (A7, A12) | listo |
| Avisos | `POST` | `/dinero/avisos/banco` | Aviso firmado del banco: resultado de una transferencia (idempotente) | listo |
| Avisos | `POST` | `/dinero/avisos/pasarela` | Aviso firmado de la pasarela: devoluciones y contracargos (idempotente) | listo |
| Ensayo | `POST` | `/ensayo/banco/{codigo}/resultado` | Banco simulado: resultado de la transferencia de un desembolso | listo |
| Ensayo | `POST` | `/ensayo/pasarela/devoluciones/{codigo}/resultado` | Pasarela simulada: resultado de cada pago de una devolución | listo |
| Ensayo | `POST` | `/ensayo/pasarela/contracargos` | Pasarela simulada: llega un contracargo | listo |
| Ensayo | `POST` | `/ensayo/pasarela/contracargos/{codigo}/resultado` | Pasarela simulada: el banco decide el contracargo | listo |
| Ensayo | `POST` | `/ensayo/pasarela/corte` | Pasarela simulada: arma el corte del día (con cobros duplicados si se piden) | listo |
| Piloto | `GET` | `/piloto/consentimiento` | Texto vigente de la autorización (borrador) | listo |
| Piloto | `POST` | `/piloto/consentimientos` | Aceptar la autorización antes de pedir el código | listo |
| Piloto | `GET` | `/cuenta/consentimientos` | Mis autorizaciones | listo |
| Piloto | `POST` | `/cuenta/consentimientos/retiro` | Retirar mi autorización | listo |
| A11 | `GET` | `/admin/piloto/invitados` | Invitados del piloto | listo |
| A11 | `POST` | `/admin/piloto/invitados` | Invitar | listo |
| A11 | `POST` | `/admin/piloto/invitados/retiro` | Retirar del piloto | listo |
| A11 | `GET` | `/admin/piloto/envios` | Correos de hoy frente al tope | listo |
| A11 | `POST` | `/admin/piloto/consentimientos/consulta` | Autorizaciones de un correo | listo |
| C16 | `GET` | `/cuenta/reclamos/tipos` | Tipos de reclamo y plazo | listo |
| C16 | `POST` | `/cuenta/reclamos` | Abrir un reclamo | listo |
| C16 | `GET` | `/cuenta/reclamos` | Mis reclamos | listo |
| C16 | `GET` | `/cuenta/reclamos/{numero}` | Detalle con respuestas | listo |
| C16 | `POST` | `/cuenta/reclamos/{numero}/mensajes` | Agregar información | listo |
| C16 | `POST` | `/cuenta/reclamos/{numero}/cierre` | Cerrar mi reclamo | listo |
| R18 | `GET` | `/rifador/soporte/tipos` | Tipos de caso y plazo | listo |
| R18 | `POST` | `/rifador/soporte` | Escribir a soporte | listo |
| R18 | `GET` | `/rifador/soporte` | Mis casos de soporte | listo |
| R18 | `GET` | `/rifador/soporte/{numero}` | Detalle con respuestas | listo |
| R18 | `POST` | `/rifador/soporte/{numero}/mensajes` | Agregar información | listo |
| R18 | `POST` | `/rifador/soporte/{numero}/cierre` | Cerrar mi caso | listo |
| A9 | `GET` | `/admin/casos/resumen` | Conteos de la pantalla | listo |
| A9 | `GET` | `/admin/casos` | Cola por pestaña | listo |
| A9 | `GET` | `/admin/casos/{codigo}` | Detalle de un caso o una alerta | listo |
| A9 | `POST` | `/admin/casos` | Abrir un caso desde el panel | listo |
| A9 | `POST` | `/admin/casos/{codigo}/asignacion` | Tomar o reasignar | listo |
| A9 | `POST` | `/admin/casos/{codigo}/mensajes` | Responder o nota interna | listo |
| A9 | `POST` | `/admin/casos/{codigo}/escalamiento` | Escalar con motivo | listo |
| A9 | `POST` | `/admin/casos/{codigo}/resolucion` | Resolver o cerrar sin acción | listo |
| A9 | `POST` | `/admin/casos/{codigo}/decision` | Decidir una alerta | listo |
| A9 | `POST` | `/admin/fraude/evaluaciones` | Correr las reglas de fraude | listo |
| A9 | `GET` | `/admin/bloqueos` | Cuentas bloqueadas | listo |
| A9 | `POST` | `/admin/usuarios/{codigo}/bloqueo` | Bloquear una cuenta | listo |
| A9 | `POST` | `/admin/usuarios/{codigo}/bloqueo/levantamiento` | Levantar un bloqueo | listo |
| A11 | `GET` | `/admin/configuracion` | Toda la configuración | listo |
| A11 | `POST` | `/admin/configuracion/cambios` | Pedir un cambio (doble aprobación) | listo |
| A11 | `GET` | `/admin/configuracion/historial` | Historial de cambios | listo |
| A12 | `GET` | `/fiscalizacion/resumen` | Encabezado | listo |
| A12 | `GET` | `/fiscalizacion/rifas` | Pestaña Rifas | listo |
| A12 | `GET` | `/fiscalizacion/ventas` | Pestaña Ventas | listo |
| A12 | `GET` | `/fiscalizacion/resultados` | Pestaña Resultados | listo |
| A12 | `GET` | `/fiscalizacion/derechos` | Pestaña Derechos | listo |
| A12 | `GET` | `/fiscalizacion/rifas/{codigo}` | Ficha de una rifa | listo |
| A12 | `GET` | `/fiscalizacion/rifas/{codigo}/acta.pdf` | Acta del resultado | listo |
| A12 | `POST` | `/fiscalizacion/exportaciones` | Exportar un reporte (PDF o CSV) | listo |
| A12 | `GET` | `/fiscalizacion/exportaciones` | Exportaciones hechas | listo |
| C17 | `GET` | `/descubrir` | Feed de videos «Para ti» o «Siguiendo», por cursor | listo |
| C17 | `GET` | `/videos/{codigo}` | Un video público | listo |
| C17 | `GET` | `/videos/{codigo}/contenido` | Archivo del video (Range) | listo |
| C17 | `GET` | `/videos/{codigo}/portada` | Portada del video | listo |
| C17 | `POST` | `/videos/{codigo}/vistas` | Vista idempotente | listo |
| C17 | `PUT` | `/videos/{codigo}/guardado` | Guardar | listo |
| C17 | `DELETE` | `/videos/{codigo}/guardado` | Quitar de guardados | listo |
| C17 | `POST` | `/videos/{codigo}/compartidos` | Compartir | listo |
| C17 | `PUT` | `/videos/{codigo}/no-me-interesa` | No me interesa | listo |
| C17 | `GET` | `/cuenta/guardados` | Mis guardados | listo |
| C18 | `GET` | `/descubrir/intereses` | Opciones de intereses (se guardan con PATCH /usuarios/yo) | listo |
| C19 | `GET` | `/rifadores/{codigo}/perfil` | Perfil del rifador | listo |
| C19 | `GET` | `/rifadores/{codigo}/rifas` | Rifas activas o pasadas | listo |
| C19 | `GET` | `/rifadores/{codigo}/videos` | Videos del rifador | listo |
| C19 | `GET` | `/rifadores/{codigo}/entregas` | Premios entregados | listo |
| C19 | `PUT` | `/seguimientos/{codigo}` | Seguir | listo |
| C19 | `DELETE` | `/seguimientos/{codigo}` | Dejar de seguir | listo |
| C20 | `GET` | `/rifas/{codigo}/preguntas` | Preguntas públicas | listo |
| C20 | `POST` | `/rifas/{codigo}/preguntas` | Preguntar | listo |
| C21 | `GET` | `/cuenta/perfil-social` | Mi perfil | listo |
| C21 | `PATCH` | `/cuenta/perfil-social` | Editar alias y foto | listo |
| C21 | `GET` | `/cuenta/perfil-social/vista-publica` | Ver cómo te ven | listo |
| C21 | `GET` | `/usuarios/{codigo}/seguidores` | Seguidores (solo el dueño) | listo |
| C21 | `GET` | `/usuarios/{codigo}/seguidos` | Seguidos (si lo muestra) | listo |
| C21 | `GET` | `/perfiles/{codigo}/foto` | Foto de perfil | listo |
| C22 | `GET` | `/compradores/{alias}` | Perfil de otro comprador | listo |
| C23 | `GET` | `/cuenta/privacidad` | Mi privacidad | listo |
| C23 | `PUT` | `/cuenta/privacidad` | Guardar privacidad | listo |
| C23 | `GET` | `/cuenta/bloqueos` | Bloqueados | listo |
| C23 | `PUT` | `/bloqueos/{codigo}` | Bloquear | listo |
| C23 | `DELETE` | `/bloqueos/{codigo}` | Desbloquear | listo |
| R20 | `GET` | `/rifador/videos/reglas` | Reglas, límites y rifas en venta | listo |
| R20 | `POST` | `/rifador/videos/revision-previa` | Revisión previa automática | listo |
| R20 | `POST` | `/rifador/videos` | Enviar a revisión | listo |
| R21 | `GET` | `/rifador/videos` | Mis videos | listo |
| R21 | `GET` | `/rifador/videos/{codigo}` | Detalle de mi video | listo |
| R21 | `POST` | `/rifador/videos/{codigo}/retiro` | Retirar o cancelar envío | listo |
| R26 | `GET` | `/rifador/preguntas` | Preguntas de mis rifas | listo |
| R26 | `PUT` | `/rifador/preguntas/{codigo}/respuesta` | Responder o editar | listo |
| R26 | `POST` | `/rifador/preguntas/{codigo}/ocultamiento` | Ocultar una pregunta | listo |
| A13 | `GET` | `/admin/videos` | Cola de moderación | listo |
| A13 | `GET` | `/admin/videos/{codigo}` | Detalle | listo |
| A13 | `POST` | `/admin/videos/{codigo}/toma` | Tomar | listo |
| A13 | `DELETE` | `/admin/videos/{codigo}/toma` | Soltar | listo |
| A13 | `POST` | `/admin/videos/{codigo}/aprobacion` | Aprobar y publicar | listo |
| A13 | `POST` | `/admin/videos/{codigo}/aprobacion/deshacer` | Deshacer la aprobación | listo |
| A13 | `POST` | `/admin/videos/{codigo}/rechazo` | Rechazar con motivo | listo |
| A13 | `POST` | `/admin/videos/{codigo}/retiro` | Retirar por moderación | listo |
| A13 | `GET` | `/admin/rifas/{codigo}/territorio` | Territorio autorizado | listo |
| A13 | `PUT` | `/admin/rifas/{codigo}/territorio` | Registrar territorio | listo |
| A14 | `POST` | `/admin/preguntas/{codigo}/ocultamiento` | Ocultar pregunta | listo |
| A14 | `DELETE` | `/admin/preguntas/{codigo}/ocultamiento` | Mostrar pregunta | listo |
| C24 | `GET` | `/mensajes/bandeja` | Bandeja con filtros, búsqueda y no leídos | listo |
| C24 | `GET` | `/mensajes/contador` | No leídos para la barra de pestañas | listo |
| C25 | `POST` | `/conversaciones` | Abrir un chat uno a uno (con la rifa a la vista) | listo |
| C25 | `GET` | `/conversaciones/{ident}` | Encabezado, tarjeta de la rifa y si puedes escribir | listo |
| C25 | `GET` | `/conversaciones/{ident}/mensajes` | Mensajes con cursor | listo |
| C25 | `POST` | `/conversaciones/{ident}/mensajes` | Enviar (filtro de contacto y pago) | listo |
| C25 | `POST` | `/mensajes/revision` | Aviso antes de enviar | listo |
| C25 | `POST` | `/conversaciones/{ident}/lectura` | Leído | listo |
| C24 | `PATCH` | `/conversaciones/{ident}/ajustes` | Silenciar, archivar, no leída | listo |
| C25 | `GET` | `/mensajes/novedades` | Respaldo por consulta del tiempo real | listo |
| C25 | `GET` | `/mensajes/eventos` | Tiempo real por SSE | listo |
| C25 | `WS` | `/mensajes/tiempo-real` | Tiempo real por WebSocket | listo |
| C25 | `GET` | `/mensajes/adjuntos/{referencia}` | Foto de un mensaje | listo |
| R25 | `GET` | `/grupos` | Mis grupos | listo |
| C27 | `POST` | `/grupos` | Crear un grupo | listo |
| C26 | `GET` | `/grupos/{ident}` | Detalle del grupo | listo |
| C26 | `PATCH` | `/grupos/{ident}` | Editar el grupo | listo |
| C26 | `GET` | `/grupos/{ident}/miembros` | Miembros | listo |
| C26 | `GET` | `/grupos/{ident}/rifas` | Rifas compartidas | listo |
| C26 | `POST` | `/grupos/{ident}/rifas` | Compartir una rifa | listo |
| C26 | `POST` | `/grupos/{ident}/invitaciones` | Invitar | listo |
| C26 | `GET` | `/grupos/invitaciones` | Mis invitaciones | listo |
| C26 | `GET` | `/grupos/enlace/{codigo}` | Vista previa del enlace | listo |
| C26 | `POST` | `/grupos/{ident}/union` | Entrar al grupo | listo |
| C26 | `POST` | `/grupos/{ident}/invitacion/rechazo` | Rechazar la invitación | listo |
| C27 | `POST` | `/grupos/{ident}/enlace` | Otro enlace | listo |
| C26 | `DELETE` | `/grupos/{ident}/miembros/{miembro}` | Quitar del grupo | listo |
| C26 | `PATCH` | `/grupos/{ident}/miembros/{miembro}` | Nombrar administrador | listo |
| C26 | `POST` | `/grupos/{ident}/salida` | Salir del grupo | listo |
| C28 | `GET` | `/rifas/{codigo}/canal` | Canal de la rifa | listo |
| R24 | `POST` | `/rifador/rifas/{codigo}/canal/novedades` | Publicar una novedad | listo |
| R24 | `DELETE` | `/rifador/rifas/{codigo}/canal/novedades/{mensaje_id}` | Borrar una novedad | listo |
| C29 | `GET` | `/reportes/motivos` | Motivos para reportar | listo |
| C29 | `GET` | `/reportes/estado` | Ya reportado | listo |
| C29 | `POST` | `/reportes` | Reportar | listo |
| C16 | `GET` | `/cuenta/sanciones` | Mis sanciones | listo |
| C16 | `POST` | `/cuenta/sanciones/{codigo}/apelacion` | Apelar | listo |
| A14 | `GET` | `/admin/reportes` | Cola de reportes | listo |
| A14 | `GET` | `/admin/reportes/{codigo}` | Detalle del reporte | listo |
| A14 | `GET` | `/admin/reportes/{codigo}/conversacion` | Conversación completa | listo |
| A14 | `POST` | `/admin/reportes/{codigo}/toma` | Tomar | listo |
| A14 | `DELETE` | `/admin/reportes/{codigo}/toma` | Soltar | listo |
| A14 | `POST` | `/admin/reportes/{codigo}/sancion` | Sancionar | listo |
| A14 | `POST` | `/admin/reportes/{codigo}/descarte` | Descartar | listo |
| A14 | `POST` | `/admin/reportes/{codigo}/reclamo` | Pasar a Reclamos y fraude | listo |
| A15 | `GET` | `/admin/sanciones` | Cola de sanciones | listo |
| A15 | `GET` | `/admin/sanciones/{codigo}` | Detalle de sanción o apelación | listo |
| A15 | `POST` | `/admin/sanciones/{codigo}/levantamiento` | Levantar | listo |
| A15 | `POST` | `/admin/sanciones/{codigo}/segunda-aprobacion` | Segunda aprobación | listo |
| A15 | `POST` | `/admin/sanciones/{codigo}/rechazo` | Rechazar la expulsión pedida | listo |
| A15 | `POST` | `/admin/apelaciones/{codigo}/confirmacion` | Confirmar la sanción apelada | listo |
| A15 | `POST` | `/admin/apelaciones/{codigo}/levantamiento` | Levantar la sanción apelada | listo |
| A15 | `POST` | `/admin/apelaciones/{codigo}/cambio` | Cambiar la sanción apelada | listo |
| C30 | `GET` | `/asistente/presentacion` | Presentación fija y chips de inicio | listo |
| C30 | `POST` | `/asistente/conversaciones` | Conversación nueva | listo |
| C30 | `GET` | `/asistente/conversaciones` | Tus conversaciones | listo |
| C30 | `GET` | `/asistente/conversaciones/{conversacion_id}` | Hilo | listo |
| R27 | `DELETE` | `/asistente/conversaciones/{conversacion_id}` | Borrar conversación | listo |
| C30 | `POST` | `/asistente/conversaciones/{conversacion_id}/mensajes` | Preguntar (JSON o SSE) | listo |
| C30 | `POST` | `/asistente/mensajes/{mensaje_id}/reporte` | Reportar una respuesta | listo |
| C30 | `POST` | `/asistente/mensajes/{mensaje_id}/valoracion` | Me sirvió / no me sirvió | listo |
| C30 | `POST` | `/asistente/pausa` | Sí, por hoy no | listo |
| C31 | `GET` | `/asistente/acciones/{accion_id}` | Estado de una propuesta | listo |
| C31 | `POST` | `/asistente/acciones/{accion_id}/confirmacion` | Sí, reservar / Sí, cambiar | listo |
| C31 | `POST` | `/asistente/acciones/{accion_id}/cancelacion` | Cambiar número / Cancelar | listo |
| R27 | `POST` | `/asistente/acciones/{accion_id}/deshacer` | Deshacer la descripción | listo |
| R23 | `POST` | `/asistente/sugerencias-respuesta` | Respuestas sugeridas | listo |
| R28 | `POST` | `/asistente/respuestas-automaticas/reporte` | Reportar una respuesta automática | listo |
| R28 | `GET` | `/rifador/respuestas-automaticas` | Rifas en venta con automáticas | listo |
| R28 | `GET` | `/rifador/rifas/{codigo}/respuestas-automaticas` | Configuración por rifa | listo |
| R28 | `PUT` | `/rifador/rifas/{codigo}/respuestas-automaticas` | Guardar configuración | listo |
| R28 | `GET` | `/rifador/rifas/{codigo}/respuestas-automaticas/registro` | Registro de lo respondido | listo |
| Ensayo | `POST` | `/ensayo/asistente/mensaje-comprador` | Sustituto de la mensajería | listo |
| A16 | `GET` | `/admin/asistente/casos` | Cola | listo |
| A16 | `GET` | `/admin/asistente/casos/{codigo}` | Detalle | listo |
| A16 | `POST` | `/admin/asistente/casos/{codigo}/toma` | Tomar | listo |
| A16 | `POST` | `/admin/asistente/casos/{codigo}/correccion` | Guardar corrección | listo |
| A16 | `POST` | `/admin/asistente/casos/{codigo}/escalamiento` | Escalar | listo |
| A16 | `POST` | `/admin/asistente/casos/{codigo}/cierre` | Sin cambios | listo |
| A16 | `GET` | `/admin/asistente/consumo` | Consumo por usuario | listo |
| A16 | `PUT` | `/admin/asistente/consumo/{usuario_id}/limite` | Cambiar límite | listo |
| A4 | `GET` | `/admin/asistente/riesgo/rifas` | Señal de riesgo (lote) | listo |
| A4 | `GET` | `/admin/asistente/riesgo/rifas/{codigo}` | Señal de riesgo de una rifa | listo |
| A13 | `POST` | `/admin/asistente/riesgo/contenido` | Revisión previa de un video | listo |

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
