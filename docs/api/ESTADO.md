# Contrato de la API de Clover · estado

Generado por `backend/scripts/exportar_contrato.py`. El OpenAPI completo de lo implementado está en
[openapi.json](openapi.json); con la API corriendo también en `http://127.0.0.1:8000/docs`.

**717 de 717 endpoints del alcance están listos.** «listo» = existe en la API y lo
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
| A3 | `GET` | `/admin/certificados` | Certificados de empresa nuevos por revisar (paginado) | listo |
| A3 | `POST` | `/admin/certificados/{renovacion_id}/decision` | Aprobar o devolver un certificado | listo |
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
| R14 | `GET` | `/rifador/rifas/{codigo}/numeros/{numero}` | Un número y el alias de quien lo compró | listo |
| R7–R12 | `DELETE` | `/rifador/rifas/{codigo}` | Descartar un borrador | listo |
| R18 | `GET` | `/rifador/historial` | Rifas anteriores (paginado) | listo |
| C16 · R18 | `GET` | `/ayuda/preguntas` | Preguntas frecuentes de cada app | listo |
| R18 | `GET` | `/rifador/documentos` | Documentos y su estado | listo |
| R18 | `POST` | `/rifador/documentos/certificado` | Mandar un certificado nuevo | listo |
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
| R2 | `POST` | `/rifador/registro/validacion` | Revisar los datos antes de pedir el código de registro | listo |
| R3 · R4 | `POST` | `/rifador/verificacion/videollamada` | Pedir la verificación por videollamada | listo |
| R5 | `POST` | `/rifador/cuenta-bancaria/codigo` | Código que autoriza la cuenta bancaria | listo |
| R5 | `POST` | `/rifador/cuenta-bancaria/recordatorio` | «Lo hago después»: enlace y recordatorios | listo |
| A3 | `GET` | `/admin/videollamadas` | Videollamadas de verificación (paginado) | listo |
| A3 | `PUT` | `/admin/videollamadas/{videollamada_id}/agenda` | Agendar o cambiar la hora | listo |
| A3 | `POST` | `/admin/videollamadas/{videollamada_id}/resultado` | Aprobada, rechazada o no asistió | listo |
| Todas | `GET` | `/idiomas` | Idiomas de Clover | listo |
| Todas | `GET` | `/paises` | Países, su moneda y su hora | listo |
| A11 | `GET` | `/admin/configuracion/paises` | Países con su autoridad | listo |
| C16 | `GET` | `/textos-legales/{clave}` | Texto legal por idioma, con su versión | listo |
| C16 | `GET` | `/usuarios/yo/textos-legales` | Qué versión acepté y cuál me falta | listo |
| C16 | `POST` | `/usuarios/yo/textos-legales` | Aceptar la versión vigente | listo |
| C12 | `GET` | `/premios` | Mis premios por reclamar o entregados (C12) | listo |
| C12 | `GET` | `/premios/{boleto_id}` | Premio con sus tres pasos, plazo y entrega (C12–C14) | listo |
| C13 | `POST` | `/premios/{boleto_id}/verificacion` | Enviar la verificación de identidad del ganador (C13) | listo |
| C14 | `POST` | `/premios/{boleto_id}/entrega/aceptacion` | Aceptar la propuesta de entrega del rifador (C14) | listo |
| C14 | `POST` | `/premios/{boleto_id}/entrega/contrapropuesta` | Proponer fecha y franja, primero o en respuesta al rifador (C14) | listo |
| C12 | `POST` | `/premios/{boleto_id}/codigo` | Generar un código de verificación nuevo; se muestra una sola vez (C12, A-18) | listo |
| C14 | `PUT` | `/premios/{boleto_id}/declaracion` | Subir la declaración jurada firmada (C14) | listo |
| C14 | `POST` | `/premios/{boleto_id}/recibido` | Confirmar que recibió el premio (C14, irreversible) | listo |
| R16 | `GET` | `/rifador/rifas/{codigo}/entrega` | Entrega del premio (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/propuesta` | Proponer fecha, hora y lugar (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/aceptacion` | Aceptar la contrapropuesta del ganador (R16) | listo |
| R16 | `POST` | `/rifador/rifas/{codigo}/entrega/acta` | Registrar la entrega con el acta (R16) | listo |
| R16 | `PUT` | `/rifador/rifas/{codigo}/entrega/declaracion-ganador` | Subir la declaración del ganador firmada en papel (R16) | listo |
| R16 | `PUT` | `/rifador/rifas/{codigo}/entrega/vivienda/{paso}` | Papeles de una vivienda: tradición, cita, escritura, registro y certificado nuevo (R16) | listo |
| R17 | `GET` | `/rifador/rifas/{codigo}/desembolso` | Desembolso: línea, estado y comprobante (R17) | listo |
| A8 | `GET` | `/admin/entregas` | Cola de entregas (A8) | listo |
| A8 | `GET` | `/admin/entregas/reporte-premios` | Reporte «Premios por tiquete»: Pagado, Por pagar o Prescrito (A8, RQ-269) | listo |
| A8 | `GET` | `/admin/entregas/{codigo}` | Detalle de la entrega de una rifa (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/cierre` | Cerrar la entrega (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/correccion` | Pedir corrección del acta (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/incumplimiento` | Abrir caso de incumplimiento (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/mensajes` | Escribirle a quien rifa sobre esta entrega (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/prorroga` | Dar más plazo a una vivienda con la escritura radicada (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/pausa` | Pausar la entrega por fraude o corrección (A8) | listo |
| A8 | `POST` | `/admin/entregas/{codigo}/reanudacion` | Reanudar la entrega (A8) | listo |
| C13 | `POST` | `/admin/entregas/{codigo}/verificacion/decision` | Decidir la revisión manual del ganador (C13) | listo |
| A6 | `GET` | `/admin/rifas/{codigo}/ganador-no-vendido` | Estado de la regla «ganador no vendido» (A6) | listo |
| A6 | `POST` | `/admin/rifas/{codigo}/ganador-no-vendido/resolucion` | Decidir qué pasa si el ganador no se vendió (A6) | listo |
| A7 | `GET` | `/admin/finanzas/resumen` | Encabezado de finanzas: pendientes, corte y conteos (A7) | listo |
| A7 | `GET` | `/admin/finanzas/derechos` | Derechos de explotación, rifa por rifa: pagados, causados y por girar (A7) | listo |
| A7 | `POST` | `/admin/finanzas/derechos/{codigo}/giro` | Registrar el giro de derechos al operador: lo aprueba otra persona (A7) | listo |
| A7 | `GET` | `/admin/finanzas/comisiones` | Comisión de Clover, rifa por rifa (A7) | listo |
| A7 | `GET` | `/admin/finanzas/desembolsos` | Desembolsos por segmento (A7) | listo |
| A7 | `GET` | `/admin/finanzas/desembolsos/{codigo}` | Detalle del desembolso de una rifa (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/freno` | Frenar un pago que sale solo: pasa a una persona (A7) | listo |
| A7 | `GET` | `/admin/finanzas/pagos-solos` | Interruptor de los pagos solos (A7) | listo |
| A7 | `POST` | `/admin/finanzas/pagos-solos/apagado` | Apagar los pagos solos: inmediato, una persona. Encender: dos, por parámetro (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/solicitud` | Pedir el desembolso (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/aprobacion` | Aprobar el desembolso: 1 de 1, 1 de 2 o 2 de 2 (A7) | listo |
| A7 | `POST` | `/admin/finanzas/desembolsos/{codigo}/retencion` | Retener el desembolso (A7) | listo |
| A7 | `DELETE` | `/admin/finanzas/desembolsos/{codigo}/retencion` | Liberar el desembolso (A7, «Deshacer») | listo |
| A7 | `GET` | `/admin/finanzas/cortes` | Cortes de la pasarela ya leídos (A7) | listo |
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
| A6 | `GET` | `/admin/finanzas/pagos-por-revisar` | Pagos que la pasarela no confirmó y debe mirar una persona | listo |
| A6 | `GET` | `/admin/finanzas/deudas-rifadores` | Saldos a cargo de rifadores, que se descuentan de su próximo pago | listo |
| A7 | `GET` | `/admin/finanzas/contracargos` | Contracargos (A7) | listo |
| A7 | `GET` | `/admin/finanzas/contracargos/{codigo}` | Detalle de un contracargo (A7) | listo |
| A7 | `POST` | `/admin/finanzas/contracargos/{codigo}/respuesta` | Responder con evidencia (A7) | listo |
| A7 | `POST` | `/admin/finanzas/contracargos/{codigo}/aceptacion` | Aceptar el contracargo y anular el boleto (A7) | listo |
| A6 | `POST` | `/admin/finanzas/contracargos/{codigo}/revision` | Dejar constancia de que una persona revisó lo marcado | listo |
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
| A11 | `GET` | `/admin/ventas/suspension` | Si las ventas están suspendidas, quién y por qué | listo |
| A11 | `POST` | `/admin/ventas/suspension` | Suspender todas las ventas | listo |
| A11 | `DELETE` | `/admin/ventas/suspension` | Pedir que se reanuden (doble aprobación) | listo |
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
| C17 | `POST` | `/videos/vistas` | Varias vistas en una petición | listo |
| C17 | `PUT` | `/videos/{codigo}/guardado` | Guardar | listo |
| C17 | `DELETE` | `/videos/{codigo}/guardado` | Quitar de guardados | listo |
| C17 | `POST` | `/videos/{codigo}/compartidos` | Compartir | listo |
| C17 | `PUT` | `/videos/{codigo}/no-me-interesa` | No me interesa | listo |
| C17 | `GET` | `/cuenta/guardados` | Mis guardados | listo |
| C18 | `GET` | `/descubrir/intereses` | Opciones de intereses (se guardan con PATCH /usuarios/yo) | listo |
| C17 | `GET` | `/videos/{codigo}/por-que` | Por qué veo esto | listo |
| C18 | `GET` | `/cuenta/gustos` | Lo que te gusta | listo |
| C18 | `PATCH` | `/cuenta/gustos` | Aprender de lo que hago y qué más me muestran | listo |
| C18 | `DELETE` | `/cuenta/gustos` | Borrar lo aprendido | listo |
| C18 | `PUT` | `/cuenta/gustos/categorias/{categoria}` | Mostrarme más, menos o nunca | listo |
| C18 | `DELETE` | `/cuenta/gustos/detalles/{tipo}/{codigo}` | Quitar un producto o una marca aprendidos | listo |
| C17 | `POST` | `/cuenta/gustos/propuestas/{categoria}` | Contestar si quiere ver más de un tema | listo |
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
| C19 | `GET` | `/rifas/{codigo}/portada` | Primera foto del premio, sin sesión | listo |
| C3 | `GET` | `/rifas/{codigo}/fotos/{n}` | Cada foto de la rifa, sin sesión | listo |
| C2 | `GET` | `/rifas/{codigo}/video` | El video del premio, sin sesión (Range) | listo |
| C2 | `GET` | `/rifas/{codigo}/video/portada` | Portada del video del premio, sin sesión | listo |
| C3 | `GET` | `/rifas/{codigo}/premios/{orden}/fotos/{n}` | Cada foto de un premio del combo, sin sesión | listo |
| C21 | `GET` | `/cuenta/amigos` | Mis amigos | listo |
| C22 | `GET` | `/comunidad` | Tu gente en Clover | listo |
| C22 | `GET` | `/comunidad/busqueda` | Buscar un alias o un grupo | listo |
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
| R26 | `DELETE` | `/rifador/preguntas/{codigo}/ocultamiento` | Deshacer: volver a mostrarla | listo |
| A13 | `GET` | `/admin/personas/{codigo}/foto` | Foto de perfil de una persona | listo |
| A4 | `GET` | `/admin/rifas/{codigo}/portada` | Portada de una rifa, para el equipo | listo |
| A13 | `GET` | `/admin/videos` | Cola de moderación | listo |
| A13 | `GET` | `/admin/videos/{codigo}` | Detalle | listo |
| A13 | `POST` | `/admin/videos/{codigo}/toma` | Tomar | listo |
| A13 | `DELETE` | `/admin/videos/{codigo}/toma` | Soltar | listo |
| A13 | `POST` | `/admin/videos/{codigo}/aprobacion` | Aprobar y publicar | listo |
| A13 | `POST` | `/admin/videos/{codigo}/aprobacion/deshacer` | Deshacer la aprobación | listo |
| A13 | `POST` | `/admin/videos/{codigo}/rechazo` | Rechazar con motivo | listo |
| A13 | `POST` | `/admin/videos/{codigo}/retiro` | Retirar por moderación | listo |
| A13 | `GET` | `/admin/descubrir` | Cómo ordena Descubrir | listo |
| A13 | `POST` | `/admin/descubrir/pesos` | Pedir el cambio de los pesos | listo |
| A13 | `POST` | `/admin/descubrir/prueba` | Pedir que se prueben otros pesos con una parte | listo |
| A13 | `POST` | `/admin/descubrir/prueba/fin` | Terminar la prueba en curso | listo |
| A13 | `POST` | `/admin/descubrir/ejemplo` | Lo que vería una persona de ejemplo | listo |
| A13 | `GET` | `/admin/videos/{codigo}/premios` | Premios que salen en el video | listo |
| A13 | `PUT` | `/admin/videos/{codigo}/premios` | Confirmar o corregir los premios | listo |
| A13 | `GET` | `/admin/rifas/{codigo}/territorio` | Territorio autorizado | listo |
| A13 | `PUT` | `/admin/rifas/{codigo}/territorio` | Registrar territorio | listo |
| A14 | `POST` | `/admin/preguntas/{codigo}/ocultamiento` | Ocultar pregunta | listo |
| A14 | `DELETE` | `/admin/preguntas/{codigo}/ocultamiento` | Mostrar pregunta | listo |
| C24 | `GET` | `/mensajes/bandeja` | Bandeja con filtros, búsqueda y no leídos | listo |
| C24 | `GET` | `/mensajes/contador` | No leídos para la barra de pestañas | listo |
| C25 | `POST` | `/conversaciones` | Abrir un chat uno a uno (con la rifa a la vista) | listo |
| C25 | `GET` | `/conversaciones/{ident}` | Encabezado, tarjeta de la rifa y si puedes escribir | listo |
| R23 | `GET` | `/conversaciones/{ident}/comprador` | Quien me escribe, visto por el rifador | listo |
| C25 | `GET` | `/conversaciones/{ident}/mensajes` | Mensajes con cursor | listo |
| C25 | `POST` | `/conversaciones/{ident}/mensajes` | Enviar (filtro de contacto y pago) | listo |
| C25 | `POST` | `/mensajes/revision` | Aviso antes de enviar | listo |
| C25 | `POST` | `/conversaciones/{ident}/lectura` | Leído | listo |
| C24 | `PATCH` | `/conversaciones/{ident}/ajustes` | Silenciar, archivar, no leída | listo |
| C25 | `GET` | `/mensajes/novedades` | Respaldo por consulta del tiempo real | listo |
| C25 | `GET` | `/mensajes/eventos` | Tiempo real por SSE | listo |
| C25 | `WS` | `/mensajes/tiempo-real` | Tiempo real por WebSocket | listo |
| C25 | `GET` | `/mensajes/adjuntos/{referencia}` | Foto de un mensaje | listo |
| C24 | `GET` | `/mensajes/solicitudes` | Solicitudes de mensaje | listo |
| C24 | `POST` | `/mensajes/solicitudes/{ident}/aceptacion` | Aceptar la solicitud | listo |
| C24 | `POST` | `/mensajes/solicitudes/{ident}/rechazo` | Rechazar la solicitud | listo |
| C24 | `POST` | `/mensajes/solicitudes/{ident}/bloqueo` | Rechazar y bloquear | listo |
| R25 | `GET` | `/grupos` | Mis grupos | listo |
| C26 | `GET` | `/grupos/publicos` | Buscar grupos públicos | listo |
| C22 | `GET` | `/grupos/para-invitar` | Mis grupos para invitar a alguien | listo |
| C26 | `GET` | `/grupos/{ident}/solicitudes` | Quién pide entrar | listo |
| C26 | `POST` | `/grupos/{ident}/solicitudes/{persona}/aceptacion` | Aceptar a quien pide entrar | listo |
| C26 | `POST` | `/grupos/{ident}/solicitudes/{persona}/rechazo` | No aceptar a quien pide entrar | listo |
| C26 | `DELETE` | `/grupos/{ident}/solicitud` | Retirar mi solicitud | listo |
| C26 | `GET` | `/grupos/{ident}/invitables` | A quién puedo invitar | listo |
| C26 | `GET` | `/grupos/{ident}/foto` | Foto del grupo | listo |
| R25 | `POST` | `/grupos/{ident}/cierre` | Cerrar el grupo | listo |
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
| R25 | `DELETE` | `/grupos/{ident}/enlace` | Revocar el enlace | listo |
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
| A14 | `GET` | `/admin/fotos` | Fotos por revisar | listo |
| A14 | `POST` | `/admin/fotos/{codigo}/decision` | Publicar o rechazar una foto | listo |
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
| R26 | `POST` | `/asistente/preguntas/{codigo}/sugerencia` | Respuesta sugerida a una pregunta pública | listo |
| R28 | `POST` | `/asistente/respuestas-automaticas/reporte` | Reportar una respuesta automática | listo |
| R28 | `GET` | `/rifador/respuestas-automaticas` | Rifas en venta con automáticas | listo |
| R28 | `GET` | `/rifador/respuestas-automaticas/registro` | Registro de todas mis rifas | listo |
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
| C6 | `GET` | `/pagos/{referencia}/documentos` | Qué se puede descargar de un pago (C6) | listo |
| C6 | `GET` | `/pagos/{referencia}/comprobante.pdf` | Comprobante de compra (C6) | listo |
| C6 | `GET` | `/pagos/{referencia}/boletos.pdf` | Todos los boletos de una compra (C6, C8) | listo |
| C6 | `GET` | `/pagos/{referencia}/devolucion.pdf` | Comprobante de devolución (C6) | listo |
| C14 | `GET` | `/premios/{boleto_id}/documentos` | Qué se puede descargar del premio (C14) | listo |
| C14 | `GET` | `/premios/{boleto_id}/acta.pdf` | Acta de entrega del premio (C14) | listo |
| C14 | `GET` | `/premios/{boleto_id}/declaracion.pdf` | Declaración jurada, para imprimir y firmar (C14) | listo |
| C16 | `GET` | `/cuenta/reclamos/{numero}/respuesta.pdf` | Respuesta a un reclamo (C16) | listo |
| C16 | `GET` | `/cuenta/autorizaciones.pdf` | Lo que la persona aceptó y cuándo (C16) | listo |
| C2 | `GET` | `/rifas/{codigo}/documentos` | Documentos públicos de una rifa (C2, C11) | listo |
| C2 | `GET` | `/rifas/{codigo}/reglamento.pdf` | Reglamento de una rifa publicada (C2) | listo |
| C11 | `GET` | `/rifas/{codigo}/acta-resultado.pdf` | Acta del resultado confirmado (C11) | listo |
| C16 | `GET` | `/legales/{cual}.pdf` | Términos, términos de rifadores y política de datos (C16) | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/documentos` | Qué se puede descargar de mi rifa (R14, R17) | listo |
| R11 | `GET` | `/rifador/rifas/{codigo}/reglamento.pdf` | Reglamento de mi rifa (R11) | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/afiche.pdf` | Afiche con QR (R14) | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/numeros-disponibles.pdf` | Números por vender (R14) | listo |
| R12 | `GET` | `/rifador/rifas/{codigo}/comprobante-publicacion.pdf` | Comprobante del pago para publicar (R12) | listo |
| R14 | `GET` | `/rifador/rifas/{codigo}/reporte-ventas.{formato}` | Reporte de ventas, con alias (R14) | listo |
| R15 | `GET` | `/rifador/rifas/{codigo}/reporte-previo.{formato}` | Reporte antes del sorteo, con alias (R15) | listo |
| R17 | `GET` | `/rifador/rifas/{codigo}/liquidacion.pdf` | Liquidación (R17) | listo |
| R16 | `GET` | `/rifador/rifas/{codigo}/acta-entrega.pdf` | Acta de entrega de un premio (R16) | listo |
| R17 | `GET` | `/rifador/rifas/{codigo}/transferencia.pdf` | Comprobante de transferencia (R17) | listo |
| R17 | `GET` | `/rifador/extracto` | Extracto de pagos: las mismas cifras del PDF (R17) | listo |
| R17 | `GET` | `/rifador/extracto.{formato}` | Extracto de pagos (R17) | listo |
| R18 | `GET` | `/rifador/soporte/{numero}/respuesta.pdf` | Respuesta a un caso de soporte (R18) | listo |
| A3 | `GET` | `/admin/rifas/{codigo}/documentos` | Documentos para la autoridad (A3, A5) | listo |
| A5 | `GET` | `/admin/rifas/{codigo}/solicitud-autorizacion.pdf` | Solicitud de autorización ante el operador (A5) | listo |
| A7 | `GET` | `/admin/rifas/{codigo}/derechos.pdf` | Comprobante de derechos de explotación (A7) | listo |
| A6 | `GET` | `/admin/rifas/{codigo}/reporte-previo-autoridad.{formato}` | Reporte antes del sorteo, con nombres y documento terminado en… (A6) | listo |
| A8 | `GET` | `/admin/rifas/{codigo}/acta-entrega.pdf` | Acta de entrega de un premio (A8, A12) | listo |
| A8 | `GET` | `/admin/rifas/{codigo}/declaracion.pdf` | Declaración jurada de quien ganó: el texto para firmar, no la copia firmada (A8, A12) | listo |
| A7 | `GET` | `/admin/finanzas/corte.{formato}` | Último corte de la pasarela, rifa por rifa (A7) | listo |
| A7 | `GET` | `/admin/finanzas/derechos.{formato}` | Reporte de derechos de explotación, con los filtros de la pantalla (A7) | listo |
| A7 | `GET` | `/admin/finanzas/comisiones.{formato}` | Reporte de la comisión de Clover, con los filtros de la pantalla (A7) | listo |
| A7 | `GET` | `/admin/finanzas/compradores.{formato}` | Quién ha comprado, con código y alias (A7). La autoridad no lo baja | listo |
| A7 | `GET` | `/admin/finanzas/conciliacion/{codigo}/partidas.{formato}` | Partidas de la conciliación de una rifa, con alias (A7) | listo |
| A11 | `GET` | `/admin/aprobaciones/{ident}/acta.pdf` | Acta de una decisión de dos personas (A11) | listo |
| C11 | `GET` | `/rifas/{codigo}/prueba-sorteo.{formato}` | Prueba del sorteo con número al azar, sola o con la lista de boletos (C11) | listo |
| C8 | `GET` | `/boletos/{boleto_id}/prueba-sello.pdf` | Prueba del sello (C8) | listo |
| C2 | `GET` | `/respaldos/{codigo}/documento.pdf` | Respaldo de entrega Clover, por su código (C2) | listo |
| A8 | `GET` | `/admin/respaldos/reporte.{formato}` | Todos los respaldos emitidos y lo que Clover ha pagado (A8) | listo |
| C2 | `GET` | `/regalos/{codigo}/documento.pdf` | Cómo se eligió un regalo (C2) | listo |
| C2 | `GET` | `/cuenta/control/constancia.pdf` | Constancia de tu autoexclusión | listo |
| C2 | `GET` | `/admin/juego/autoexclusiones/{codigo}/constancia.pdf` | La constancia, para mandársela a la persona que la pidió | listo |
| C2 | `GET` | `/admin/juego/informe.{formato}` | Informe de juego responsable: totales por mes, sin datos de nadie | listo |
| TC1 | `GET` | `/boletos/{boleto_id}/sello` | Sello público de mi boleto | listo |
| TC1 | `GET` | `/boletos/{boleto_id}/comprobante.pdf` | PDF de mi boleto con datos de verificación | listo |
| TC1 | `GET` | `/boletos/{boleto_id}/sello/prueba.ots` | Prueba .ots de mi boleto | listo |
| TC2 | `GET` | `/verificador/{codigo}/sello` | Verificar por código o QR | listo |
| TC2 | `POST` | `/verificador/pdf` | Verificar subiendo el PDF | listo |
| TC2 | `POST` | `/verificador/reportes` | Reportar un archivo que no coincide | listo |
| TC2 | `GET` | `/verificador/{codigo}/datos.json` | Datos de la huella | listo |
| TC2 | `GET` | `/verificador/{codigo}/prueba.ots` | Prueba .ots pública | listo |
| TC3 | `GET` | `/rifas/{codigo}/prueba-sorteo` | Prueba del sorteo y detalles técnicos | listo |
| TC3 | `GET` | `/rifas/{codigo}/lista-vendidos` | Lista de vendidos sellada | listo |
| TC3 | `GET` | `/rifas/{codigo}/lista-vendidos.json` | Datos de la lista sellada | listo |
| TC4 | `GET` | `/rifas/{codigo}/sorteo-en-vivo` | Página pública del sorteo | listo |
| TC4 | `POST` | `/rifas/{codigo}/sorteo-en-vivo/presencia` | El reproductor sigue abierto | listo |
| TA2 | `POST` | `/transmisiones/avisos/mux` | Avisos firmados de las señales de video | listo |
| TR1 | `GET` | `/rifador/rifas/{codigo}/tipo-sorteo` | Opciones de tipo de sorteo | listo |
| TR1 | `PUT` | `/rifador/rifas/{codigo}/tipo-sorteo` | Elegir tipo de sorteo | listo |
| TR2 | `GET` | `/rifador/rifas/{codigo}/dia-sorteo` | Día del sorteo | listo |
| TR2 | `POST` | `/rifador/rifas/{codigo}/reprogramaciones` | Pedir reprogramación | listo |
| TR3 | `GET` | `/rifador/rifas/{codigo}/sellos` | Sello de mis boletos | listo |
| TR3 | `GET` | `/rifador/rifas/{codigo}/sellos.csv` | Reporte de sellos | listo |
| TA1 | `GET` | `/admin/transparencia/sorteos` | Sorteos con número aleatorio | listo |
| TA1 | `GET` | `/admin/transparencia/avisos-autoridad` | Avisos a la autoridad, enviados y pendientes | listo |
| TA1 | `GET` | `/admin/transparencia/sorteos/{codigo}` | Conducir el sorteo | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/armado` | Persona 1 arma | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/confirmacion` | Persona 2 confirma | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/decisiones` | Proponer decisión | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion` | Aprobar decisión | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo` | Rechazar decisión | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/acta/firmas` | Firmar el acta | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/reprogramaciones` | Registrar reprogramación | listo |
| TA1 | `POST` | `/admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion` | Confirmarla | listo |
| TA2 | `GET` | `/admin/transparencia/transmisiones/{codigo}` | Transmisión | listo |
| TA2 | `PUT` | `/admin/transparencia/transmisiones/{codigo}/prueba` | Prueba en el canal alterno | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/senales` | Crear las señales de video | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/claves` | Servidor y clave de cada señal | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/inicio` | Salir al aire | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/senal` | Cambiar de señal | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/aviso` | Aviso en pantalla | listo |
| TA2 | `POST` | `/admin/transparencia/transmisiones/{codigo}/fin` | Terminar y guardar la grabación | listo |
| TA3 | `GET` | `/admin/transparencia/lotes` | Cola de sellado | listo |
| TA3 | `GET` | `/admin/transparencia/lotes/{codigo}` | Detalle del lote | listo |
| TA3 | `POST` | `/admin/transparencia/lotes/{codigo}/reintento` | Reintentar | listo |
| TA3 | `POST` | `/admin/transparencia/lotes/{codigo}/revision` | Marcar para revisión | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/sorteos/{codigo}/comprobacion` | Comprobar un sorteo | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/boletos` | Boletos sellados | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/boletos/{codigo}` | Registro §15.2.11 y comprobación | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/boletos-blockchain.csv` | Exportar §15.2.11 | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/transmisiones` | Transmisiones | listo |
| TA4 | `GET` | `/admin/transparencia/autoridad/transmisiones/{codigo}` | Reporte de transmisión | listo |
| TA | `POST` | `/admin/transparencia/ensayo/simular` | Solo ensayo: provocar fallas | listo |
| C16 | `GET` | `/avisos` | Centro de avisos, con enlace a cada pantalla | listo |
| C16 | `GET` | `/avisos/no-leidos` | Cuántos avisos sin leer | listo |
| C16 | `POST` | `/avisos/{aviso_id}/lectura` | Marcar un aviso como leído | listo |
| C16 | `POST` | `/avisos/lectura` | Marcar todos como leídos | listo |
| C2 | `GET` | `/rifas/{codigo}/recordatorio` | Si pedí que me recuerden el sorteo | listo |
| C2 | `PUT` | `/rifas/{codigo}/recordatorio` | Recuérdame el sorteo: un aviso el día antes | listo |
| C2 | `DELETE` | `/rifas/{codigo}/recordatorio` | Quitar el recordatorio | listo |
| TR1 | `PUT` | `/rifador/avisos/sorteo-aleatorio` | Avisarme cuando se pueda sortear con número al azar | listo |
| A9 | `POST` | `/admin/avisos/correos-bloqueados/liberacion` | Volver a escribirle a un correo que rebotó | listo |
| A9 | `POST` | `/avisos/correo/ses` | Rebotes y quejas de Amazon SES (con firma de SNS) | listo |
| RC | `GET` | `/respaldos/{codigo}` | Verificar un respaldo por su código (goclover.app/rc/00142) | listo |
| C12 | `GET` | `/premios/{boleto_id}/respaldo` | ¿Puedo pedir que Clover responda? Curso del caso | listo |
| C12 | `POST` | `/premios/{boleto_id}/respaldo` | Pedir que Clover responda | listo |
| C12 | `POST` | `/premios/{boleto_id}/respaldo/respuesta` | Aceptar el premio equivalente o esperar | listo |
| C12 | `POST` | `/premios/{boleto_id}/respaldo/recibido` | «Ya lo recibí» | listo |
| R11 | `GET` | `/rifador/rifas/{codigo}/respaldo` | Respaldo de mi rifa: compromiso, tope, estado y casos | listo |
| R11 | `POST` | `/rifador/rifas/{codigo}/respaldo/codigo` | Recibir el código de 4 dígitos para firmar | listo |
| R11 | `POST` | `/rifador/rifas/{codigo}/respaldo/firma` | Firmar el compromiso de entrega | listo |
| R11 | `PUT` | `/rifador/rifas/{codigo}/respaldo/poliza` | Subir la póliza de una aseguradora en vez del respaldo | listo |
| R11 | `POST` | `/rifador/rifas/{codigo}/respaldo/tope` | Hablar con Clover: los premios pasan del tope | listo |
| Respaldos | `GET` | `/admin/respaldos` | Respaldos: por atender, activos y cerrados | listo |
| Respaldos | `GET` | `/admin/respaldos/fondo` | El fondo de respaldo | listo |
| Respaldos | `POST` | `/admin/respaldos/fondo/aportes` | Pedir un aporte de Clover al fondo (lo aprueba otra persona) | listo |
| Respaldos | `GET` | `/admin/respaldos/casos/{caso}` | Un caso, con su compra y de dónde sale la plata | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/llamadas` | Registrar una llamada al rifador | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/rifador-entrego` | El rifador ya entregó: el caso se cancela | listo |
| Respaldos | `PUT` | `/admin/respaldos/casos/{caso}/cotizacion` | Cotizar el premio, el mismo o uno equivalente | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/compra` | Aprobar la compra (1 de 2 y 2 de 2, personas distintas) | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/compra/rechazo` | Devolver la compra a cotización | listo |
| Respaldos | `PUT` | `/admin/respaldos/casos/{caso}/cita` | Agendar la entrega con quien ganó | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/entrega` | Subir el acta y cerrar el caso | listo |
| Respaldos | `POST` | `/admin/respaldos/casos/{caso}/cobros` | Registrar lo que el rifador devolvió al fondo | listo |
| Respaldos | `GET` | `/admin/respaldos/{codigo}` | Un respaldo: compromiso, cuentas y casos | listo |
| Respaldos | `POST` | `/admin/respaldos/{codigo}/tope` | Pedir un tope mayor para una rifa (lo aprueba otra persona) | listo |
| Respaldos | `POST` | `/admin/respaldos/{codigo}/tope/rechazo` | No publicar por encima del tope | listo |
| Respaldos | `POST` | `/admin/respaldos/{codigo}/poliza` | Aceptar o rechazar la póliza de una aseguradora | listo |
| Respaldos | `POST` | `/admin/respaldos/{codigo}/anulacion` | Pedir anular el respaldo: la rifa se cancela y se devuelve | listo |
| C5 | `GET` | `/pagos/{referencia}/transferencia` | Cómo va la transferencia a la llave de Clover | listo |
| C5 | `POST` | `/pagos/{referencia}/transferencia/aviso` | «Ya transferí»: se guardan los números un rato más | listo |
| C5 | `POST` | `/pagos/{referencia}/transferencia/devolucion` | Pedir la devolución, o decir a qué llave se hace | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/resumen` | Conteos de las pestañas y lo de hoy | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/buscar` | Lo que llegó, por pestaña | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/transferencias/{transferencia_id}` | Una transferencia: revisiones, pago y candidatos | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/{transferencia_id}/unir` | Pedir unirla a un pago | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/{transferencia_id}/devolver` | Pedir devolverla | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/{transferencia_id}/descartar` | Descartar una sospechosa | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/{transferencia_id}/caso` | Abrir un caso | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/transferencias/{transferencia_id}/encontrada` | «Ya la encontré»: aclarar una diferencia | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/por-aprobar` | Lo que espera el sí de otra persona | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/por-transferir` | Devoluciones que se hacen desde el banco | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/extracto` | La comparación, día por día | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/extracto/{dia}` | La comparación de un día | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/extracto` | Subir el extracto del banco (CSV o Excel) | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/correos` | Los correos conectados, y cuántos avisos llegaron hoy | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/correos` | Conectar un correo | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/correos/{correo_id}` | Un correo: la regla, el código de Gmail y la prueba | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/correos/{correo_id}/aprobacion` | Pedir que otra persona lo apruebe | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/correos/{correo_id}/desconectar` | Desconectar un correo, con motivo | listo |
| Finanzas | `GET` | `/admin/finanzas/breb/ajustes` | Quién cobra cada medio, la llave y los tiempos | listo |
| Finanzas | `PUT` | `/admin/finanzas/breb/ajustes` | Guardar los cambios. Valen para los pagos nuevos | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/llave/qr` | Leer la imagen del QR que da el banco | listo |
| Finanzas | `POST` | `/admin/finanzas/breb/llave` | Pedir el cambio de la llave de destino | listo |
| Prueba del regalo | `GET` | `/regalos/{codigo}/prueba` | Cómo se eligió un regalo, explicado paso a paso | listo |
| Prueba del regalo | `GET` | `/regalos/{codigo}/lista.json` | La lista sellada: su SHA-256 es la huella publicada | listo |
| Regalos (comprador) | `GET` | `/regalos` | Los regalos de las rifas donde tengo boleto | listo |
| Regalos (comprador) | `GET` | `/rifas/{codigo}/regalos` | Los regalos de una rifa (solo para quien ya compró) | listo |
| Regalos (comprador) | `GET` | `/regalos/{codigo}` | Un regalo: si participo, si me salió y cómo va | listo |
| Regalos (comprador) | `PUT` | `/regalos/{codigo}/datos` | Dejar o cambiar mis datos para recibirlo (7 días) | listo |
| Regalos (comprador) | `POST` | `/regalos/{codigo}/confirmacion` | Sí, lo recibí completo | listo |
| Regalos (comprador) | `POST` | `/regalos/{codigo}/no-llego` | No me ha llegado: el rifador tiene 2 días para arreglarlo | listo |
| Regalos (comprador) | `POST` | `/regalos/{codigo}/informacion` | Agregar información a un regalo que está en revisión (hasta 3 veces) | listo |
| Regalos (comprador) | `PUT` | `/regalos/{codigo}/aviso` | Avísame cuando elijan (idempotente) | listo |
| Regalos (comprador) | `DELETE` | `/regalos/{codigo}/aviso` | Ya no me avises cuando elijan (idempotente) | listo |
| Regalos (comprador) | `GET` | `/regalos/{codigo}/ganadores/{ganador_id}/archivo` | La prueba o el pantallazo del reclamo: solo quien ganó y el rifador | listo |
| Regalos (rifador) | `GET` | `/rifador/rifas/{codigo}/regalos` | Mis regalos de una rifa: rondas, quiénes participan y si puedo crear | listo |
| Regalos (rifador) | `POST` | `/rifador/rifas/{codigo}/regalos` | Programar un regalo, o elegir ahora mismo | listo |
| Regalos (rifador) | `GET` | `/rifador/regalos/{codigo}` | Cómo va un regalo mío (veo alias, no nombres) | listo |
| Regalos (rifador) | `PUT` | `/rifador/regalos/{codigo}/fecha` | Cambiar cuándo se elige | listo |
| Regalos (rifador) | `POST` | `/rifador/regalos/{codigo}/eleccion` | Elegir ahora: no se puede repetir ni cambiar | listo |
| Regalos (rifador) | `POST` | `/rifador/regalos/{codigo}/cancelacion` | Cancelar un regalo antes de que se cierre la lista | listo |
| Regalos (rifador) | `GET` | `/rifador/regalos/{codigo}/ganadores/{ganador_id}/datos` | Los datos para entregarle (queda en la bitácora que los abrí) | listo |
| Regalos (rifador) | `POST` | `/rifador/regalos/{codigo}/ganadores/{ganador_id}/lectura` | Qué lee el sistema en la prueba, antes de guardarla | listo |
| Regalos (rifador) | `POST` | `/rifador/regalos/{codigo}/ganadores/{ganador_id}/prueba` | Guardar la prueba de entrega | listo |
| Regalos (rifador) | `POST` | `/rifador/regalos/{codigo}/ganadores/{ganador_id}/respuesta` | Contar qué pasó cuando dice que no le llegó | listo |
| Regalos (panel) | `GET` | `/admin/regalos` | Regalos: por resolver, en curso, cumplidos y todos | listo |
| Regalos (panel) | `GET` | `/admin/regalos/metricas` | Regalos entregados, a tiempo y sin intervención | listo |
| Regalos (panel) | `GET` | `/admin/regalos/{codigo}` | Un regalo con sus ganadores, pruebas y reclamos | listo |
| Regalos (panel) | `GET` | `/admin/regalos/{codigo}/comprobacion` | Volver a hacer la cuenta de cómo se eligió | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/detencion` | Detener un regalo que no se ha elegido | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/resolucion` | Resolver un reclamo: se les avisa a los dos | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/aceptacion` | Aceptar una prueba que no coincide, con motivo | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/pedido` | Pedir otra prueba | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/ultimo-plazo` | Dar un último plazo: el rifador sigue frenado | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/mensaje` | Escribirle al rifador | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/freno/levantamiento` | Quitar el freno: vuelve a crear regalos y rifas | listo |
| Regalos (panel) | `POST` | `/admin/regalos/{codigo}/ganadores/{ganador_id}/sancion` | Proponer una sanción: la revisa otra persona | listo |
| A2 | `GET` | `/admin/revision-automatica` | Cómo va hoy la revisión automática | listo |
| A2 | `GET` | `/admin/revision-automatica/areas/{area}` | Un área | listo |
| A2 | `GET` | `/admin/revision-automatica/areas/{area}/simulacion` | Probar otro mínimo | listo |
| A2 | `POST` | `/admin/revision-automatica/areas/{area}/apagado` | Apagar un área | listo |
| A2 | `POST` | `/admin/revision-automatica/areas/{area}/encendido` | Pedir encender un área | listo |
| A2 | `POST` | `/admin/revision-automatica/areas/{area}/reintento` | Intentar ahora | listo |
| A2 | `GET` | `/admin/revision-automatica/casos` | Lo que revisó | listo |
| A2 | `GET` | `/admin/revision-automatica/casos/{codigo}` | Un caso con sus razones | listo |
| A2 | `GET` | `/admin/revision-automatica/muestra` | La muestra | listo |
| A2 | `POST` | `/admin/revision-automatica/muestra/{codigo}/respuesta` | Responder la muestra | listo |
| Tu control | `GET` | `/cuenta/control` | Tu control: gasto, límites, pausa y autoexclusión | listo |
| Tu control | `GET` | `/cuenta/control/actividad` | En qué has gastado, mes por mes | listo |
| Tu control | `PUT` | `/cuenta/control/limites/{periodo}` | Poner o cambiar un límite: bajar rige ya, subir espera | listo |
| Tu control | `DELETE` | `/cuenta/control/limites/{periodo}` | Pedir quitar un límite: espera | listo |
| Tu control | `POST` | `/cuenta/control/limites/{periodo}/cambio/confirmacion` | Sí, todavía quiero ese cambio | listo |
| Tu control | `DELETE` | `/cuenta/control/limites/{periodo}/cambio` | Dejar el límite como está | listo |
| Tu control | `POST` | `/cuenta/control/pregunta/vista` | «Ahora no»: no preguntar más este mes | listo |
| Tu control | `POST` | `/cuenta/control/pausa` | Tomar o alargar una pausa. No se acorta | listo |
| Tu control | `POST` | `/cuenta/control/autoexclusion/codigo` | Mandar el código para activar la autoexclusión | listo |
| Tu control | `POST` | `/cuenta/control/autoexclusion` | Activar o alargar la autoexclusión | listo |
| Tu control | `POST` | `/cuenta/control/regreso/codigo` | Mandar el código para pedir volver | listo |
| Tu control | `POST` | `/cuenta/control/regreso` | Pedir volver: empieza la espera | listo |
| Tu control | `DELETE` | `/cuenta/control/regreso` | Seguir sin comprar | listo |
| Tu control | `POST` | `/cuenta/control/regreso/confirmacion` | Sí, quiero volver, con límite | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/resumen` | Totales del mes y lo que espera a una persona | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/autoexclusiones` | Autoexclusiones activas, sin nombres ni cédulas | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/autoexclusiones/{codigo}` | Una autoexclusión: qué hizo el sistema y su historia | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/autoexclusiones/{codigo}/datos` | Ver los datos de la persona, con motivo | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/pedidos` | Pedidos de autoexclusión por correo o teléfono | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/pedidos` | Anotar un pedido: la cuenta queda en pausa mientras tanto | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/pedidos/{pedido_id}/codigo` | Mandarle el código a la persona para comprobar que es ella | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/pedidos/{pedido_id}/aplicacion` | Aplicar la autoexclusión que pidió la persona | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/pedidos/{pedido_id}/descarte` | Cerrar un pedido que no era de la persona | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/devoluciones` | Cobros que llegaron después de una autoexclusión | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/intentos` | Otras cuentas que coinciden con una autoexclusión | listo |
| Juego responsable (panel) | `GET` | `/admin/juego/intentos/{intento_id}` | Las dos cuentas, una al lado de la otra | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/intentos/{intento_id}/verificacion` | Pedirle a la cuenta nueva que confirme quién es | listo |
| Juego responsable (panel) | `POST` | `/admin/juego/intentos/{intento_id}/decision` | Decidir si es otra persona o la misma | listo |
| Registro · C13 · R3 | `POST` | `/identidad/documento/lado` | ¿Sirve esta foto de la cédula? | listo |
| C13 · R3 | `POST` | `/identidad/rostro` | Empezar la prueba de vida | listo |
| C13 · R3 | `POST` | `/identidad/rostro/{prueba_id}/pasos` | Mandar la foto de un paso | listo |
| En vivo | `GET` | `/en-vivos` | Quién está en vivo ahora y lo que viene | listo |
| En vivo | `GET` | `/rifas/{codigo}/en-vivo` | El en vivo de una rifa: antes, durante y después, con un solo enlace | listo |
| En vivo | `GET` | `/rifas/{codigo}/en-vivo/pulso` | Lo que cambia mientras está en vivo (se pide cada 2 segundos) | listo |
| En vivo | `GET` | `/rifas/{codigo}/en-vivo/publico` | La página del en vivo, igual para todos | listo |
| En vivo | `POST` | `/rifas/{codigo}/en-vivo/presencia` | El reproductor avisa que sigue abierto (cada 30 segundos) | listo |
| En vivo | `GET` | `/rifas/{codigo}/en-vivo/mio` | Lo de quien mira: si lo sigue, si puede comentar, si ya dio me gusta | listo |
| En vivo | `POST` | `/rifas/{codigo}/en-vivo/comentarios` | Comentar en el en vivo | listo |
| En vivo | `DELETE` | `/rifas/{codigo}/en-vivo/comentarios/{comentario_id}` | Quitar un comentario | listo |
| En vivo | `PUT` | `/rifas/{codigo}/en-vivo/me-gusta` | Dar me gusta (una vez por persona) | listo |
| En vivo | `PUT` | `/rifas/{codigo}/en-vivo/recordatorio` | «Recordarme» un en vivo programado | listo |
| En vivo | `DELETE` | `/rifas/{codigo}/en-vivo/recordatorio` | Ya no recordarme | listo |
| En vivo | `POST` | `/rifas/{codigo}/en-vivo/reportes` | Reportar el en vivo o un comentario | listo |
| En vivo (rifador) | `GET` | `/rifador/rifas/{codigo}/en-vivo` | Mi en vivo: si puedo salir, cómo va y cómo me fue | listo |
| En vivo (rifador) | `PUT` | `/rifador/rifas/{codigo}/en-vivo/programado` | Programarlo para otro día, o cambiarle la hora | listo |
| En vivo (rifador) | `DELETE` | `/rifador/rifas/{codigo}/en-vivo` | Quitar el programado o salir de la prueba | listo |
| En vivo (rifador) | `POST` | `/rifador/rifas/{codigo}/en-vivo/sala` | Entrar a la sala con la cámara (prueba, o volver después de un corte de internet) | listo |
| En vivo (rifador) | `POST` | `/rifador/rifas/{codigo}/en-vivo/salir` | Salir en vivo | listo |
| En vivo (rifador) | `POST` | `/rifador/rifas/{codigo}/en-vivo/latido` | Sigo aquí (cada 8 segundos mientras la cámara está prendida) | listo |
| En vivo (rifador) | `POST` | `/rifador/rifas/{codigo}/en-vivo/terminar` | Terminar el en vivo | listo |
| En vivo (rifador) | `PUT` | `/rifador/rifas/{codigo}/en-vivo/fijado` | Fijar una pregunta en pantalla, o quitarla | listo |
| En vivo (rifador) | `PUT` | `/rifador/rifas/{codigo}/en-vivo/grabacion` | Mostrar o no la grabación en la página de la rifa | listo |
| En vivo (rifador) | `GET` | `/rifador/rifas/{codigo}/en-vivo/comentarios` | Todos los comentarios de mi en vivo, de a 100, del más nuevo hacia atrás | listo |
| En vivo (rifador) | `POST` | `/rifador/rifas/{codigo}/en-vivo/comentarios/{comentario_id}/callar` | No dejarle escribir más a esa persona | listo |
| En vivo (panel) | `GET` | `/admin/en-vivos` | En vivos: ahora, próximos y anteriores | listo |
| En vivo (panel) | `GET` | `/admin/en-vivos/{en_vivo_id}` | Mirar un en vivo, con sus comentarios y reportes | listo |
| En vivo (panel) | `GET` | `/admin/en-vivos/{en_vivo_id}/comentarios` | Todos los comentarios, de a 100, del más nuevo hacia atrás | listo |
| En vivo (panel) | `POST` | `/admin/en-vivos/{en_vivo_id}/corte` | Cortar el en vivo, con motivo | listo |
| En vivo (panel) | `POST` | `/admin/en-vivos/{en_vivo_id}/comentarios` | Escribir como Clover | listo |
| En vivo (panel) | `DELETE` | `/admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}` | Quitar un comentario reportado | listo |
| En vivo (panel) | `POST` | `/admin/en-vivos/{en_vivo_id}/sin-falta` | Se miró y no hay falta: los reportes quedan atendidos | listo |
| En vivo (panel) | `POST` | `/admin/en-vivos/{en_vivo_id}/levantar` | Otra persona revisó el corte: el rifador puede volver a salir | listo |

Además, implementados fuera del plan:

- `DELETE /rifador/rifas/{codigo}/premios/{premio_id}`
- `DELETE /rifas/{codigo}/guardada`
- `DELETE /usuarios/yo/avisos-de-paises/{codigo}`
- `DELETE /videos/{codigo}/no-me-interesa`
- `GET /admin/asignaciones/personas`
- `GET /admin/configuracion/paises/{codigo}/textos`
- `GET /admin/cuentas`
- `GET /admin/cuentas-bancarias`
- `GET /admin/cuentas-bancarias/{cuenta_id}`
- `GET /admin/sorteos/lecturas/{lectura_id}`
- `GET /admin/sorteos/proximos`
- `GET /admin/sorteos/proximos/{codigo}`
- `GET /admin/verificaciones/{verificacion_id}`
- `GET /avisos/navegador`
- `GET /buscar`
- `GET /cuenta/rifas-guardadas`
- `GET /identidad/avance`
- `GET /municipios/cercano`
- `GET /pagos/{referencia}/vuelta`
- `GET /reservas/{reserva_id}/pagos/formulario`
- `GET /rifador/cuenta-bancaria/bancos`
- `GET /rifador/perfil-publico/ciudad-sugerida`
- `GET /rifador/rifas/{codigo}/compradores`
- `GET /rifador/ventas`
- `GET /usuarios/yo/avisos-de-paises`
- `POST /admin/configuracion/paises/{codigo}/textos`
- `POST /admin/configuracion/paises/{codigo}/textos/{texto_id}/revision`
- `POST /admin/cuentas-bancarias/{cuenta_id}/decision`
- `POST /admin/rifas/{codigo}/asignacion`
- `POST /admin/rifas/{codigo}/fecha-sorteo`
- `POST /admin/rifas/{codigo}/fecha-sorteo/pedido`
- `POST /admin/rifas/{codigo}/fecha-sorteo/sin-cambio`
- `POST /admin/rifas/{codigo}/premios/devolucion`
- `POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion`
- `POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion`
- `POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo`
- `POST /admin/rifas/{codigo}/premios/{premio_id}/aprobacion`
- `POST /admin/sorteos/{sorteo_id}/decision`
- `POST /admin/sorteos/{sorteo_id}/lectura`
- `POST /admin/sorteos/{sorteo_id}/lectura/descarte`
- `POST /admin/sorteos/{sorteo_id}/pedidos-confirmacion`
- `POST /admin/tramites/{codigo}/asignacion`
- `POST /admin/verificaciones/{verificacion_id}/asignacion`
- `POST /admin/verificaciones/{verificacion_id}/documento`
- `POST /reservas/{reserva_id}/pagos/codigo`
- `POST /reservas/{reserva_id}/pagos/codigo/otro`
- `POST /rifador/cuenta-bancaria/certificacion`
- `POST /rifador/rifas/{codigo}/envio`
- `POST /rifador/rifas/{codigo}/factura/lectura`
- `POST /rifador/rifas/{codigo}/premios`
- `POST /rifador/rifas/{codigo}/premios/{premio_id}/evidencias`
- `POST /rifador/rifas/{codigo}/serial/lectura`
- `PUT /rifador/rifas/{codigo}/compra-minima`
- `PUT /rifador/rifas/{codigo}/gastos`
- `PUT /rifador/rifas/{codigo}/modo-premio`
- `PUT /rifador/rifas/{codigo}/premios/orden`
- `PUT /rifador/rifas/{codigo}/premios/{premio_id}`
- `PUT /rifas/{codigo}/guardada`
- `PUT /usuarios/yo/avisos-de-paises/{codigo}`

## Convenciones del contrato

- **Autenticación:** `Authorization: Bearer <token>`; el token sale de `POST /acceso/sesiones`
  (`app`: `compradores`, `rifadores` o `panel`). En ensayo el código llega a `GET /ensayo/buzon`.
- **Errores:** siempre `{"error": {"codigo": "NUMEROS_NO_DISPONIBLES", "mensaje": "…", "detalles": {…}}}`.
  El `codigo` es estable y es lo que deciden las apps; el `mensaje` llega en el idioma pedido (o en español si
  no está traducido), tuteando, y se puede mostrar tal cual. Validación de campos: `DATOS_INVALIDOS`
  (422) con `detalles.campos`.
- **Idioma:** el guardado en la persona, luego `Accept-Language`, luego español (`es`, `en`, `pt`). La respuesta
  dice cuál en `Content-Language`. El país va aparte.
- **Listados paginados:** `?pagina=1&por_pagina=20` (máximo 100) → `{"items", "total", "pagina",
  "por_pagina", "paginas"}`.
- **Dinero:** pesos enteros (`80000`), nunca decimales, con su `moneda` (`COP`).
  **Fechas:** ISO 8601 con zona (`-05:00`).
- **Números de boleto:** texto con ceros a la izquierda según el tamaño (`"0427"`, `"75427"`), nunca menos
  de 4 cifras. El tamaño y su regla vienen de `GET /parametros` → `tamanos_rifa`.
- **Entorno:** `GET /entorno` → `banda.visible` y `banda.texto` para pintar la banda de ensayo.
- **Parámetros:** `GET /parametros` → `parametros` (con `fuente`: «ley» o «supuesto», y `texto` como
  «14 %») y `tamanos_rifa`. Las apps no escriben porcentajes, límites ni tamaños a mano.
- **Reserva sin sesión:** `POST /rifas/{codigo}/reservas` sin token devuelve `token_reserva` una sola vez;
  se manda en `X-Token-Reserva` para consultarla o asociarla a la cuenta.
- **CORS:** orígenes en `CLOVER_CORS_ORIGENES` (lista separada por comas).
