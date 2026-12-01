# Códigos de error de la API de Clover

Generado por `backend/scripts/exportar_contrato.py` a partir del código. Formato de todo error:
`{"error": {"codigo": "…", "mensaje": "…", "detalles": {…}}}`. Las apps deciden por `codigo` (estable)
y muestran `mensaje` (español, tuteando). Los mensajes con `{…}` llevan datos del caso.

| Código | Mensaje de ejemplo | Módulo |
| --- | --- | --- |
| `ACCION_DESCONOCIDA` | Esa acción no se puede pedir con doble aprobación. | aprobaciones |
| `ALIAS_INVALIDO` | Usa letras, números, punto, guion o espacio en tu alias. | acceso |
| `ALMACEN_NO_CONFIGURADO` | Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde. | archivos |
| `APROBACION_NO_ENCONTRADA` | No encontramos esa aprobación. | aprobaciones, rifas |
| `APROBACION_PENDIENTE` | Ya hay un pedido pendiente sobre esto ({ya.codigo}). Resuélvelo o retíralo antes de pedir otro. | aprobaciones |
| `ARCHIVO_DEMASIADO_GRANDE` | El archivo pesa más de {texto} MB. Sube uno más liviano. | archivos |
| `ARCHIVO_EN_USO` | Este archivo ya hace parte de una rifa enviada a revisión y no se puede borrar. | archivos |
| `ARCHIVO_INVALIDO` | Sube el archivo antes de guardarlo. | archivos |
| `ARCHIVO_VACIO` | El archivo está vacío. Elige otro. | archivos |
| `ASIENTO_DESCUADRADO` | El asiento contable no cuadra. | pagos |
| `AUTORIZACION_REQUERIDA` | Necesitamos tu autorización para crear la cuenta. | acceso |
| `BLOQUEADO_EN_CORRECCION` |  | rifas |
| `BLOQUES_DEMASIADOS` | Pide como máximo {_miles(MAX_BLOQUES)} bloques: usa un tamaño de bloque mayor. | boletos |
| `BOLETO_NO_ENCONTRADO` | No encontramos ese boleto. | boletos |
| `CANAL_INVALIDO` | Elige correo o celular. | acceso |
| `CASILLAS_SIN_MARCAR` | Marca las dos casillas para seguir. | rifas |
| `CATEGORIA_NO_PERMITIDA` | Elige una categoría de la lista: {opciones}. | catalogo |
| `CELULAR_INVALIDO` | Escribe un celular de 10 cifras que empiece por 3. | acceso |
| `CIERRE_ANTICIPADO` | Todavía no puedes cerrar las ventas. Cierran {texto}. | sorteos |
| `CIERRE_VENTAS_PASADO` | Ya pasó el cierre de ventas de esta rifa. No se puede publicar. | rifas |
| `CODIGO_INCORRECTO` | El código no es correcto. Te quedan {restantes} {plural}. | acceso |
| `CODIGO_INEXISTENTE` | Pide un código nuevo para seguir. | acceso |
| `CODIGO_INVALIDO` | Escribe el código completo: CLV-0000-XXXX. | boletos |
| `CODIGO_NO_ENCONTRADO` | No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o  | boletos |
| `CODIGO_NO_GENERADO` | No pudimos generar el código del boleto. | boletos |
| `CODIGO_VENCIDO` | Este código venció. Vuelve a escribir tu usuario y tu contraseña. | acceso |
| `CONFIRMACION_REQUERIDA` | Marca la casilla: revisé la cédula y la selfie, y confirmo que son de la misma persona. | rifadores |
| `CONTRASENA_CORTA` | La contraseña debe tener al menos {PANEL_CONTRASENA_MINIMO} caracteres. | acceso |
| `CORRECCION_NO_ENCONTRADA` | Este sorteo no tiene una corrección esperando aprobación. | sorteos |
| `CORRECCION_NO_PERMITIDA` | La rifa ya avanzó a la entrega del premio: su resultado no se corrige desde Sorteos. | sorteos |
| `CORRECCION_PENDIENTE` | El resultado de esta rifa tiene una corrección esperando la segunda aprobación. Liquida después. | sorteos |
| `CORREO_INVALIDO` | Escribe un correo válido, por ejemplo nombre@correo.com. | acceso |
| `CREDENCIALES_INVALIDAS` |  | acceso |
| `CUENTA_BLOQUEADA` | Bloqueamos el ingreso por {PANEL_BLOQUEO_MINUTOS} minutos después de  | acceso |
| `CUENTA_CON_BOLETOS` | No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una  | acceso |
| `CUENTA_CON_RIFAS` | No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte. | acceso |
| `DATOS_EVIDENCIA_LARGOS` | Los datos del documento son demasiado largos. | rifas |
| `DATOS_INCOMPLETOS` | Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento. | boletos |
| `DATOS_INVALIDOS` | Revisa {campo}: debe tener entre {minimo} y {maximo} caracteres. | acceso, archivos, boletos |
| `DATOS_NOMINATIVOS` | Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un  | acceso |
| `DEMASIADAS_CONSULTAS` | Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo. | core |
| `DEMASIADAS_FOTOS` | Puedes subir hasta {FOTOS_MAXIMO} fotos. | rifas |
| `DEMASIADOS_INTENTOS` | Hiciste demasiados intentos. Vuelve a escribir tu usuario y tu contraseña. | acceso |
| `DEMASIADOS_INTERESES` | Elige hasta {MAX_INTERESES} intereses. | acceso |
| `DESISTIMIENTO_NO_PERMITIDO` | Solo se desiste del trámite de una rifa aprobada o radicada. | rifas |
| `DESTINO_EN_USO` | Ese {dato} ya es de otra cuenta. Usa otro o ingresa con esa cuenta. | acceso |
| `DISPOSITIVO_NO_ENCONTRADO` | No encontramos ese dispositivo en tu cuenta. | acceso |
| `DOCUMENTO_INVALIDO` | Escribe solo números, sin puntos ni espacios. | acceso |
| `DOCUMENTO_NO_EDITABLE` | Tu documento ya está registrado y no se puede cambiar desde aquí. Escríbenos a soporte. | acceso |
| `DOCUMENTO_YA_REGISTRADO` | Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta. | acceso |
| `ERROR_INTERNO` | No pudimos guardar el archivo. Inténtalo de nuevo. | archivos |
| `ESCENARIO_SOLO_EN_ENSAYO` | El escenario de la verificación solo existe en el entorno de ensayo. | rifadores, rifas |
| `ESPERA_PARA_REENVIAR` | Puedes pedir otro código en {int(espera.total_seconds())} segundos. | acceso |
| `ESTADO_INVALIDO` | Filtra por «programado» o «confirmado». | sorteos |
| `EVENTO_NO_ENCONTRADO` | No encontramos ese registro de la bitácora. | auditoria |
| `EVIDENCIAS_SIN_REVISAR` | Marca «Revisé las dos nuevas evidencias» para dar la segunda aprobación. | sorteos |
| `EVIDENCIA_NO_ENCONTRADA` | No encontramos ese documento. | rifas |
| `EXPORTACION_MUY_GRANDE` | Son {total} registros. Acota las fechas o los filtros para exportar como mucho {MAXIMO_EXPORTACION}. | auditoria |
| `FACTURA_A_NOMBRE_DE_OTRO` |  | rifas |
| `FALTAN_FUENTES` | Falta capturar la fuente {' y la '.join(faltan)}. Hacen falta las dos para confirmar. | sorteos |
| `FALTA_SERIAL` | Escribe el número de serie del premio. | rifas |
| `FECHA_FUTURA` | La fecha de radicación no puede ser posterior a hoy. | rifas |
| `FECHA_SORTEO_INVALIDA` | La {lot.nombre} juega los {dias[lot.dia_semana]}. Elige otra fecha. | catalogo |
| `FECHA_SORTEO_MUY_CERCANA` | La fecha del sorteo debe estar a más de {params.dias_minimos_sorteo} días de hoy.  | catalogo |
| `FECHA_SORTEO_NO_COINCIDE` | La fecha del sorteo de la lotería debe ser la del sorteo de esta rifa: {esperada:%d/%m/%Y}. | sorteos |
| `FIRMA_INVALIDA` | La notificación no viene firmada por la pasarela. | pagos |
| `FORMATO_NO_DISPONIBLE` | Por ahora la bitácora se exporta solo en CSV. | auditoria |
| `FOTO_INVALIDA` | La referencia de una foto es demasiado larga. | rifas |
| `FUENTES_INCOMPLETAS` | La corrección lleva las dos fuentes nuevas: la 1 y la 2. | sorteos |
| `FUENTES_INVALIDAS` | Revisa las dos fuentes nuevas: cada una lleva fuente (1 o 2), nombre, premio mayor de 4 cifras,  | sorteos |
| `FUENTE_SIN_CAPTURA` | La fuente {fuente} todavía no está capturada: no hace falta pedir una nueva captura. | sorteos |
| `GRUPO_NO_PERMITIDO` | Elige un grupo de la lista de categorías. | rifas |
| `INGRESO_CON_CONTRASENA` | Al panel se entra con usuario, contraseña y código. Usa la pantalla de ingreso del panel. | acceso |
| `INTENTO_INEXISTENTE` | Vuelve a escribir tu usuario y tu contraseña. | acceso |
| `INTERES_NO_PERMITIDO` | Elige tus intereses de la lista de categorías. | acceso |
| `LIMITE_NUMEROS` | Puedes elegir hasta {params.max_numeros_por_compra} números por compra. | boletos |
| `LIQUIDACION_EXISTENTE` | Esta rifa ya tiene su liquidación. No se calcula dos veces. | sorteos |
| `LIQUIDACION_NO_ENCONTRADA` | Esta rifa todavía no tiene liquidación. Se calcula después del sorteo. | sorteos |
| `LISTA_MOTIVOS_DESCONOCIDA` | No existe la lista de motivos «{lista}». | catalogo |
| `LOTERIA_NO_HABILITADA` | Esa lotería no está habilitada. | catalogo |
| `MAYORIA_DE_EDAD_REQUERIDA` | Para comprar debes ser mayor de 18 años. | acceso |
| `MEDIO_DE_PAGO_INVALIDO` | Elige un medio de pago: {_enumerar(nombres).replace(' y ', ' o ')}. | boletos |
| `MEDIO_PAGO_INVALIDO` | Elige un medio de pago de la lista. | rifas |
| `MES_INVALIDO` | Escribe el mes como AAAA-MM, por ejemplo 2026-12. | sorteos |
| `MISMA_PERSONA` | Tú pediste este cambio: la segunda aprobación la da otra persona del equipo. | aprobaciones |
| `MISMO_DESTINO` | Ese ya es tu {dato}. Escribe uno nuevo. | acceso |
| `MODO_NO_SIMULADO` | Solo el operador simulado puede radicar sin responder. | rifas |
| `MODO_OPERADOR_INVALIDO` | Modo de operador desconocido: {modo}. | operador |
| `MODULO_NO_DISPONIBLE` | La mensajería todavía no está disponible. | core |
| `MONTO_INVALIDO` | El monto a pagar no es válido. | pagos |
| `MOTIVO_DESCONOCIDO` | Elige un motivo de la lista. | catalogo, rifadores |
| `MOTIVO_MUY_LARGO` | El motivo no puede pasar de {motivos.MAXIMO_DETALLE} caracteres. | aprobaciones, catalogo |
| `MOTIVO_OBLIGATORIO` | Escribe el motivo. El rifador lo ve. | rifas |
| `MOTIVO_REQUERIDO` | Escribe el motivo con al menos {MINIMO_DETALLE_RECHAZO_LIBRE} caracteres. | aprobaciones, catalogo, rifadores |
| `NIT_YA_REGISTRADO` | Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos. | rifadores |
| `NOTA_REQUERIDA` | Escribe qué debe revisar quien capture de nuevo (al menos {MINIMO_NOTA} caracteres). | sorteos |
| `NOTIFICACION_INVALIDA` | La notificación de la pasarela está incompleta. | pagos |
| `NOTIFICADOR_NO_CONFIGURADO` | Todavía no hay proveedor de correo ni de SMS para producción. | acceso |
| `NO_AUTENTICADO` | Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir. | acceso |
| `NO_ENCONTRADO` | No encontramos lo que buscas. | core |
| `NO_HAY_OBSERVACIONES` | Esta rifa no tiene observaciones por corregir. | rifas |
| `NUEVA_CAPTURA_PENDIENTE` | Se pidió una nueva captura de la fuente {' y la '.join(map(str, pendientes))}.  | sorteos |
| `NUEVA_CAPTURA_YA_PEDIDA` | Ya se pidió una nueva captura de la fuente {fuente}. Espera a que la reemplacen. | sorteos |
| `NUEVO_INTENTO_NO_PERMITIDO` | Con este motivo no se puede permitir un nuevo intento. | rifadores |
| `NUMEROS_NO_DISPONIBLES` | No quedan suficientes números disponibles en esta rifa. | boletos |
| `NUMEROS_REPETIDOS` | Elegiste el {_enumerar([_f(n, rifa) for n in repetidos])} más de una vez. | boletos |
| `NUMERO_FUERA_DE_RANGO` | Esta rifa va de {_f(0, rifa)} a {_f(ultimo, rifa)}. | boletos |
| `NUMERO_REQUERIDO` | Escribe el número de autorización tal como aparece en la resolución. | rifas |
| `OBJETO_REQUERIDO` | Di sobre qué objeto es el pedido. | aprobaciones |
| `OBSERVACION_REQUERIDA` | Copia la observación del operador tal como llegó. | rifas |
| `OPERADOR_NO_DISPONIBLE` | El modo de operador «{self.modo}» todavía no está integrado. {self._razon} | operador |
| `PAGO_EN_CURSO` | Ya hay un pago en curso para esta reserva. Espera su resultado. | boletos |
| `PAGO_NO_ENCONTRADO` | No encontramos ese pago. | pagos |
| `PAGO_PREVIO_PENDIENTE` |  | rifas |
| `PAGO_PREVIO_YA_HECHO` | Esta rifa ya está pagada. No tienes que pagar de nuevo. | rifas |
| `PAGO_SIN_MANEJADOR` | No hay quien aplique pagos de tipo {pago.tipo}. | pagos |
| `PARAMETRO_CAMBIO_ENTRE_TANTO` | El parámetro cambió después de este pedido. Rechaza el pedido y haz uno nuevo con el valor vigente. | aprobaciones |
| `PARAMETRO_FALTANTE` | Falta el parámetro «{nombre}» en la configuración. | catalogo |
| `PARAMETRO_INEXISTENTE` | No existe el parámetro «{clave}». | aprobaciones |
| `PASARELA_NO_CONFIGURADA` | Todavía no hay pasarela de pagos real configurada. | pagos |
| `PASO_INCOMPLETO` |  | rifas |
| `POLIZA_SIN_DATOS` | Para cotizar la póliza, completa el valor del premio (paso 1) y la fecha del sorteo (paso 3). | rifas |
| `PRECIO_INVALIDO` | El precio debe ser mayor que $ 0. | rifas |
| `PROPOSITO_INVALIDO` | Dinos para qué es el archivo: elige un propósito de la lista. | archivos |
| `PROVEEDOR_IDENTIDAD_NO_CONFIGURADO` | La verificación de identidad todavía no está disponible.  | rifadores |
| `RANGO_DEMASIADO_GRANDE` | Pide como máximo {_miles(MAX_RANGO)} números por consulta. | boletos |
| `RANGO_INCOMPLETO` | Indica desde y hasta para bajar de nivel. | boletos |
| `REGLAS_NO_CUMPLIDAS` | No puedes aprobar: {n} {_plural(n, 'regla no se cumple', 'reglas no se cumplen')}.  | rifas |
| `REGLA_40_INCUMPLIDA` |  | rifas |
| `REGLA_INVALIDA` | La regla pide más cifras de las que trae el resultado. | catalogo |
| `RELOJ_HACIA_ATRAS` | El reloj de ensayo solo se adelanta (o vuelve a cero). | catalogo |
| `REPORTE_YA_ENVIADO` | El reporte previo ya está en el operador. | sorteos |
| `RESERVA_NO_ACTIVA` | Esta reserva ya no está activa. | boletos |
| `RESERVA_NO_ENCONTRADA` | No encontramos esa reserva. | boletos |
| `RESERVA_VENCIDA` | Tu reserva venció. Vuelve a elegir tus números. | boletos |
| `RESULTADOS_NO_COINCIDEN` | Las dos fuentes no coinciden. Nadie puede confirmar hasta que coincidan: pide una nueva captura. | sorteos |
| `RESULTADO_ANTES_DEL_SORTEO` | Todavía no hay resultado: la {_nombre_loteria(db, sorteo.loteria_codigo)} juega el  | sorteos |
| `RESULTADO_INVALIDO` | El número del premio mayor tiene 4 cifras. | catalogo |
| `RIFADOR_NO_COMPRA` | No puedes comprar boletos de tu propia rifa. | boletos |
| `RIFADOR_YA_REGISTRADO` | Ya tienes una cuenta de rifador. Sigue desde Inicio. | rifadores |
| `RIFA_INCOMPLETA` |  | rifas |
| `RIFA_LIQUIDADA` | Esta rifa ya tiene liquidación: su resultado no se corrige desde Sorteos. | sorteos |
| `RIFA_NO_DESCARTABLE` | Tu rifa está «{visible}» y ya no se puede descartar. Solo se descartan los borradores. | rifas |
| `RIFA_NO_EDITABLE` | Tu rifa está «{visible}» y ya no se puede editar. | rifas |
| `RIFA_NO_ENCONTRADA` | No encontramos esa rifa. | boletos, rifas, sorteos |
| `RIFA_NO_EN_VENTA` | Esta rifa no está en venta. | boletos, sorteos |
| `RIFA_NO_RADICADA` | Solo se registra la respuesta de una rifa radicada. | rifas |
| `RIFA_NO_RECHAZADA` | Solo se reabre una rifa rechazada. | rifas |
| `RIFA_NO_SORTEADA` | Solo se liquida una rifa sorteada: primero confirma el resultado con un ganador. | sorteos |
| `SEPARACION_DE_FUNCIONES` | Tú rechazaste esta rifa: la revisión reabierta la decide otra persona del equipo. | aprobaciones, rifas, sorteos |
| `SIN_CAMBIOS` | El valor nuevo es igual al vigente. | aprobaciones, sorteos |
| `SIN_CUENTA_BANCARIA` | Aún no registras tu cuenta bancaria. | rifadores |
| `SIN_CUPO_MES` |  | rifas |
| `SIN_DESTINO_SEGUNDO_FACTOR` | Tu cuenta no tiene correo ni celular para el código. Pídele a quien administra el equipo que lo agregue. | acceso |
| `SIN_NUMEROS` | Elige al menos un número. | boletos |
| `SIN_PERFIL_RIFADOR` | Crea tu cuenta de rifador para seguir. | rifadores, rifas |
| `SIN_PERMISO` |  | acceso |
| `SIN_REPORTE_PREVIO` | Esta rifa todavía no tiene reporte previo: primero cierra las ventas. | sorteos |
| `SIN_TRAMITE_PENDIENTE` | Esta rifa no tiene un trámite radicado esperando respuesta. | rifas |
| `SOLO_EN_ENSAYO` | El reloj solo se puede adelantar en local o ensayo. | catalogo, pagos |
| `SOLO_LECTURA` |  | acceso |
| `SOLO_QUIEN_PIDIO` | Solo quien hizo el pedido lo puede retirar. | aprobaciones |
| `SORTEO_CAMBIO_ENTRE_TANTO` | El resultado cambió después de este pedido. Rechaza el pedido y haz uno nuevo. | sorteos |
| `SORTEO_CONFIRMADO` | Este resultado ya está confirmado. Corregirlo pide doble aprobación y motivo. | sorteos |
| `SORTEO_NO_CONFIRMADO` | Solo se corrige un resultado confirmado. Si las fuentes no coinciden, pide una nueva captura. | sorteos |
| `SORTEO_NO_ENCONTRADO` | No encontramos ese sorteo. | sorteos |
| `SORTEO_NO_PROGRAMADO` | Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas. | sorteos |
| `TAMANO_NO_PERMITIDO` | Las rifas pueden tener {opciones} boletos. | catalogo |
| `TIPO_NO_PERMITIDO` | Este archivo no es {lista}. Sube un archivo {lista}. | archivos |
| `TIPO_RESPUESTA_INVALIDO` | Elige la respuesta: autorizada, con observaciones o negada. | rifas |
| `TITULAR_NO_COINCIDE` | {titulo} {cuerpo} | rifadores |
| `TOKEN_RESERVA_REQUERIDO` | Falta el código de la reserva (cabecera X-Token-Reserva). | boletos |
| `TRANSICION_NO_PERMITIDA` | No se puede pasar … de «…» a «…». | core |
| `UN_SOLO_MOTIVO` | Para rechazar elige un solo motivo de la lista. | rifas |
| `VALOR_ASEGURADO_INVALIDO` | El valor asegurado debe ser mayor que $ 0. | rifas |
| `VALOR_INVALIDO` |  | aprobaciones |
| `VALOR_PREMIO_INVALIDO` | El valor del premio debe ser mayor que $ 0. | rifas |
| `VALOR_REQUERIDO` | Escribe el valor nuevo del parámetro. | aprobaciones |
| `VENTAS_CERRADAS` | Las ventas de esta rifa cerraron el {_fecha_hora(rifa.cierre_ventas_en)}. | boletos |
| `VERIFICACION_EN_REVISION` | Ya estamos revisando tu identidad. Te avisamos apenas tengamos respuesta. | rifadores |
| `VERIFICACION_INCOMPLETA` | Completa los cuatro pasos para enviar. | rifadores |
| `VERIFICACION_NO_ENCONTRADA` | No encontramos esa verificación. | rifadores |
| `VERIFICACION_SIN_NUEVO_INTENTO` | No puedes enviar otra verificación con estos datos. Si crees que es un error, escríbenos. | rifadores |
| `VERIFICACION_YA_APROBADA` | Tu identidad ya está verificada. No tienes que repetirla. | rifadores |
| `VIN_INVALIDO` | El número de chasis tiene 17 caracteres. Llevas {len(vin)}. | rifas |
