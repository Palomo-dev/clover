# Códigos de error de la API de Clover

Generado por `backend/scripts/exportar_contrato.py` a partir del código. Formato de todo error:
`{"error": {"codigo": "…", "mensaje": "…", "detalles": {…}}}`. Las apps deciden por `codigo` (estable)
y muestran `mensaje` (tuteando). Los mensajes con `{…}` llevan datos del caso. «en, pt»: el ejemplo ya está
traducido; los demás llegan en español (app/core/traducciones/errores.py).

| Código | Mensaje de ejemplo | Módulo | Traducido |
| --- | --- | --- | --- |
| `ACCION_DESCONOCIDA` | Esa acción no se puede pedir con doble aprobación. | aprobaciones |  |
| `ACCION_INVALIDA` | La acción no existe. | transparencia |  |
| `ACCION_NO_APLICA` | Esta partida no se resuelve con una devolución. | dinero_entrega |  |
| `ACCION_NO_ENCONTRADA` | No encontramos esa propuesta. | asistente |  |
| `ACCION_NO_PERMITIDA` | No se puede «{acc.value}» con el sorteo en «{ESTADOS_TEXTO[E(s.estado)]}». | transparencia |  |
| `ACCION_VENCIDA` | Esta propuesta venció. Pídela de nuevo. | asistente |  |
| `ACCION_YA_RESUELTA` | Esta propuesta ya se resolvió. | asistente |  |
| `ACTA_ANTES_DE_TIEMPO` | Podrás llenar el acta el día de la entrega. | dinero_entrega |  |
| `ACTA_DE_OTRO_PREMIO` | Ese serial es de {p.nombre if p else 'otro premio'}. Revisa cuál premio estás entregando. | dinero_entrega |  |
| `ACTA_FIRMADA` | El acta ya tiene las dos firmas. | transparencia |  |
| `ACTA_INCOMPLETA` | Te falta{'n' if len(faltan) > 1 else ''} {len(faltan)} dato{'s' if len(faltan) > 1 else ''} para  | dinero_entrega |  |
| `ACTA_NO_DISPONIBLE` | Podrás llenar el acta cuando la entrega esté confirmada con el ganador. | dinero_entrega, transparencia |  |
| `ACTA_NO_REGISTRADA` | El rifador todavía no registra el acta de entrega de este premio. | documentos |  |
| `ACTA_SOLO_CON_LOTERIA` | Esta rifa sale con un número al azar: descarga la prueba del sorteo. | documentos, soporte_control |  |
| `ACTO_NO_APLICA` | Esta rifa es «Verificada por Clover»: no lleva acto de una autoridad. Escribe el motivo. | transparencia |  |
| `ACTO_REQUERIDO` | Escribe el acto que autoriza el cambio, por ejemplo «Acto 0412 de 2026». | sorteos, transparencia |  |
| `ADAPTADOR_DESCONOCIDO` | CLOVER_TRN_SELLADOR={nombre} no existe. | adaptadores |  |
| `ADAPTADOR_NO_IMPLEMENTADO` | El sorteo con Chainlink VRF real no está construido: es la fase 3, que espera la respuesta de Coljuegos  | adaptadores |  |
| `ADJUNTO_INVALIDO` | Los adjuntos se suben primero a /archivos y se envía su referencia ARC-…. | asistente |  |
| `ADJUNTO_NO_ENCONTRADO` | No encontramos esa foto. | social_mensajes |  |
| `ALERTA_CERRADA` | Esta alerta ya se decidió. | soporte_control |  |
| `ALERTA_NO_ENCONTRADA` | No encontramos esa alerta. | soporte_control |  |
| `ALIAS_INVALIDO` | Usa letras, números, punto, guion o espacio en tu alias. | acceso, social_contenido | en, pt |
| `ALIAS_OCUPADO` | Ese alias ya existe. Prueba con otro. | social_contenido |  |
| `ALMACEN_NO_CONFIGURADO` | Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde. | archivos | en, pt |
| `ALMACEN_NO_DISPONIBLE` | No pudimos guardar ni leer el archivo ahora. Inténtalo más tarde. | archivos | en, pt |
| `ANTES_DE_LA_ENTREGA` | Podrás confirmarlo el día acordado para la entrega. | dinero_entrega | en, pt |
| `APELACION_CORTA` | Cuéntanos con al menos 20 caracteres por qué apelas. | social_mensajes |  |
| `APELACION_LARGA` | La apelación puede tener hasta 1.000 caracteres. | social_mensajes |  |
| `APELACION_NO_ENCONTRADA` | No encontramos esa apelación. | social_mensajes |  |
| `APP_DESCONOCIDA` | La app debe ser «compradores» o «rifadores». | asistente |  |
| `APROBACION_NO_ENCONTRADA` | No encontramos esa aprobación. | aprobaciones, rifas |  |
| `APROBACION_PENDIENTE` | Ya hay un pedido pendiente sobre esto ({ya.codigo}). Resuélvelo o retíralo antes de pedir otro. | aprobaciones, breb |  |
| `APROBO_LA_RIFA` | Quien aprobó esta rifa no puede armar su sorteo. Pídeselo a otra persona del equipo. | transparencia |  |
| `ARCHIVOS_INVALIDOS` | Sube las fotos del documento antes de leerlas. | jugadores | en, pt |
| `ARCHIVO_DEMASIADO_GRANDE` | El archivo pesa más de {texto} MB. Sube uno más liviano. | archivos | en, pt |
| `ARCHIVO_EN_USO` | Este archivo ya hace parte de algo que enviaste a revisión o de una entrega y no se puede borrar. | archivos | en, pt |
| `ARCHIVO_INVALIDO` | Sube el archivo antes de guardarlo. | archivos, identidad, rifadores, social_contenido, social_mensajes | en, pt |
| `ARCHIVO_MUY_GRANDE` | El PDF de un boleto pesa menos de 5 MB. | breb, transparencia |  |
| `ARCHIVO_NO_ENCONTRADO` | No encontramos ese archivo. | regalos |  |
| `ARCHIVO_NO_ES_BOLETO` | Este archivo no es un boleto de Clover o le faltan los datos de verificación. | transparencia |  |
| `ARCHIVO_REQUERIDO` | Sube la declaración firmada. | dinero_entrega, transparencia | en, pt |
| `ARCHIVO_VACIO` | El archivo está vacío. Elige otro. | archivos | en, pt |
| `AREA_INVALIDA` | Elige a qué área escalas. | soporte_control |  |
| `AREA_NO_ENCONTRADA` | Esa área no existe. | revision_automatica |  |
| `AREA_YA_APAGADA` | {NOMBRE_AREA[a]} ya está apagada. | revision_automatica |  |
| `ARMADO_FUERA_DE_HORA` | El sorteo se arma entre las {comun.fecha_hora(desde)} y las {comun.fecha_hora(hasta)}. | transparencia |  |
| `ASIENTO_DESCUADRADO` | El asiento contable no cuadra. | pagos |  |
| `ASISTENTE_NO_DISPONIBLE` | El asistente no está disponible ahora. Intenta de nuevo más tarde. | asistente |  |
| `ASISTENTE_OCUPADO` | El asistente está atendiendo a muchas personas. Inténtalo en unos segundos. | asistente |  |
| `AUTOEXCLUSION_DE_OTRA_CUENTA` | La activaste en tu otra cuenta. Entra con ella para volver. | juego_responsable |  |
| `AUTOEXCLUSION_FALLO` | No pudimos activarla. Mientras lo arreglamos, tu cuenta queda en pausa por 24 horas. Intenta otra vez. | juego_responsable |  |
| `AUTOEXCLUSION_NO_ENCONTRADA` | No tienes una autoexclusión. | documentos, juego_responsable |  |
| `AUTOEXCLUSION_NO_SE_ACORTA` | La que tienes va {hasta}. Solo se puede alargar. | juego_responsable |  |
| `AUTOEXCLUSION_VIGENTE` | Puedes pedir volver desde el {comun.dia_largo(ex.minimo_hasta)}. Nadie la puede acortar. | juego_responsable |  |
| `AUTOMATICA_NO_PERMITIDA` | Solo hay respuestas automáticas en chats con un rifador, en su nombre. | social_mensajes |  |
| `AUTORIZACION_DATOS_REQUERIDA` | Autoriza el tratamiento de datos para seguir. | rifadores | en, pt |
| `AUTORIZACION_REQUERIDA` | Necesitamos tu autorización para crear la cuenta. | acceso | en, pt |
| `AVISOS_SIN_CONFIGURAR` | Los avisos de video no están configurados. | transparencia |  |
| `AVISO_INVALIDO` | El aviso está incompleto. | dinero_entrega, transparencia |  |
| `AVISO_NO_ENCONTRADO` | No encontramos ese aviso. | avisos |  |
| `BANCO_NO_COINCIDE` | Ese no es el banco. | rifadores |  |
| `BANCO_NO_CONFIGURADO` | Los desembolsos reales todavía no están disponibles. Falta integrar el banco. | dinero_entrega |  |
| `BANCO_REQUERIDO` | Elige el banco. | rifadores | en, pt |
| `BANCO_SIN_FORMATO` | Todavía no sabemos leer los avisos de {PENDIENTES.get(clave, 'ese banco')}.  | breb |  |
| `BIOMETRIA_SIN_AUTORIZAR` | Autoriza comparar tu rostro con la cédula para seguir. También puedes hacerlo con una persona. | identidad |  |
| `BLOQUEADO_EN_CORRECCION` |  | rifas |  |
| `BLOQUEO_NO_ENCONTRADO` | Esa cuenta no tiene un bloqueo vigente. | soporte_control |  |
| `BLOQUES_DEMASIADOS` | Pide como máximo {_miles(MAX_BLOQUES)} bloques: usa un tamaño de bloque mayor. | boletos |  |
| `BOLETOS_INVALIDOS` | Elige boletos de una sola rifa. | dinero_entrega |  |
| `BOLETO_GANADOR_FRENADO` | El boleto que ganó está frenado: su pago no aparece en el extracto del banco. Aclárenlo en Finanzas, en  | sorteos |  |
| `BOLETO_NO_ENCONTRADO` | No encontramos ese boleto. | boletos, dinero_entrega, transparencia | en, pt |
| `BOLETO_YA_EN_DEVOLUCION` | Ese boleto ya está en la devolución {dev.codigo}. | dinero_entrega |  |
| `BOVEDA_NO_ABRE` | Falta en CLOVER_BOVEDA_CLAVES una clave que todavía se usa. | identidad, rifadores |  |
| `BREB_CERRADA` | Ese pago ya se cerró. Si transferiste, te devolvemos tu plata. | breb | en, pt |
| `BREB_EN_REVISION` | Tu transferencia llegó y la estamos revisando. Espera la respuesta. | breb | en, pt |
| `BREB_MUCHAS_ESPERANDO` | Ya tienes varias transferencias esperando. Termina una o elige otra forma de pagar. | breb | en, pt |
| `BREB_NO_DISPONIBLE` | Ahora no se puede pagar con llave Bre-B. Elige otra forma de pagar. | breb | en, pt |
| `BREB_OCUPADA` | Ahora hay muchas personas pagando este valor con llave. Espera unos minutos o elige otra forma de pagar. | breb | en, pt |
| `BREB_SIN_LISTO` | Todavía no se puede prender. {' '.join(falta)} | breb |  |
| `BREB_SIN_TIEMPO` | Ya no alcanza el tiempo para transferir. Elige otra forma de pagar. | breb | en, pt |
| `BREB_YA_TRANSFERISTE` | Nos dijiste que ya transferiste y estamos buscando tu plata. Espera un momento antes de pagar otra vez. | breb | en, pt |
| `BUSQUEDA_CORTA` | Escribe al menos {minimo} letras. | social_contenido, social_mensajes |  |
| `CAMBIO_CON_DOS_FIRMAS` | Esta rifa tiene autorización: el cambio de fecha lleva el acto y la firma de otra persona. | sorteos |  |
| `CAMBIO_ENTRE_TANTO` | El valor cambió después de este pedido. Recházalo y pide uno nuevo sobre el valor vigente. | soporte_control |  |
| `CAMBIO_INVALIDO` | De un país cambian la autoridad, el idioma legal y el estado. | soporte_control |  |
| `CAMBIO_NO_PERMITIDO` | Una expulsión se confirma o se levanta (con doble aprobación). | social_mensajes |  |
| `CAMBIO_POSTERIOR` | La descripción cambió después. Edítala desde el paso Premio. | asistente |  |
| `CAMBIO_REQUERIDO` | Di qué cambia. | soporte_control |  |
| `CAMPO_REQUERIDO` | Escribe el NIT. | rifadores | en, pt |
| `CANAL_CERRADO` | Este canal está cerrado. Los compradores pueden seguir leyéndolo. | social_mensajes |  |
| `CANAL_INVALIDO` | Elige correo o celular. | acceso | en, pt |
| `CANAL_NO_DISPONIBLE` | Por ahí no podemos enviarte este código. Usa el otro medio. | acceso, social_mensajes | en, pt |
| `CANAL_NO_ENCONTRADO` | No encontramos el canal de esa rifa. | social_mensajes |  |
| `CASILLAS_SIN_MARCAR` | Marca las dos casillas para seguir. | rifas | en, pt |
| `CASO_CERRADO` | Este caso ya está cerrado. Si necesitas algo más, abre uno nuevo. | soporte_control |  |
| `CASO_EN_OTRO_PASO` |  | respaldo |  |
| `CASO_NO_ENCONTRADO` | No encontramos ese caso. | asistente, respaldo, soporte_control |  |
| `CASO_RESUELTO` | Este caso ya se resolvió. | asistente |  |
| `CASO_YA_ABIERTO` | Ya hay un caso abierto: {t.caso}. | breb |  |
| `CASO_YA_RESUELTO` | Este certificado ya se revisó. | rifadores, rifas |  |
| `CATEGORIA_INCOMPLETA` | Para agregar una categoría escribe su nombre, su grupo (código) y el nombre del grupo. | soporte_control |  |
| `CATEGORIA_INVALIDA` | Elige una categoría de la lista. | social_mensajes |  |
| `CATEGORIA_NO_PERMITIDA` | Elige una categoría de la lista: {opciones}. | catalogo | en, pt |
| `CATEGORIA_REPETIDA` | Ya existe una categoría con ese nombre. | soporte_control |  |
| `CATEGORIA_REQUERIDA` | Elige de qué es el grupo: así lo encuentra la gente a la que le gusta. | social_mensajes |  |
| `CEDULA_INVALIDA` | Revisa la cédula: escribe solo los números, sin letras. | rifadores | en, pt |
| `CEDULA_YA_REGISTRADA` | Esta cédula ya tiene una cuenta de rifador. Ingresa con esa cuenta o escríbenos. | rifadores | en, pt |
| `CEDULA_YA_VERIFICADA` | Esta cédula ya está verificada en otra cuenta. Rechaza esta. Si la otra no es de esa persona,  | rifadores |  |
| `CELULAR_INVALIDO` | Escribe un celular de 10 cifras que empiece por 3. | acceso | en, pt |
| `CERTIFICACION_REQUERIDA` | Sube la certificación bancaria. | rifadores | en, pt |
| `CERTIFICADO_EN_REVISION` | Ya estamos revisando el certificado que mandaste. | rifadores |  |
| `CERTIFICADO_NO_ENCONTRADO` | No encontramos ese certificado. | rifadores |  |
| `CERTIFICADO_NO_SIRVE` | {titulo}. {que_hacer} | identidad |  |
| `CERTIFICADO_REPETIDO` | Ese archivo ya lo habías mandado. Sube el nuevo. | rifadores |  |
| `CERTIFICADO_REQUERIDO` | Sube el certificado de Cámara de Comercio. | rifadores | en, pt |
| `CERTIFICADO_SOLO_EMPRESAS` | Este certificado solo lo mandan las empresas. | rifadores |  |
| `CIERRE_ANTICIPADO` | Todavía no puedes cerrar las ventas. Cierran {texto}. | sorteos |  |
| `CIERRE_VENTAS_PASADO` | Ya pasó el cierre de ventas de esta rifa. No se puede publicar. | rifas | en, pt |
| `CIUDAD_LARGA` | Máximo {CIUDAD_MAXIMO} caracteres. | rifadores | en, pt |
| `CLOVER_YA_COMPRO` | Clover ya compró tu premio y acuerda la entrega contigo. | dinero_entrega | en, pt |
| `COBRO_INVALIDO` | El rifador debe {formato_pesos(debe, rifa.moneda)}. | respaldo |  |
| `CODIGOS_REQUERIDOS` | Envía al menos un código de rifa. | asistente |  |
| `CODIGO_AGOTADO` | Ese código ya no sirve. Pide otro. | pagos | en, pt |
| `CODIGO_BLOQUEADO` | El código se bloqueó por intentos fallidos. Pídele a quien ganó que genere uno nuevo en su app. | dinero_entrega |  |
| `CODIGO_DEL_PAGO` |  | pagos |  |
| `CODIGO_DE_OTROS_DATOS` | Cambiaste los datos después de pedir el código. Pide uno nuevo. | acceso | en, pt |
| `CODIGO_INCORRECTO` | El código no es correcto. Te quedan {restantes} intentos. | acceso, respaldo | en, pt |
| `CODIGO_INEXISTENTE` | Pide un código nuevo para seguir. | acceso | en, pt |
| `CODIGO_INVALIDO` | Escribe el código completo: CLV-0000-XXXX. | boletos, dinero_entrega, soporte_control | en, pt |
| `CODIGO_NO_DISPONIBLE` | Este premio ya no necesita código: está entregado o prescrito. | dinero_entrega | en, pt |
| `CODIGO_NO_ENCONTRADO` | No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o  | boletos, transparencia | en, pt |
| `CODIGO_NO_GENERADO` | No pudimos generar el código del boleto. | boletos, dinero_entrega |  |
| `CODIGO_REQUERIDO` | Escribe el código que te enviamos. | rifadores | en, pt |
| `CODIGO_VENCIDO` | Este código venció. Pide uno nuevo. | acceso, dinero_entrega, respaldo | en, pt |
| `CODIGO_YA_USADO` | Ya entregaste tu código al recibir el premio. | dinero_entrega | en, pt |
| `COMBO_CON_VARIOS_PREMIOS` | Este combo tiene {len(lista)} premios. Quita los demás y deja uno solo. | rifas | en, pt |
| `COMBO_LLENO` | Llegaste a los {maximo} premios, el máximo. | rifas | en, pt |
| `COMENTARIO_CON_CONTACTO` | Quita el teléfono, la cuenta o el enlace. En el en vivo no se comparten datos de contacto ni de pago. | en_vivo | en, pt |
| `COMENTARIO_LARGO` | El comentario puede tener hasta 200 caracteres. | dinero_entrega, en_vivo |  |
| `COMENTARIO_NO_ENCONTRADO` | Ese comentario ya no está. | en_vivo | en, pt |
| `COMENTARIO_VACIO` | Escribe un comentario. | en_vivo | en, pt |
| `COMPRA_ANULADA` | Los boletos de esta compra se anularon: ya no tiene comprobante de compra. | documentos |  |
| `COMPRA_MINIMA` | En esta rifa la compra mínima es de {rifa.compra_minima} boletos ({formato_pesos(pago, rifa.moneda)}).  | boletos | en, pt |
| `COMPRA_MINIMA_INVALIDA` |  | rifas |  |
| `COMPRA_MINIMA_SIN_VENTA` | La compra mínima se baja mientras la rifa está en venta. | rifas |  |
| `COMPRA_MINIMA_SOLO_BAJA` | Con la rifa en venta, el mínimo solo puede bajar. | rifas |  |
| `COMPRA_NO_POR_APROBAR` | Esta compra ya no espera la segunda aprobación. | respaldo |  |
| `COMPRA_SIN_BOLETOS` | Este pago todavía no tiene boletos. | documentos |  |
| `COMPROBACIONES_INCOMPLETAS` | Confirma cada comprobación del rifador y del premio antes de aprobar. | rifas |  |
| `COMPROBANTE_NO_DISPONIBLE` | Este comprobante todavía no existe. Aparece cuando se complete el paso. | soporte_control |  |
| `COMPROMISO_REQUERIDO` | Marca que lo entregas en {dias} días. | regalos |  |
| `COMPROMISO_SIN_ACEPTAR` | Lee el compromiso y marca que lo aceptas. | respaldo |  |
| `CONDICION_REQUERIDA` | Elige en qué se equivocó. | revision_automatica |  |
| `CONFIRMACION_REQUERIDA` | Para seguir, confirma con el botón. | asistente, dinero_entrega, rifadores, social_contenido |  |
| `CONFIRMACION_YA_PEDIDA` | Ya le pediste a esa persona que confirme este sorteo. | sorteos |  |
| `CONTACTO_RECIEN_CAMBIADO` | Cambiaste tu contacto hace poco. Por seguridad, podrás hacer esto desde el {dia:%d/%m/%Y}. | acceso | en, pt |
| `CONTRACARGO_ABIERTO` | La rifa tiene un contracargo abierto. Resuélvelo antes de pagar. | dinero_entrega |  |
| `CONTRACARGO_NO_ENCONTRADO` | No encontramos ese contracargo. | dinero_entrega |  |
| `CONTRACARGO_SIN_RESPUESTA` | Un contracargo sin respuesta no se puede ganar. | dinero_entrega |  |
| `CONTRASENA_CORTA` | La contraseña debe tener al menos {PANEL_CONTRASENA_MINIMO} caracteres. | acceso |  |
| `CONVERSACION_CERRADA` | Esta conversación está cerrada. | social_mensajes |  |
| `CONVERSACION_CONSIGO` | No puedes escribirte a ti mismo. | social_mensajes |  |
| `CONVERSACION_NO_ENCONTRADA` | No encontramos esa conversación. | asistente |  |
| `COORDINACION_NO_DISPONIBLE` |  | dinero_entrega |  |
| `COPIA_NO_ENCONTRADA` | No encontramos esa copia. | sorteos |  |
| `CORRECCION_IGUAL` | La respuesta corregida tiene que ser distinta de la original. | asistente |  |
| `CORRECCION_LARGA` | La respuesta corregida puede tener hasta 600 caracteres. | asistente |  |
| `CORRECCION_NO_CUMPLE` | La respuesta corregida también tiene que cumplir las reglas del asistente. | asistente |  |
| `CORRECCION_NO_ENCONTRADA` | Este sorteo no tiene una corrección esperando aprobación. | sorteos |  |
| `CORRECCION_NO_PERMITIDA` | La rifa ya avanzó a la entrega del premio: su resultado no se corrige desde Sorteos. | sorteos |  |
| `CORRECCION_PENDIENTE` | El resultado de esta rifa tiene una corrección esperando la segunda aprobación. Liquida después. | sorteos |  |
| `CORREO_DESCONECTADO` | Ese correo ya está desconectado. | breb |  |
| `CORREO_INVALIDO` | Escribe un correo válido, por ejemplo nombre@correo.com. | acceso | en, pt |
| `CORREO_NO_ENCONTRADO` | No encontramos ese correo. | breb |  |
| `CORREO_NO_ENVIADO` | No pudimos enviarte el código. Inténtalo de nuevo en un momento. | acceso | en, pt |
| `CORREO_REBOTA` | Ese correo nos devuelve los mensajes. Revísalo o usa otro. | acceso | en, pt |
| `CORREO_SIN_BLOQUEO` | Ese correo no está bloqueado. | avisos |  |
| `CORREO_SIN_PROBAR` | Ese correo ya no espera aprobación. | breb |  |
| `CORREO_YA_CONECTADO` | Ese correo ya está conectado para ese banco. | breb |  |
| `CORTE_EN_EL_FUTURO` | El {comun.fecha_txt(fecha)} todavía no llega. Elige hoy o un día anterior. | dinero_entrega |  |
| `CORTE_SIN_LEER` | Todavía no hemos leído ningún corte de la pasarela. | documentos |  |
| `COTIZACION_CAMBIO` | La cotización cambió después de la primera aprobación. Revísala otra vez. | respaldo |  |
| `COTIZACION_SUPERA_RESPALDO` | El respaldo cubre {formato_pesos(declarado, rifa.moneda)} por este premio. Cotiza el mismo en otra  | respaldo |  |
| `CREDENCIALES_INVALIDAS` |  | acceso |  |
| `CUENTAS_NO_CUADRAN` | Las cuentas de este documento no cuadran. Escríbenos y lo revisamos. | documentos |  |
| `CUENTAS_REQUERIDAS` | Elige qué cuentas bloqueas. | soporte_control |  |
| `CUENTA_AUTOEXCLUIDA` | Tienes la autoexclusión activa: ya no puedes comprar. | juego_responsable |  |
| `CUENTA_BANCARIA_NO_ENCONTRADA` | No encontramos esa cuenta bancaria. | rifadores |  |
| `CUENTA_BANCARIA_REEMPLAZADA` | El rifador ya cambió esta cuenta. Revisa la nueva. | rifadores |  |
| `CUENTA_BANCARIA_YA_REVISADA` | Esta cuenta ya está confirmada. | rifadores |  |
| `CUENTA_BLOQUEADA` | Bloqueamos el ingreso por {minutos} minutos después de  | acceso |  |
| `CUENTA_BLOQUEADA_POR_REVISION` | Tu cuenta está bloqueada mientras revisamos un caso. Si es un error, comunícate con soporte de Clover. | acceso | en, pt |
| `CUENTA_CON_BOLETOS` | No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una  | acceso | en, pt |
| `CUENTA_CON_RIFAS` | No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte. | acceso | en, pt |
| `CUENTA_DEL_EQUIPO` | Esa es una cuenta del equipo del panel: su acceso se cambia en Configuración, no aquí. | soporte_control |  |
| `CUENTA_EXPULSADA` | Tu cuenta de Clover está cerrada por una expulsión. Tus boletos vigentes siguen siendo válidos para el  | acceso, social_mensajes | en, pt |
| `CUENTA_FUERA_DE_LA_ALERTA` | Solo puedes bloquear desde aquí las cuentas que están en la alerta. | soporte_control |  |
| `CUENTA_NO_VERIFICADA` | La cuenta bancaria del rifador no está verificada. No se puede pagar. | dinero_entrega |  |
| `CUENTA_REQUERIDA` | Elige a qué cuenta de la alerta le propones la advertencia. | soporte_control |  |
| `CUENTA_SIN_NUMERO` | De esta cuenta no tenemos el número completo. Pídele al rifador que la registre otra vez. | rifadores |  |
| `CUENTA_SUSPENDIDA` | Tu cuenta está suspendida mientras revisamos un caso. Por ahora no puedes comprar boletos, crear ni  | acceso, en_vivo, social_mensajes | en, pt |
| `CUENTA_YA_BLOQUEADA` | Esa cuenta ya está bloqueada. | soporte_control |  |
| `CUENTA_YA_REGISTRADA` | Ya registraste tu cuenta bancaria. | rifadores | en, pt |
| `CUPO_DE_ARCHIVOS_LLENO` | Llegaste al tope de {texto} de archivos guardados. Escríbele a soporte para seguir subiendo. | archivos |  |
| `CURSOR_INVALIDO` | La lista cambió. Vuelve a cargarla desde el principio. | social_contenido |  |
| `DATOS_DEL_PAGO` |  | pagos |  |
| `DATOS_DE_TARJETA` |  | asistente |  |
| `DATOS_EVIDENCIA_LARGOS` | Los datos del documento son demasiado largos. | rifas |  |
| `DATOS_INCOMPLETOS` | Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento. | asistente, boletos | en, pt |
| `DATOS_INVALIDOS` | Revisa {campo}: debe tener entre {minimo} y {maximo} caracteres. | acceso, archivos, boletos, breb | en, pt |
| `DATOS_JUGADOR_INCOMPLETOS` | Completa tu registro antes de confirmarlo. | jugadores | en, pt |
| `DATOS_JUGADOR_POR_ACTUALIZAR` | Han pasado 12 meses desde que confirmaste tus datos. Revísalos para seguir comprando. | jugadores | en, pt |
| `DATOS_NOMINATIVOS` | Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un  | acceso | en, pt |
| `DATO_INVALIDO` | Escríbelo como aparece en tu documento, sin números. | acceso, jugadores | en, pt |
| `DATO_REQUERIDO` | Falta un dato obligatorio del registro. | jugadores | en, pt |
| `DEBE_AL_RESPALDO` | Debes {formato_pesos(debe)} del premio que Clover compró por ti. Págalos para crear o  | respaldo |  |
| `DECISION_ABIERTA` | Ya hay una propuesta esperando la segunda firma. | transparencia |  |
| `DECISION_INVALIDA` | Elige aprobar o rechazar. | dinero_entrega, soporte_control |  |
| `DECISION_NO_ENCONTRADA` | No hay una propuesta abierta con ese número. | transparencia |  |
| `DECISION_PROPIA` | Este reporte es sobre ti: lo decide otra persona del equipo. | social_mensajes |  |
| `DECISION_SIN_APROBAR` | El acta sale cuando la segunda persona aprueba el pedido. | documentos |  |
| `DECLARACION_NO_DISPONIBLE` | Disponible cuando acuerden la entrega. | dinero_entrega | en, pt |
| `DECLARACION_YA_RECIBIDA` | Ya recibimos la declaración. Clover la está revisando. | dinero_entrega | en, pt |
| `DEMASIADAS_CONEXIONES` | Ya tienes otras conexiones en vivo abiertas. Cierra alguna e intenta de nuevo. | social_mensajes |  |
| `DEMASIADAS_CONSULTAS` | Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo. | core | en, pt |
| `DEMASIADAS_EVIDENCIAS` | Puedes adjuntar hasta {max_ev} capturas. | social_mensajes |  |
| `DEMASIADAS_FOTOS` | Puedes subir hasta {FOTOS_MAXIMO} fotos. | rifas | en, pt |
| `DEMASIADAS_INVITACIONES` | Puedes enviar hasta {maximo} invitaciones al día. | social_mensajes |  |
| `DEMASIADAS_NOVEDADES` | Puedes publicar hasta {tope} novedades al día. Mañana puedes seguir. | social_mensajes |  |
| `DEMASIADAS_PREGUNTAS` | Hiciste muchas preguntas en poco tiempo. Intenta más tarde. | social_contenido |  |
| `DEMASIADAS_SOLICITUDES` | Puedes pedir entrar hasta a {maximo} grupos al día. | social_mensajes |  |
| `DEMASIADOS_ADJUNTOS` | Puedes enviar hasta {max_adj} fotos por mensaje. | social_mensajes, soporte_control |  |
| `DEMASIADOS_APARTADOS` |  | boletos |  |
| `DEMASIADOS_ENVIOS` | Pediste muchos códigos hoy. Inténtalo mañana. | acceso | en, pt |
| `DEMASIADOS_INTENTOS` | Hiciste demasiados intentos. Espera {minutos} minutos. | acceso, respaldo | en, pt |
| `DEMASIADOS_INTERESES` | Elige hasta {MAX_INTERESES} intereses. | acceso | en, pt |
| `DEMASIADOS_MENSAJES` | Enviaste muchos mensajes seguidos. Espera un minuto y vuelve a intentarlo. | social_mensajes |  |
| `DEMASIADOS_REPORTES` | Enviaste muchos reportes hoy. Vuelve a intentarlo mañana. | social_mensajes |  |
| `DEMASIADOS_SEGUIMIENTOS` | Seguiste a muchas personas hoy. Mañana puedes seguir a más. | social_contenido |  |
| `DEPARTAMENTO_INVALIDO` | El departamento va con su código DANE de 2 cifras (05, 11…). | jugadores |  |
| `DERECHOS_SIN_PAGAR` | Esta rifa todavía no tiene derechos de explotación pagados. | documentos |  |
| `DESCRIPCION_CON_ENLACE` | Quita el enlace. Tu perfil no puede llevar enlaces. | rifadores | en, pt |
| `DESCRIPCION_CON_TELEFONO` | Quita el número de teléfono. Los datos de contacto no se publican en Clover. | rifadores | en, pt |
| `DESCRIPCION_LARGA` | Máximo {DESCRIPCION_MAXIMO} caracteres. Llevas {len(texto)}. | rifadores, social_mensajes | en, pt |
| `DESEMBOLSO_NO_ENCONTRADO` | Esta rifa todavía no tiene liquidación: el desembolso se arma al liquidarla. | dinero_entrega |  |
| `DESEMBOLSO_NO_POR_APROBAR` | Este desembolso no está esperando aprobación. | dinero_entrega |  |
| `DESEMBOLSO_NO_RETENIDO` | El desembolso no está retenido. | dinero_entrega |  |
| `DESEMBOLSO_RETENIDO` | El desembolso está retenido. Libéralo antes de seguir. | dinero_entrega |  |
| `DESEMBOLSO_YA_ENVIADO` | La orden ya va para el banco: no se puede retener desde el panel. | dinero_entrega |  |
| `DESEMBOLSO_YA_PEDIDO` | Este desembolso ya está pedido. | dinero_entrega |  |
| `DESHACER_VENCIDO` | Ya no se puede deshacer esta aprobación. Si hace falta, retira el video. | social_contenido |  |
| `DESISTIMIENTO_NO_PERMITIDO` | Solo se desiste del trámite de una rifa aprobada o radicada. | rifas |  |
| `DESPUES_DEL_CIERRE` | A esa hora ya habrán cerrado las ventas de tu rifa. | en_vivo | en, pt |
| `DESTINO_DESCONOCIDO` | Elige a quién se escala. | asistente |  |
| `DESTINO_EN_USO` | Ese {dato} ya es de otra cuenta. Usa otro o ingresa con esa cuenta. | acceso | en, pt |
| `DESTINO_NO_APLICA` | «Reportes» solo aplica a respuestas automáticas. | asistente |  |
| `DESTINO_REQUERIDO` | Dinos con quién quieres hablar. | social_mensajes |  |
| `DETALLE_LARGO` | Escribe máximo 200 caracteres. | regalos | en, pt |
| `DETALLE_MUY_LARGO` | Cuéntanos lo que pasó en hasta 500 caracteres. | social_mensajes |  |
| `DETALLE_NO_ENCONTRADO` | No encontramos eso en lo que te gusta. | social_contenido |  |
| `DEVOLUCION_NO_ENCONTRADA` | No encontramos esa devolución. | dinero_entrega |  |
| `DEVOLUCION_NO_FALLIDA` | Solo se reintenta una devolución que falló en la pasarela. | dinero_entrega |  |
| `DEVOLUCION_NO_HECHA` | Este pago no tiene una devolución hecha. | documentos |  |
| `DEVOLUCION_NO_POR_APROBAR` | Esta devolución no espera aprobación. | dinero_entrega |  |
| `DEVOLUCION_NO_RETENIBLE` | Solo se retiene una devolución que espera aprobación. | dinero_entrega |  |
| `DEVOLUCION_NO_RETENIDA` | La devolución no está retenida. | dinero_entrega |  |
| `DEVOLUCION_RETENIDA` | La devolución está retenida. | dinero_entrega |  |
| `DEVOLUCION_SIN_RIFA` | Esta devolución no dice de qué rifa es. | documentos |  |
| `DIA_INVALIDO` | El día de juego va de 0 (lunes) a 6 (domingo). | soporte_control |  |
| `DIA_SIN_COMPARAR` | Ese día todavía no termina. | breb |  |
| `DIRECCION_INVALIDA` | Escribe la dirección completa, con ciudad. | dinero_entrega | en, pt |
| `DISPOSITIVO_NO_ENCONTRADO` | No encontramos ese dispositivo en tu cuenta. | acceso | en, pt |
| `DOCUMENTO_DISTINTO` | Tus boletos están a nombre de otro documento. Escríbenos para cambiarlo. | jugadores | en, pt |
| `DOCUMENTO_EN_USO` | Ese documento ya está registrado en otra cuenta. | jugadores | en, pt |
| `DOCUMENTO_INVALIDO` | Escribe solo números, sin puntos ni espacios. | acceso | en, pt |
| `DOCUMENTO_NO_EDITABLE` | Tu documento ya está registrado y no se puede cambiar desde aquí. Escríbenos a soporte. | acceso | en, pt |
| `DOCUMENTO_NO_SIRVE` | {titulo}. {detalle or que_hacer} | identidad |  |
| `DOCUMENTO_VENCIDO` | Tu documento está vencido. Renuévalo para jugar. | jugadores | en, pt |
| `DOCUMENTO_YA_REGISTRADO` | Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta. | acceso | en, pt |
| `DURACION_INVALIDA` | Elige una duración de la lista:  | social_mensajes |  |
| `ELIGE_EL_NUMERO` | Elige cuál es el número. | sorteos |  |
| `ENLACE_INVALIDO` | Pega el enlace de la sala: empieza por https://. | rifadores, soporte_control, sorteos |  |
| `ENLACE_NO_VALIDO` | Este enlace ya no sirve. Pide uno nuevo a quien te invitó. | social_mensajes |  |
| `ENTRADA_INVALIDA` | Elige quién puede entrar al grupo. | social_mensajes |  |
| `ENTREGA_ABIERTA` | Faltan {len(faltan)} premios por entregar. No se paga por partes. | dinero_entrega |  |
| `ENTREGA_CERRADA` | La entrega ya está cerrada. | dinero_entrega, respaldo |  |
| `ENTREGA_EN_DUDA` | Quien ganó dice que el premio llegó mal. Valida primero el acta en Entregas. | respaldo |  |
| `ENTREGA_NO_CERRABLE` | Solo se cierra una entrega con el acta registrada y por revisar. | dinero_entrega |  |
| `ENTREGA_NO_ENCONTRADA` | Esta rifa todavía no tiene un premio por entregar. | documentos |  |
| `ENTREGA_NO_PAUSABLE` | La entrega ya está en pausa, cerrada o no existe. | dinero_entrega |  |
| `ENTREGA_NO_PAUSADA` | La entrega no está en pausa. | dinero_entrega |  |
| `ENTREGA_PAUSADA` | La entrega está en pausa mientras Clover revisa un caso. Te avisamos cuando siga. | dinero_entrega, respaldo | en, pt |
| `ENTREGA_SIN_ACTA` | Solo se pide corrección de un acta registrada y por revisar. | dinero_entrega |  |
| `ENTREGA_SIN_CUMPLIR` | Clover está respondiendo por un premio que no entregaste. Mientras dure el caso no puedes  | respaldo |  |
| `EN_VIVO_ABIERTO` | Ya estás saliendo en vivo con esta rifa. | en_vivo | en, pt |
| `EN_VIVO_CERRADO` | Ese en vivo ya terminó. | en_vivo |  |
| `EN_VIVO_CORTADO` | Clover cerró tu último en vivo. Escríbenos por soporte para que otra persona lo revise. | en_vivo | en, pt |
| `EN_VIVO_NO_ENCONTRADO` | No encontramos ese en vivo. | en_vivo |  |
| `EN_VIVO_SALIENDO` | Ya estás saliendo en vivo. Espera unos segundos. | en_vivo | en, pt |
| `EQUIVALENTE_VALE_MENOS` | El premio equivalente debe valer {formato_pesos(declarado, rifa.moneda)} o más. Escribe su valor  | respaldo |  |
| `ERROR_INTERNO` | No pudimos guardar el archivo. Inténtalo de nuevo. | archivos | en, pt |
| `ESCENARIO_INVALIDO` | Ese escenario del proveedor simulado no existe. | dinero_entrega |  |
| `ESCENARIO_SOLO_EN_ENSAYO` | El escenario de la verificación solo existe en el entorno de ensayo. | rifadores, rifas |  |
| `ESCRITURA_SIN_RADICAR` | Solo se da más plazo con la escritura firmada y radicada en registro. | dinero_entrega |  |
| `ESCRITURA_YA_FIRMADA` | La escritura ya está firmada: no hace falta otra cita. | dinero_entrega |  |
| `ESPERA_INVALIDA` | Se puede seguir esperando hasta las {comun.hora_seg(maximo)} como máximo. | transparencia |  |
| `ESPERA_PARA_REENVIAR` | Puedes pedir otro código en {int(espera) + 1} segundos. | acceso, respaldo | en, pt |
| `ESTADO_INVALIDO` | Elige una pestaña de la lista. | social_mensajes, soporte_control, sorteos |  |
| `ES_TU_COMENTARIO` | Ese comentario es tuyo o de Clover. | en_vivo | en, pt |
| `ES_TU_EN_VIVO` | Este en vivo es tuyo. | en_vivo | en, pt |
| `EVENTO_NO_ENCONTRADO` | No encontramos ese registro de la bitácora. | auditoria |  |
| `EVIDENCIAS_SIN_REVISAR` | Marca «Revisé las dos nuevas evidencias» para dar la segunda aprobación. | sorteos |  |
| `EVIDENCIA_INVALIDA` | Elige al menos una evidencia de la lista. | dinero_entrega |  |
| `EVIDENCIA_NO_DISPONIBLE` | Esa evidencia no está disponible para este pago. | dinero_entrega |  |
| `EVIDENCIA_NO_ENCONTRADA` | No encontramos ese documento. | rifas |  |
| `EXPEDIENTE_SIN_ARMAR` | El expediente se arma cuando Clover aprueba la rifa. | documentos |  |
| `EXPLICACION_REQUERIDA` | Cuenta qué pasó con al menos 10 caracteres. | regalos |  |
| `EXPLICA_EL_EQUIVALENTE` | Explica por qué propones otro premio. | respaldo |  |
| `EXPORTACION_MUY_GRANDE` | Son {total} registros. Acota las fechas o los filtros para exportar como mucho {MAXIMO_EXPORTACION}. | auditoria, soporte_control, transparencia |  |
| `EXTRACTO_INVALIDO` |  | breb |  |
| `FACTURA_A_NOMBRE_DE_OTRO` |  | rifas |  |
| `FALLA_REQUERIDA` | Marca al menos un tipo de falla. | asistente |  |
| `FALTAN_FUENTES` | Falta capturar la fuente {' y la '.join(faltan)}. Hacen falta las dos para confirmar. | sorteos |  |
| `FALTA_ACEPTAR_LA_FECHA` | La lotería jugó el {dia:%d/%m/%Y} y la rifa dice {_dia(sorteo.fecha_sorteo):%d/%m/%Y}.  | sorteos |  |
| `FALTA_ACTA` | El rifador todavía no registra el acta de entrega. Pídesela antes de cancelar. | respaldo |  |
| `FALTA_COMPROBAR` | Confirma que lo pidió la propia persona. | juego_responsable |  |
| `FALTA_DECLARACION` | Sube primero tu declaración jurada firmada. | dinero_entrega |  |
| `FALTA_EL_ORIGINAL` | Primero carga el texto en el idioma legal del país. | internacional |  |
| `FALTA_EL_VIDEO` | Adjunta el video y le hago los subtítulos. | asistente |  |
| `FALTA_FECHA_PAPEL` | Escribe la fecha del documento, como aparece en él. | rifas |  |
| `FALTA_LA_OTRA_FUENTE` | Con una sola fuente no se confirma: abre la fuente {otra} y escribe lo que ves. | sorteos |  |
| `FALTA_LIMITE_EN_MONEDA` | Tu límite está en otra moneda. Antes de comprar aquí, ponte uno en {moneda}. | juego_responsable |  |
| `FALTA_LIQUIDACION` | Primero liquida la rifa: la compra sale de lo vendido. | respaldo |  |
| `FALTA_PERFIL` | Completa tus datos antes de subir la factura. | rifas |  |
| `FALTA_REVISAR` | Marca que abriste las copias y comparaste con el video del sorteo. | sorteos |  |
| `FALTA_SERIAL` | Escribe el número de serie del premio. | rifas |  |
| `FALTA_VALOR_AVALUO` | Escribe el valor que dice el avalúo, en pesos. | rifas |  |
| `FALTA_VERIFICAR` | Primero pídele que confirme quién es. | juego_responsable, respaldo |  |
| `FARO_SIN_RESPUESTA` | El faro público de azar no responde. Intenta de nuevo en un minuto. | adaptadores |  |
| `FECHAS_INVALIDAS` | La fecha final va después de la inicial. | documentos, regalos |  |
| `FECHA_ANTES_DEL_CIERRE` | El sorteo tiene que ser después de cerrar las ventas. Elige otra fecha. | sorteos |  |
| `FECHA_CAMBIO_ENTRE_TANTO` | La fecha de la rifa cambió después de este pedido. Recházalo y pide uno nuevo. | sorteos |  |
| `FECHA_FUERA_DE_PLAZO` | La fecha debe ser antes del {comun.fecha_txt(limite + timedelta(days=1))}. | dinero_entrega |  |
| `FECHA_FUTURA` | La fecha de radicación no puede ser posterior a hoy. | rifas |  |
| `FECHA_IGUAL` | Esa es la fecha que ya tiene la rifa. | sorteos |  |
| `FECHA_INVALIDA` | Escribe la fecha como AAAA-MM-DD. | dinero_entrega, respaldo, soporte_control, transparencia |  |
| `FECHA_MUY_LEJOS` | Elige un día de los próximos 30 días. | en_vivo, sorteos | en, pt |
| `FECHA_NO_CAMBIA` | Solo se cambia la fecha de una rifa que está en venta o espera su sorteo. | sorteos |  |
| `FECHA_PASADA` | Elige desde hoy en adelante. | internacional, soporte_control, sorteos |  |
| `FECHA_REQUERIDA` | Elige la nueva fecha. | sorteos |  |
| `FECHA_SORTEO_FESTIVO` | El {normal:%d/%m/%Y} es festivo: la {lot.nombre} juega el {f.fecha:%d/%m/%Y}. Elige esa fecha. | catalogo |  |
| `FECHA_SORTEO_INVALIDA` | La {lot.nombre} juega los {dias[lot.dia_semana]}. Elige otra fecha. | catalogo | en, pt |
| `FECHA_SORTEO_MUY_CERCANA` | La fecha del sorteo debe estar a más de {params.dias_minimos_sorteo} días de hoy.  | catalogo | en, pt |
| `FECHA_SORTEO_NO_COINCIDE` | La fecha del sorteo de la lotería debe ser la del sorteo de esta rifa: {esperada:%d/%m/%Y}. | sorteos |  |
| `FILTRO_INVALIDO` | Elige «para_ti» o «siguiendo». | social_contenido, social_mensajes |  |
| `FIRMA_INVALIDA` | El mensaje no viene firmado por Amazon SNS. | avisos, dinero_entrega, pagos, transparencia |  |
| `FONDO_INSUFICIENTE` | El fondo tiene {formato_pesos(hay, rifa.moneda)} y esta compra necesita  | respaldo |  |
| `FORMATO_INVALIDO` | El formato es PDF, Excel o CSV. | documentos, soporte_control |  |
| `FORMATO_NO_DISPONIBLE` | Por ahora la bitácora se exporta solo en CSV | auditoria, soporte_control |  |
| `FOTO_ILEGIBLE` | No pudimos abrir la foto. Toma otra o sube un PDF. | archivos |  |
| `FOTO_INVALIDA` | La referencia de una foto es demasiado larga. | rifas |  |
| `FOTO_MUY_GRANDE` | La foto es demasiado grande. Toma otra o sube un PDF. | archivos, identidad |  |
| `FOTO_NO_ABRE` | No pudimos abrir la foto. Toma otra. | identidad |  |
| `FOTO_NO_ENCONTRADA` | Este perfil no tiene foto. | social_contenido, social_mensajes |  |
| `FOTO_YA_DECIDIDA` | Esta foto ya no está en revisión. | social_mensajes |  |
| `FRANJA_INVALIDA` | Elige una de las franjas disponibles. | dinero_entrega, respaldo | en, pt |
| `FRENO_FUERA_DE_HORA` | Este pago se podía frenar hasta las {hasta:%H:%M}. Si hay un problema, retenlo ya mismo. | dinero_entrega |  |
| `FUENTES_INCOMPLETAS` | La corrección lleva las dos fuentes nuevas: la 1 y la 2. | sorteos |  |
| `FUENTES_INVALIDAS` | Revisa las dos fuentes nuevas: cada una lleva fuente (1 o 2), nombre, premio mayor de 4 cifras,  | sorteos |  |
| `FUENTE_SIN_CAPTURA` | La fuente {fuente} todavía no está capturada: no hace falta pedir una nueva captura. | sorteos |  |
| `FUERA_DEL_LUGAR_DE_VENTA` | Esta rifa solo se vende {donde}.{tu_lugar} Puedes verla, pero no comprarla. | rifas | en, pt |
| `GANADOR_NO_ENCONTRADO` | No encontramos a esa persona en este regalo. | regalos |  |
| `GENERADOR_NO_DISPONIBLE` | El sorteo con número aleatorio no está disponible en este ambiente: falta conectar el generador real,  | adaptadores |  |
| `GIRO_YA_REGISTRADO` | El giro de los derechos de esta rifa ya está registrado. | dinero_entrega |  |
| `GNA_NO_DISPONIBLE` |  | transparencia |  |
| `GRUPO_EN_REVISION` | Este grupo está en revisión o cerrado. | social_mensajes |  |
| `GRUPO_LLENO` | Este grupo llegó al máximo de {maximo:,} miembros. | social_mensajes |  |
| `GRUPO_NO_PERMITIDO` | Elige un grupo de la lista de categorías. | rifas | en, pt |
| `HORA_DE_LA_LOTERIA` | Con lotería, la hora del sorteo es la de la lotería. | rifas | en, pt |
| `HORA_FUERA_DE_FRANJA` | El sorteo con número aleatorio se hace entre las {desde:%H:%M} y las {hasta:%H:%M}, hora de Colombia.  | rifas | en, pt |
| `HORA_INVALIDA` | Escribe la hora en formato HH:MM (24 horas). | soporte_control |  |
| `HORA_MUY_PRONTO` | Elige una hora con al menos 15 minutos de anticipación. | en_vivo | en, pt |
| `HORA_PASADA` | Elige una hora que todavía no haya pasado. | rifadores |  |
| `IDENTIDAD_REPETIDA` | Su cara se parece a la de otra cuenta. Compara las fotos: si son dos personas, márcalo y explica por  | rifadores |  |
| `IDENTIDAD_SIN_VERIFICAR` | Para salir en vivo primero verifica tu identidad. | en_vivo | en, pt |
| `IDIOMA_NO_DISPONIBLE` | Elige un idioma de la lista: español, inglés o portugués. | internacional | en, pt |
| `ID_CLIENTE_REPETIDO` | Ese identificador ya se usó en otra conversación. | social_mensajes |  |
| `IMEI_INVALIDO` | Ese IMEI no es válido. Son 15 números: marca *#06# en el celular y cópialo. | rifas |  |
| `INFORMACION_LIMITE` | Ya agregaste información {maximo} veces. Con eso resolvemos tu caso. | regalos |  |
| `INFORMACION_REQUERIDA` | Escribe algo o agrega una foto. | regalos |  |
| `INGRESO_CON_CONTRASENA` | Al panel se entra con usuario, contraseña y código. Usa la pantalla de ingreso del panel. | acceso |  |
| `INGRESO_SOLO_CORREO` | Por ahora el ingreso es solo con correo. | acceso, rifadores | en, pt |
| `INMUEBLE_CON_LIMITACIONES` | Un inmueble con hipoteca, embargo u otra limitación no se puede rifar. | rifas | en, pt |
| `INTENTO_CERRADO` | Este caso ya no espera una decisión. | juego_responsable |  |
| `INTENTO_INEXISTENTE` | Vuelve a escribir tu usuario y tu contraseña. | acceso |  |
| `INTENTO_NO_ENCONTRADO` | No encontramos ese caso. | juego_responsable |  |
| `INTERES_NO_PERMITIDO` | Elige tus intereses de la lista de categorías. | acceso | en, pt |
| `INVITACION_NO_ENCONTRADA` | No tienes una invitación a este grupo. | social_mensajes |  |
| `INVITADO_NO_ENCONTRADO` | Ese contacto no está en la lista de invitados. | piloto |  |
| `LA_LOTERIA_JUGO_OTRO_DIA` | La lotería jugó un día distinto al de la rifa. Acepta primero el cambio de día. | sorteos |  |
| `LECTOR_NO_CONFIGURADO` | Todavía no podemos leer tu documento automáticamente. Escribe tus datos a mano. | jugadores | en, pt |
| `LECTURA_NO_ENCONTRADA` | Esa lectura ya no está. Vuelve a tomar las fotos. | jugadores | en, pt |
| `LIMITES_NO_CUADRAN` | Es más que tu límite {del_} {nombre}: {_plata(otro.valor, moneda)}. | juego_responsable |  |
| `LIMITE_ASISTENTE` | Llegaste al límite del asistente de este mes. Vuelve a estar disponible el {rifas.fecha_txt(fin)}. | asistente |  |
| `LIMITE_DE_GASTO` |  | juego_responsable |  |
| `LIMITE_GRUPOS` | Ya creaste {maximo} grupos, el máximo. Para crear otro, cierra uno. | social_mensajes |  |
| `LIMITE_INVALIDO` | Escribe un límite entre $ 0 y $ 10.000.000. | asistente |  |
| `LIMITE_MENSAJES_DIA` | Llegaste al máximo de {maximo} mensajes de hoy con el asistente. Vuelve mañana. | asistente |  |
| `LIMITE_NO_ENCONTRADO` | No tienes un límite por {comun.NOMBRE_PERIODO[Periodo(periodo)]}. | juego_responsable |  |
| `LIMITE_NUMEROS` | Puedes elegir hasta {maximo} números por compra. | boletos | en, pt |
| `LIMITE_OBLIGATORIO` | Este límite es obligatorio hasta el {comun.fecha(limite.obligatorio_hasta)}. Bajarlo sí se puede. | juego_responsable |  |
| `LIQUIDACION_EXISTENTE` | Esta rifa ya tiene su liquidación. No se calcula dos veces. | sorteos |  |
| `LIQUIDACION_NO_ENCONTRADA` | Esta rifa todavía no tiene liquidación. Se calcula después del sorteo. | sorteos |  |
| `LISTA_MOTIVOS_DESCONOCIDA` | No existe la lista de motivos «{lista}». | catalogo |  |
| `LISTA_NO_SELLADA` | La lista de vendidos se sella al cierre de ventas. | transparencia |  |
| `LISTA_PRIVADA` | Solo tú ves quién te sigue. Los demás ven la cifra. | social_contenido |  |
| `LLAVE_INVALIDA` | Esa llave no parece completa. Escribe tu celular, tu correo, tu documento o tu llave con @. | breb | en, pt |
| `LLAVE_REQUERIDA` | Escribe a qué llave tuya te devolvemos la plata. | breb | en, pt |
| `LOTERIA_INCOMPLETA` | Para agregar una lotería escribe su nombre, el día y la hora de juego. | soporte_control |  |
| `LOTERIA_NO_HABILITADA` | Esa lotería no está habilitada. | catalogo | en, pt |
| `LOTE_NO_ENCONTRADO` | No encontramos ese lote. | transparencia |  |
| `LOTE_SIN_FALLA` | Solo se reintenta un lote pendiente o con falla. | transparencia |  |
| `LUGAR_CONGELADO` | Esta rifa ya se publicó: el lugar donde se vende no cambia. | rifas | en, pt |
| `LUGAR_DESCONOCIDO` | Esta rifa solo se vende {donde}. Para comprar, activa tu ubicación o completa el municipio en tu  | rifas | en, pt |
| `LUGAR_INVALIDO` |  | rifas |  |
| `MARCA_INVALIDA` | Esa marca no es de la categoría del premio. | social_contenido |  |
| `MAYORIA_DE_EDAD_REQUERIDA` | Para comprar debes ser mayor de 18 años. | acceso, rifadores | en, pt |
| `MAYOR_DE_EDAD_REQUERIDO` | Para encontrar gente en Clover confirma primero que eres mayor de edad. | social_contenido, social_mensajes |  |
| `MEDIO_DE_PAGO_INVALIDO` | Elige un medio de pago: {_enumerar(nombres).replace(' y ', ' o ')}. | boletos | en, pt |
| `MEDIO_PAGO_INVALIDO` | Elige un medio de pago de la lista. | rifas | en, pt |
| `MEDIO_SIN_PASARELA` | Ninguna de las pasarelas conectadas cobra por Bancolombia. | breb, pagos |  |
| `MENOR_DE_EDAD` | Para jugar en Clover debes tener {minima} años o más. | asistente, jugadores | en, pt |
| `MENSAJE_LARGO` | Escribe hasta {largo} caracteres. | asistente |  |
| `MENSAJE_MUY_LARGO` | El mensaje puede tener hasta {maximo} caracteres. | social_mensajes |  |
| `MENSAJE_NO_ENCONTRADO` | No encontramos esa respuesta. | asistente |  |
| `MENSAJE_REPETIDO` | Ya enviaste ese mismo mensaje hace un momento. | dinero_entrega |  |
| `MENSAJE_VACIO` | Escribe tu pregunta. | asistente, social_mensajes |  |
| `MES_INVALIDO` | Escribe el mes como AAAA-MM, por ejemplo 2026-12. | sorteos |  |
| `MIEMBRO_NO_ENCONTRADO` | Esa persona no está en el grupo. | social_mensajes |  |
| `MISMA_PERSONA` | Tú pediste este cambio: la segunda aprobación la da otra persona del equipo. | aprobaciones, dinero_entrega, internacional, revision_automatica, transparencia |  |
| `MISMO_DESTINO` | Ese ya es tu {dato}. Escribe uno nuevo. | acceso | en, pt |
| `MODO_DESCONOCIDO` | Elige cuándo contesta: «espera» o «al_instante». | asistente |  |
| `MODO_INVALIDO` | Elige encendida u observacion. | revision_automatica |  |
| `MODO_NO_SIMULADO` | Solo el operador simulado puede radicar sin responder. | rifas |  |
| `MODO_OPERADOR_INVALIDO` | Modo de operador desconocido: {modo}. | operador |  |
| `MODULO_NO_DISPONIBLE` | Las sanciones todavía no están disponibles. | core, dinero_entrega, regalos |  |
| `MONTO_INVALIDO` | El valor del contracargo no es válido. | dinero_entrega, pagos |  |
| `MOTIVO_CORTO` | Escribe el motivo (mínimo 10 caracteres): queda en el acta. | transparencia |  |
| `MOTIVO_DESCONOCIDO` | Elige un motivo de la lista. | catalogo, rifadores, social_mensajes |  |
| `MOTIVO_INVALIDO` | Elige un motivo de la lista. | en_vivo, regalos |  |
| `MOTIVO_MUY_LARGO` | El motivo no puede pasar de {motivos.MAXIMO_DETALLE} caracteres. | aprobaciones, catalogo |  |
| `MOTIVO_NO_APLICA` | Esta rifa tiene un solo premio. | social_contenido |  |
| `MOTIVO_OBLIGATORIO` | Escribe el motivo. El rifador lo ve. | rifas |  |
| `MOTIVO_REQUERIDO` | Escribe el motivo con al menos {MINIMO_DETALLE_RECHAZO_LIBRE} caracteres. | aprobaciones, catalogo, dinero_entrega, regalos, respaldo, revision_automatica, rifadores, social_contenido, sorteos |  |
| `MUCHAS_PERSONAS_MIRANDO` | Hay muchas personas mirando. Los números se actualizan cada 15 segundos. | boletos |  |
| `MUCHA_GENTE` | Hay mucha gente al mismo tiempo. Espera un momento e inténtalo de nuevo. | core, en_vivo | en, pt |
| `MUCHOS_CODIGOS_HOY` | Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana. | acceso | en, pt |
| `MUCHOS_CODIGOS_SEGUIDOS` | Ya te enviamos varios códigos. Usa el último que te llegó o espera 30 minutos. | acceso | en, pt |
| `MUCHOS_COMENTARIOS` | Hay mucha gente comentando. Inténtalo en unos segundos. | en_vivo | en, pt |
| `MUESTRA_NO_ENCONTRADA` | Este caso no está en la muestra. | revision_automatica |  |
| `MUESTRA_YA_RESPONDIDA` | Otra persona ya miró este caso. | revision_automatica |  |
| `MUNICIPIO_NO_ENCONTRADO` | No encontramos ese municipio (código DANE de 5 dígitos). | jugadores | en, pt |
| `NADA_POR_REVISAR` | Este contracargo no tiene nada pendiente de revisar. | dinero_entrega |  |
| `NADA_QUE_DESCARTAR` | Lo que leyó Clover es del mismo día de la rifa: no hay nada que quitar. | sorteos |  |
| `NADA_QUE_GUARDAR` | Cambia un premio o el tipo de video antes de guardar. | social_contenido |  |
| `NIT_DIGITO_INVALIDO` |  | rifadores |  |
| `NIT_INVALIDO` |  | rifadores |  |
| `NIT_NO_COINCIDE` | El certificado es de otro NIT. | rifadores |  |
| `NIT_YA_REGISTRADO` | Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos. | rifadores | en, pt |
| `NIVEL_YA_FIJADO` | El nivel de garantías se fija al enviar la rifa y no cambia después. | rifas |  |
| `NOMBRE_CON_CONTACTO` | El nombre no puede tener teléfonos, correos ni enlaces. | social_mensajes |  |
| `NOMBRE_CORTO` | Escribe un nombre de al menos 3 caracteres. | social_mensajes |  |
| `NOMBRE_INVALIDO` | Escribe el nombre de la lotería (3 a 80 caracteres). | soporte_control |  |
| `NOMBRE_LARGO` | El nombre puede tener hasta 40 caracteres. | social_mensajes |  |
| `NORMA_REQUERIDA` | Este valor viene de la ley: solo cambia con una norma o una instrucción de la autoridad.  | soporte_control |  |
| `NOTA_REQUERIDA` | Escribe una nota para quien lo recibe. | asistente, respaldo, sorteos |  |
| `NOTIFICACION_INVALIDA` | La notificación de la pasarela está incompleta. | pagos |  |
| `NOTIFICADOR_NO_CONFIGURADO` | Todavía no hay proveedor de correo ni de SMS para producción. | acceso |  |
| `NOVEDAD_MUY_LARGA` | La novedad puede tener hasta {maximo} caracteres. | social_mensajes |  |
| `NOVEDAD_NO_ENCONTRADA` | No encontramos esa novedad. | social_mensajes |  |
| `NOVEDAD_NO_SE_BORRA` | La rifa ya terminó: las novedades quedan como están. | social_mensajes |  |
| `NOVEDAD_VACIA` | Escribe la novedad antes de publicarla. | social_mensajes |  |
| `NO_AUTENTICADO` | Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir. | acceso, social_contenido, social_mensajes | en, pt |
| `NO_A_TI_MISMO` | No puedes preguntar en tu propia rifa. | social_contenido |  |
| `NO_ENCONTRADO` | No encontramos lo que buscas. | core | en, pt |
| `NO_ES_DEL_EQUIPO` | Esa persona no es del equipo del panel. | soporte_control |  |
| `NO_ES_GRUPO` | Solo se cierra un grupo desde un reporte de grupo. | social_mensajes |  |
| `NO_HAY_OBSERVACIONES` | Esta rifa no tiene observaciones por corregir. | rifas | en, pt |
| `NO_PUEDES_COMENTAR` | No puedes comentar en este en vivo. Puedes seguir viéndolo. | en_vivo | en, pt |
| `NO_PUEDES_ESCRIBIR` | No puedes escribirle a esta persona. | social_mensajes |  |
| `NO_PUEDES_PREGUNTAR` | No puedes publicar preguntas en esta rifa. | social_contenido |  |
| `NO_PUEDE_CONFIRMAR` | Esa persona no puede confirmar este sorteo: aprobó la rifa, capturó una fuente o no tiene el permiso. | sorteos |  |
| `NO_SE_ARCHIVA` | Los canales no se archivan. Puedes silenciarlos. | social_mensajes |  |
| `NO_SE_PUEDE_BLOQUEAR` | No puedes bloquear al equipo de Clover. | social_contenido, social_mensajes |  |
| `NO_SE_PUEDE_DESHACER` | Este cambio se deshace desde su paso. | asistente |  |
| `NO_TE_BLOQUEAS` | No puedes bloquear tu propia cuenta. | soporte_control |  |
| `NUEVA_CAPTURA_PENDIENTE` | Se pidió una nueva captura de la fuente {' y la '.join(map(str, pendientes))}.  | sorteos |  |
| `NUEVA_CAPTURA_YA_PEDIDA` | Ya se pidió una nueva captura de la fuente {fuente}. Espera a que la reemplacen. | sorteos |  |
| `NUEVO_INTENTO_NO_PERMITIDO` | Con este motivo no se puede permitir un nuevo intento. | rifadores |  |
| `NUMEROS_NO_COINCIDEN` | Los números de cuenta no coinciden. Revísalos. | rifadores | en, pt |
| `NUMEROS_NO_DISPONIBLES` | No quedan suficientes números disponibles en esta rifa. | boletos | en, pt |
| `NUMEROS_REPETIDOS` | Elegiste el {_enumerar_corto([_f(n, rifa) for n in repetidos])} más de una vez. | boletos | en, pt |
| `NUMERO_CUENTA_INVALIDO` | Escribe el número de cuenta completo. | rifadores | en, pt |
| `NUMERO_FUERA_DE_RANGO` | Esta rifa va de {_f(0, rifa)} a {_f(ultimo, rifa)}. | boletos | en, pt |
| `NUMERO_NO_COINCIDE_CERTIFICACION` | El número no es el de la certificación. | rifadores |  |
| `NUMERO_REQUERIDO` | Escribe el número de autorización tal como aparece en la resolución. | rifas |  |
| `NUMERO_YA_RECIBIDO` | Este sorteo ya tiene su número: no se cambia ni se repite. | transparencia |  |
| `OBJETIVO_NO_ENCONTRADO` | No encontramos lo que quieres reportar. | social_mensajes |  |
| `OBJETIVO_REQUERIDO` | Dinos qué quieres reportar. | social_mensajes |  |
| `OBJETO_REQUERIDO` | Di sobre qué objeto es el pedido. | aprobaciones |  |
| `OBSERVACION_REQUERIDA` | Copia la observación del operador tal como llegó. | rifas |  |
| `OCULTA_POR_CLOVER` | Esta pregunta la ocultó el equipo de Clover. | social_contenido |  |
| `OPCION_INVALIDA` | Elige sortear de nuevo o devolver a los compradores. | dinero_entrega, social_contenido |  |
| `OPERADOR_NO_DISPONIBLE` | El modo de operador «{self.modo}» todavía no está integrado. {self._razon} | operador |  |
| `ORDEN_INVALIDO` | Manda todos los premios del combo, cada uno una vez. | rifas |  |
| `ORDEN_NO_ENCONTRADA` | No encontramos esa orden. | dinero_entrega |  |
| `ORDEN_YA_CERRADA` | Esta orden ya se cerró. | dinero_entrega |  |
| `OTRO_PREMIO_NO_CUMPLE` | {p.nombre} tampoco cumple: {fallan[0]['regla']}. Devuélvelo también. | rifas |  |
| `OTS_NO_DISPONIBLE` | Este boleto no tiene prueba .ots: solo existe cuando el lote se sella con OpenTimestamps. | transparencia |  |
| `PAGO_CON_CONTRACARGO` | El banco ya reclamó ese pago en un contracargo: no se devuelve por los dos lados. | dinero_entrega |  |
| `PAGO_DESCONOCIDO` | No sabemos a quién devolver: abre un caso. | dinero_entrega |  |
| `PAGO_DE_OTRA_PASARELA` | Este pago se hace en la página de la pasarela. | pagos | en, pt |
| `PAGO_EN_CURSO` | Ya hay un pago en curso para esta reserva. Espera su resultado. | boletos | en, pt |
| `PAGO_NO_ABIERTO` | La pasarela no aceptó este pago. No te cobramos nada. Prueba con otro medio. | pagos |  |
| `PAGO_NO_ENCONTRADO` | No encontramos ese pago. | breb, dinero_entrega, documentos, pagos | en, pt |
| `PAGO_NO_POR_DEVOLVER` | Ese pago no está pendiente de devolución en Pagos. | dinero_entrega |  |
| `PAGO_NO_PROGRAMADO` | Este pago no está por salir solo. | dinero_entrega |  |
| `PAGO_PREVIO_NO_APLICA` | Esta rifa no paga nada por adelantado. Envíala a revisión. | rifas | en, pt |
| `PAGO_PREVIO_NO_ENCONTRADO` | Esta rifa no tiene un pago de publicación aprobado. | documentos |  |
| `PAGO_PREVIO_PENDIENTE` |  | rifas |  |
| `PAGO_PREVIO_REQUERIDO` | Esta rifa se envía con su pago previo: derechos, comisión y póliza. | rifas |  |
| `PAGO_PREVIO_YA_HECHO` | Esta rifa ya está pagada. No tienes que pagar de nuevo. | rifas | en, pt |
| `PAGO_SIN_CODIGO` | Ese pago ya no espera un código. | pagos | en, pt |
| `PAGO_SIN_MANEJADOR` | No hay quien aplique pagos de tipo {pago.tipo}. | pagos |  |
| `PAGO_YA_RESUELTO` | Ese pago ya se resolvió: no espera ninguna transferencia. | breb |  |
| `PAIS_NO_DISPONIBLE` | Por ahora Clover no está disponible en ese país. | internacional | en, pt |
| `PAIS_NO_ENCONTRADO` | No encontramos ese país. | documentos, internacional, soporte_control |  |
| `PAIS_SIN_REGLAS` |  | soporte_control |  |
| `PAIS_SIN_TEXTOS` | Este país todavía no se puede abrir: faltan sus textos legales revisados. | soporte_control |  |
| `PAIS_YA_ACTIVO` | Clover ya está en ese país. | internacional |  |
| `PAPEL_CAMBIO` | El papel cambió después de este pedido. Recházalo y revisa el nuevo. | rifas |  |
| `PAPEL_NO_APLICA` | Este premio pide {pide}. | rifas |  |
| `PARAMETRO_CAMBIO_ENTRE_TANTO` | El parámetro cambió después de este pedido. Rechaza el pedido y haz uno nuevo con el valor vigente. | aprobaciones, revision_automatica, social_contenido |  |
| `PARAMETRO_FALTANTE` | Falta el parámetro «{nombre}» en la configuración. | catalogo, soporte_control |  |
| `PARAMETRO_INEXISTENTE` | No existe el parámetro «{clave}». | aprobaciones, dinero_entrega, soporte_control |  |
| `PARAMETRO_NO_SIMULABLE` | Solo se prueban los mínimos en porcentaje de esta área. | revision_automatica |  |
| `PARTIDAS_ABIERTAS` | Falta{'n' if abiertas > 1 else ''} {abiertas} partida{'s' if abiertas > 1 else ''} por resolver. | dinero_entrega |  |
| `PARTIDA_NO_ENCONTRADA` | No encontramos esa partida en esta rifa. | dinero_entrega |  |
| `PASARELA_CAMBIO` | Este medio de pago cambió. Vuelve a intentarlo. | pagos | en, pt |
| `PASARELA_NO_CONFIGURADA` | Todavía no hay pasarela de pagos real configurada. | pagos | en, pt |
| `PASARELA_NO_RESPONDE` | La pasarela no entregó el reporte del día. Intenta más tarde. | dinero_entrega, pagos |  |
| `PASO_EQUIVOCADO` | Ese no es el paso que sigue. | identidad |  |
| `PASO_INCOMPLETO` |  | rifas |  |
| `PAUSA_INVALIDA` | Elige una de las pausas. | juego_responsable |  |
| `PAUSA_MAXIMA` | Una pausa llega hasta {maximo} días. Si necesitas más tiempo, mira la autoexclusión. | juego_responsable |  |
| `PAZ_Y_SALVO_INVALIDO` | Di si es de administración, del predial o de los dos. | rifas |  |
| `PDF_MUY_LARGO` | Son {miles(len(filas))} registros y en PDF caben {miles(MAXIMO_PDF)}. Expórtalo en Excel o acota las fechas. | documentos |  |
| `PEDIDO_CERRADO` | Ese pedido ya se cerró. | juego_responsable |  |
| `PEDIDO_NO_ENCONTRADO` | No encontramos ese pedido. | juego_responsable |  |
| `PEDIDO_NO_PERMITIDO` | La segunda aprobación de un desembolso se abre al dar la primera en Finanzas. | dinero_entrega, respaldo |  |
| `PEDIDO_YA_ABIERTO` | Ya hay un pedido abierto de esa persona. | juego_responsable |  |
| `PERFIL_NO_DISPONIBLE` | No encontramos a esta persona. | social_mensajes |  |
| `PERFIL_SIN_VERIFICAR` | Primero termina la verificación de tu cuenta. | rifadores |  |
| `PERIODO_INVALIDO` | El periodo va como AAAA-MM. | asistente |  |
| `PERIODO_MUY_LARGO` | Elige máximo {MESES_MAXIMO} meses. | documentos |  |
| `PERMISO_DESCONOCIDO` | Ese permiso no existe en la matriz. | soporte_control |  |
| `PERMISO_PROTEGIDO` | Ese permiso no se le quita al superadministrador: nadie podría volver a aprobar la configuración. | soporte_control |  |
| `PERSONA_NO_ENCONTRADA` | No encontramos a esa persona en el equipo. | acceso, soporte_control |  |
| `PESOS_NO_SUMAN_100` | Los seis pesos son números enteros y suman 100. | social_contenido |  |
| `PESTANA_INVALIDA` | Elige una pestaña de la lista. | social_mensajes, soporte_control |  |
| `PIDIO_DEVOLUCION` | Esta persona pidió que le devuelvan la plata. Pide la devolución. | breb |  |
| `PILOTO_NO_CONFIGURADO` | Todavía no podemos enviar códigos. Inténtalo más tarde. | acceso | en, pt |
| `PLAZO_APELACION_VENCIDO` | El plazo para apelar ({plazo} días) ya pasó. | social_mensajes |  |
| `PLAZO_INVALIDO` | Elige una fecha dentro de los próximos 15 días. | regalos |  |
| `PLAZO_VENCIDO` | El plazo para reclamar venció el {comun.fecha_txt(entrega.plazo_reclamo.date())}.  | dinero_entrega | en, pt |
| `PLAZO_VIGENTE` | El rifador tiene hasta el {comun_dinero.fecha_txt(e.vence_en)} para entregarte el premio. Si no cumple,  | respaldo |  |
| `POLIZA_NO_APLICA` | Esta rifa no lleva póliza: la revisa y la aprueba el equipo de Clover. | rifas |  |
| `POLIZA_NO_CUBRE` | La póliza cubre hasta el {comun.fecha_txt(cubre)}, antes de la fecha nueva. | dinero_entrega |  |
| `POLIZA_NO_CUBRE_PREMIO` | La póliza cubre {formato_pesos(datos['valor_asegurado'], rifa.moneda)}. Debe cubrir al menos  | respaldo |  |
| `POLIZA_NO_POR_REVISAR` | Esta rifa no tiene una póliza por revisar. | respaldo |  |
| `POLIZA_SIN_DATOS` | Para cotizar la póliza, completa el valor del premio (paso 1) y la fecha del sorteo (paso 3). | rifas |  |
| `POLIZA_VENCE_ANTES` | La póliza debe estar vigente al menos hasta el {rifas.fecha_txt(minima)}. | respaldo |  |
| `PORTADA_INVALIDA` | Elige un cuadro del video. | social_contenido |  |
| `PRECIO_INVALIDO` | El precio debe ser mayor que $ 0. | rifas | en, pt |
| `PREGUNTAS_CERRADAS` | Las preguntas se cerraron con las ventas. | social_contenido |  |
| `PREGUNTA_NO_DISPONIBLE` | Esta pregunta ya tiene respuesta del rifador o está oculta. | social_contenido |  |
| `PREGUNTA_NO_ENCONTRADA` | No encontramos esa pregunta. | asistente, social_contenido |  |
| `PREGUNTA_OCULTA` | Esta pregunta está oculta: no se puede responder. | social_contenido |  |
| `PREMIO_EN_DINERO` | Un combo no lleva dinero, ni como parte ni a cambio. | rifas | en, pt |
| `PREMIO_NO_CUMPLE` | {premio.nombre} no cumple: {fallan[0]['regla']}. Devuélvelo o pide que se acepte el papel. | rifas |  |
| `PREMIO_NO_ENCONTRADO` | No encontramos ese premio entre tus boletos. | dinero_entrega, rifas, social_contenido | en, pt |
| `PREMIO_REQUERIDO` | Esta rifa es un combo: di de cuál premio se trata (`?premio=`). | dinero_entrega, rifas |  |
| `PREMIO_USADO` | El premio debe ser nuevo. | rifas | en, pt |
| `PREMIO_YA_APROBADO` | Este premio ya está aprobado. | rifas |  |
| `PRODUCTO_INVALIDO` | Ese producto no es de la categoría del premio. | social_contenido |  |
| `PROPOSITO_INVALIDO` | Dinos para qué es el archivo: elige un propósito de la lista. | archivos |  |
| `PROPUESTA_ENVIADA` | Ya enviaste tu propuesta. Te avisamos cuando el rifador responda. | dinero_entrega | en, pt |
| `PROPUESTA_INVALIDA` |  | dinero_entrega |  |
| `PROPUESTA_NO_ENCONTRADA` | No tienes una propuesta de esa categoría. | social_contenido |  |
| `PRORROGA_NO_APLICA` | Esta entrega ya no espera la escritura ni el registro. | dinero_entrega |  |
| `PRORROGA_TARDE` | Ni con más días alcanza el plazo. Abre un caso de incumplimiento. | dinero_entrega |  |
| `PRORROGA_YA_DADA` | Este premio ya tuvo más plazo. Se da una sola vez. | dinero_entrega |  |
| `PROVEEDOR_IDENTIDAD_NO_CONFIGURADO` | La verificación de identidad todavía no está disponible. Falta contratar el proveedor de identidad. | dinero_entrega, identidad, rifadores |  |
| `PRUEBA_CERRADA` | Se acabó el tiempo. Empieza de nuevo. | identidad |  |
| `PRUEBA_EN_CURSO` | Ya hay una prueba en curso. Termínala antes de empezar otra. | social_contenido |  |
| `PRUEBA_INVALIDA` | Puntos desconocidos: {', '.join(sorted(desconocidos))}. | transparencia |  |
| `PRUEBA_REQUERIDA` | Sube una foto, un video o el comprobante. | regalos |  |
| `PRUEBA_SIN_REVISAR` | No hay una prueba por revisar en este regalo. | regalos |  |
| `QR_SIN_LEER` | No pudimos leer el QR. Sube la imagen que da el banco, completa. | breb |  |
| `RANGO_DEMASIADO_GRANDE` | Pide como máximo {_miles(MAX_RANGO)} números por consulta. | boletos |  |
| `RANGO_INCOMPLETO` | Indica desde y hasta para bajar de nivel. | boletos |  |
| `RANGO_INVALIDO` | La fecha inicial va antes de la final. | dinero_entrega, documentos, soporte_control |  |
| `RANGO_MUY_LARGO` | El extracto cubre máximo un año. Elige un rango más corto. | documentos, soporte_control |  |
| `RAZON_SOCIAL_NO_COINCIDE` | La razón social no es la del certificado. | rifadores |  |
| `REBOTES_NO_CONFIGURADOS` | Todavía no recibimos rebotes de correo. | avisos |  |
| `RECLAMO_SIN_RESPUESTA` | Este reclamo todavía no tiene una respuesta final. | documentos |  |
| `REFERENCIA_REPETIDA` | Esa referencia del banco ya está en el giro de otra rifa. | dinero_entrega, respaldo |  |
| `REFERENCIA_REQUERIDA` | Escribe la referencia que dio el banco. | dinero_entrega, respaldo |  |
| `REGALOS_LIMITE` | Ya hiciste las {maximo} rondas de esta rifa. En la próxima puedes hacer otras {maximo}. | regalos |  |
| `REGALO_ATRASADO` |  | regalos |  |
| `REGALO_AVISO_TARDE` | Este regalo ya no está por elegir. | regalos |  |
| `REGALO_BONO_VENCE` | El bono debe servir por lo menos 30 días. | regalos |  |
| `REGALO_CANTIDAD` | Pueden ser de 1 a {maximo} ganadores por ronda. | regalos |  |
| `REGALO_DATOS` |  | regalos |  |
| `REGALO_DATOS_CERRADOS` | Ya no se pueden cambiar tus datos. | regalos |  |
| `REGALO_DATOS_VENCIDOS` | Pasó el plazo para dejar tus datos. Elegimos a otra persona. | regalos |  |
| `REGALO_DESCRIPCION` | Escribe {que}. | regalos |  |
| `REGALO_DINERO_APAGADO` |  | regalos |  |
| `REGALO_EN_CLOVER` | Una persona de Clover está resolviendo este regalo. | regalos |  |
| `REGALO_FECHA` | Elige la fecha y la hora, o «Ahora mismo». | regalos |  |
| `REGALO_NO_ATRASADO` | Solo se propone cuando el regalo está atrasado. | regalos |  |
| `REGALO_NO_ENCONTRADO` | No encontramos ese regalo. | regalos |  |
| `REGALO_NO_PARTICIPAS` | No participas en este regalo. | regalos |  |
| `REGALO_PRUEBA_NO_TOCA` |  | regalos |  |
| `REGALO_SIN_COMPRADORES` | Todavía nadie ha comprado. Primero necesitas compradores. | regalos |  |
| `REGALO_SIN_DATOS` | {g.alias} no ha dejado sus datos. | regalos |  |
| `REGALO_SIN_ELEGIR` | Este regalo todavía no se ha elegido. | documentos, regalos |  |
| `REGALO_SIN_ENVIAR` | Todavía no te lo han enviado. | regalos |  |
| `REGALO_SIN_RECLAMO` | Este regalo no está por aclarar. | regalos |  |
| `REGALO_VALOR_MINIMO` | El mínimo es {formato_pesos(minimo)} por persona. | regalos |  |
| `REGALO_YA_CERRO` | La lista ya se cerró: no se puede cambiar. | regalos |  |
| `REGALO_YA_ELEGIDO` | Ya se eligió: no se puede detener. | regalos |  |
| `REGALO_YA_RESUELTO` | Este regalo ya cambió. Vuelve a abrirlo. | regalos |  |
| `REGISTRO_NO_DISPONIBLE` | Con estos datos no podemos crear una cuenta nueva. Revísalos, ingresa con la  | rifadores | en, pt |
| `REGLAS_NO_CUMPLIDAS` | No puedes aprobar: {n} {_plural(n, 'regla no se cumple', 'reglas no se cumplen')}.  | rifas |  |
| `REGLA_40_INCUMPLIDA` |  | rifas |  |
| `REGLA_INVALIDA` | La regla pide más cifras de las que trae el resultado. | catalogo |  |
| `REGLA_NO_SE_ACEPTA` | «{fila['regla']}» no se puede pasar por alto. Devuelve el premio. | rifas |  |
| `REGLA_YA_CUMPLE` | Esa regla no está pendiente en este premio. | rifas |  |
| `REGRESO_NO_PEDIDO` | Primero pide volver y espera los días. La autoexclusión sigue activa. | juego_responsable |  |
| `REGRESO_YA_PEDIDO` | Ya pediste volver. | juego_responsable |  |
| `RELOJ_DESFASADO` | El reloj del servidor va {round(desfase)} segundos corrido del faro público. | adaptadores |  |
| `RELOJ_HACIA_ATRAS` | El reloj de ensayo solo se adelanta (o vuelve a cero). | catalogo |  |
| `REPARTO_INVALIDO` | Ese medio no se reparte. | breb |  |
| `REPORTE_INVALIDO` | Elige un reporte de la lista. | soporte_control |  |
| `REPORTE_NO_ENCONTRADO` | No encontramos ese reporte. | social_mensajes |  |
| `REPORTE_NO_SE_ENTIENDE` | El reporte de la pasarela trae un movimiento que no entendemos. No se guardó nada. | dinero_entrega |  |
| `REPORTE_PROPIO` | No puedes reportar algo tuyo. | social_mensajes |  |
| `REPORTE_RESUELTO` | Este reporte ya se resolvió. | social_mensajes |  |
| `REPORTE_YA_ENVIADO` | El reporte previo ya está en el operador. | sorteos |  |
| `REPRESENTANTE_NO_COINCIDE` | La cédula del representante legal no sale en el certificado. | rifadores |  |
| `REPROGRAMACION_ABIERTA` | Ya enviaste la solicitud de reprogramación. | transparencia |  |
| `REPROGRAMACION_NO_ENCONTRADA` | No hay una reprogramación registrada con ese número. | transparencia |  |
| `RESERVA_NO_ACTIVA` | Esta reserva ya no está activa. | boletos | en, pt |
| `RESERVA_NO_ENCONTRADA` | No encontramos esa reserva. | boletos | en, pt |
| `RESERVA_VENCIDA` | Tu reserva venció. Vuelve a elegir tus números. | boletos | en, pt |
| `RESPALDO_NO_ANULABLE` | Solo se anula el respaldo de una rifa que no se ha sorteado. | respaldo |  |
| `RESPALDO_NO_APLICA` | Esta rifa lleva la póliza de una aseguradora: no necesita el respaldo de Clover. | respaldo |  |
| `RESPALDO_NO_DISPONIBLE` | Esta rifa necesita la póliza de una aseguradora. | rifas |  |
| `RESPALDO_NO_ENCONTRADO` | No encontramos ese respaldo. | respaldo |  |
| `RESPALDO_NO_EXISTE` | El código {normal or codigo.strip()[:20]} no es de Clover. No compres un boleto que muestre ese  | respaldo |  |
| `RESPALDO_NO_FIRMABLE` | El compromiso se firma antes de publicar la rifa. | respaldo |  |
| `RESPALDO_SIN_FIRMAR` | Antes de publicar, firma el compromiso del respaldo de entrega o sube la póliza de una aseguradora. | respaldo |  |
| `RESPALDO_SIN_PREMIO` | Primero completa el premio y su valor. | respaldo |  |
| `RESPALDO_SUPERA_TOPE` | El respaldo de Clover cubre hasta {formato_pesos(tope)}. Por encima, sube la póliza de una aseguradora o  | respaldo, rifas |  |
| `RESPALDO_YA_FIRMADO` | Ya firmaste el compromiso. Se activa al publicar. | respaldo |  |
| `RESPALDO_YA_PEDIDO` | Ya nos pediste que respondamos por este premio. Vamos en eso. | respaldo |  |
| `RESPONSABLE_CON_INTERES` | Este caso es de esa persona: lo atiende alguien más del equipo. | acceso |  |
| `RESPONSABLE_SIN_PERMISO` | El rol de {persona(nuevo)['nombre']} no puede atender este caso. Elige a otra persona. | acceso, soporte_control |  |
| `RESPUESTA_INVALIDA` | Elige cómo se resuelve. | regalos |  |
| `RESPUESTA_NO_ENCONTRADA` | No encontramos esa respuesta. | asistente |  |
| `RESPUESTA_REQUERIDA` | Dinos cuál respuesta quieres reportar. | asistente |  |
| `RESULTADOS_NO_COINCIDEN` | Las dos fuentes no coinciden. Nadie puede confirmar hasta que coincidan: pide una nueva captura. | sorteos |  |
| `RESULTADO_ANTES_DEL_SORTEO` | Todavía no hay resultado: la {_nombre_loteria(db, sorteo.loteria_codigo)} juega el  | sorteos |  |
| `RESULTADO_INVALIDO` | El número del premio mayor tiene 4 cifras. | catalogo, soporte_control |  |
| `RESULTADO_SIN_CONFIRMAR` | Esta rifa todavía no tiene un resultado confirmado. | documentos |  |
| `REVISION_FRENADA` | La revisión automática lo frenó: {frenos[0]['detalle']} Para aprobarlo, explica por qué con al menos  | revision_automatica |  |
| `REVISION_NO_ENCONTRADA` | No encontramos esa revisión. | revision_automatica |  |
| `REVISION_NO_SUPERADA` | La revisión previa tiene puntos en falla: el sorteo no se puede armar. | transparencia |  |
| `REVISION_REQUERIDA` | Marca la casilla «Revisé el desglose y la cuenta de destino.» | dinero_entrega, respaldo |  |
| `RIFADOR_NO_COMPRA` | Escribe como comprador, no desde la cuenta del rifador. | asistente, boletos |  |
| `RIFADOR_NO_INICIA` | Solo puedes escribirle a quien compró en tus rifas. Si te escribe, le puedes responder. | social_mensajes |  |
| `RIFADOR_YA_REGISTRADO` | Ya tienes una cuenta de rifador. Sigue desde Inicio. | rifadores | en, pt |
| `RIFAS_OCULTAS` |  | rifas, social_contenido |  |
| `RIFA_DE_OTRO` | Esa rifa no es de la persona con la que quieres hablar. | social_mensajes |  |
| `RIFA_ES_COMBO` | En un combo, la categoría, el valor y las fotos se guardan en cada premio. | rifas |  |
| `RIFA_INCOMPLETA` | Faltan boletos, precio o fecha del sorteo para armar este documento. | documentos, rifas |  |
| `RIFA_LIQUIDADA` | Esta rifa ya tiene liquidación: su resultado no se corrige desde Sorteos. | sorteos |  |
| `RIFA_NO_CANCELADA` | Solo se le devuelve a toda la rifa cuando está cancelada o cuando se resolvió devolver porque el  | dinero_entrega |  |
| `RIFA_NO_DESCARTABLE` | Tu rifa está «{visible}» y ya no se puede descartar. Solo se descartan los borradores. | rifas | en, pt |
| `RIFA_NO_EDITABLE` | Tu rifa está «{visible}» y ya no se puede editar. | rifas | en, pt |
| `RIFA_NO_ENCONTRADA` | No encontramos esa rifa. | boletos, dinero_entrega, documentos, en_vivo, regalos, respaldo, rifas, social_contenido, social_mensajes, soporte_control, sorteos, transparencia | en, pt |
| `RIFA_NO_EN_REVISION` | Solo se revisan los premios de una rifa en revisión. | rifas |  |
| `RIFA_NO_EN_VENTA` | Las respuestas automáticas funcionan con rifas en venta. | asistente, boletos, en_vivo, regalos, social_contenido, sorteos |  |
| `RIFA_NO_ES_COMBO` | Esta rifa es de un solo premio. Cámbiala a combo para agregar otros. | rifas | en, pt |
| `RIFA_NO_RADICADA` | Solo se registra la respuesta de una rifa radicada. | rifas |  |
| `RIFA_NO_RECHAZADA` | Solo se reabre una rifa rechazada. | rifas |  |
| `RIFA_NO_SORTEADA` | Solo se liquida una rifa sorteada: primero confirma el resultado con un ganador. | sorteos |  |
| `RIFA_REQUERIDA` | Elige la rifa de la ficha. | soporte_control, transparencia |  |
| `RIFA_SIN_CONCILIACION` | Esta rifa todavía no tiene ventas que conciliar. | documentos |  |
| `RIFA_SIN_DERECHOS` | Esta rifa es «Verificada por Clover»: no paga derechos. | dinero_entrega |  |
| `RIFA_SIN_LIQUIDAR` | Primero liquida la rifa: ahí se sabe cuánto se le gira al operador. | dinero_entrega |  |
| `RIFA_SIN_NO_VENDIDO` | La rifa no está esperando decisión por un número ganador no vendido. | dinero_entrega |  |
| `RIFA_SIN_PUBLICAR` | Se puede descargar cuando la rifa esté en venta. | documentos |  |
| `RIFA_SIN_SORTEO_PENDIENTE` | Esta rifa no está esperando un resultado: el número no se aplica. | sorteos, transparencia |  |
| `RIFA_SIN_TAMANO` | La rifa no tiene cantidad de boletos. | transparencia |  |
| `RIFA_SIN_TRAMITE` | Esta rifa es «Verificada por Clover»: no tiene trámite ante un operador ni derechos pagados. | documentos |  |
| `RIFA_YA_ENVIADA` | Esta rifa ya se envió a revisión. | rifas | en, pt |
| `RIFA_YA_PUBLICADA` | El tope se decide antes de publicar la rifa. | respaldo |  |
| `ROL_INVALIDO` | El rol puede ser «administrador» o «miembro». | social_mensajes, soporte_control |  |
| `ROSTRO_NO_SIRVE` | {titulo}. {que_hacer} | identidad |  |
| `SANCION_INVALIDA` | Elige advertencia o suspender 7 días. | regalos, social_mensajes |  |
| `SANCION_NO_APELABLE` | Esta sanción ya no está vigente: no hace falta apelarla. | social_mensajes |  |
| `SANCION_NO_ENCONTRADA` | No encontramos esa sanción. | social_mensajes |  |
| `SANCION_NO_PENDIENTE` | Esa sanción no es una advertencia por aprobar. | social_mensajes |  |
| `SANCION_NO_VIGENTE` | Solo se pide levantar una expulsión vigente. | social_mensajes |  |
| `SANCION_PROPIA` | No puedes sancionarte a ti mismo. | social_mensajes |  |
| `SECCION_INVALIDA` | Elige qué cambias. | soporte_control |  |
| `SEGUNDOS_INVALIDOS` | Escribe desde y hasta qué segundo sale {premio.nombre}. El video dura {video.duracion_segundos}  | social_contenido |  |
| `SELLO_PENDIENTE` | El sello público de tu boleto todavía no está listo. | documentos |  |
| `SELLO_SIN_REGISTRO` | Este boleto no está sellado en el registro público. | documentos |  |
| `SENALES_SIN_CREAR` | Primero crea las señales de esta transmisión. | transparencia |  |
| `SENALES_YA_CREADAS` | Las dos señales ya están creadas. | transparencia |  |
| `SENAL_CAIDA` | Esa señal está caída: no se puede pasar a ella. | transparencia |  |
| `SENAL_INVALIDA` | Señal «principal» o «alterna»; estado «caida» u «ok». | transparencia |  |
| `SENAL_SIN_PROBAR` | Todavía no ha llegado video por la señal {' ni por la '.join(faltan)}. Transmite un momento y vuelve a  | transparencia |  |
| `SENAL_YA_ACTIVA` | Esa señal ya está al aire. | transparencia |  |
| `SEPARACION_DE_FUNCIONES` | Esta rifa es tuya: la aprueba otra persona. | aprobaciones, rifas, social_mensajes, sorteos |  |
| `SERVICIO_OCUPADO` | No pudimos atenderte en este momento. Inténtalo de nuevo en unos segundos. | core |  |
| `SESION_REEMPLAZADA` | Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí. | acceso | en, pt |
| `SE_REPROGRAMA_EN_TRANSPARENCIA` | Esta rifa se sortea con número aleatorio: la nueva fecha se registra en el sorteo, con dos personas. | dinero_entrega |  |
| `SIN_APROBACION_PENDIENTE` | Esta sanción no espera una segunda aprobación. | social_mensajes |  |
| `SIN_AUTORIZACIONES` | Todavía no has aceptado los términos ni la política de datos. | documentos |  |
| `SIN_CAMBIOS` | El valor nuevo es igual al vigente. | aprobaciones, juego_responsable, revision_automatica, social_contenido, soporte_control, sorteos |  |
| `SIN_CAMBIO_EN_ESPERA` | Ya no hay un cambio en espera. Tu límite queda como estaba. | juego_responsable |  |
| `SIN_CONVERSACION` | Este reporte no es sobre una conversación. | social_mensajes |  |
| `SIN_CORTE` | Todavía no hay corte de la pasarela. Léelo primero. | dinero_entrega, en_vivo |  |
| `SIN_CUENTA_BANCARIA` | Aún no registras tu cuenta bancaria. | rifadores | en, pt |
| `SIN_CUPO_MES` |  | rifas |  |
| `SIN_DESTINATARIOS` | No hay a quién devolverle dinero. | dinero_entrega |  |
| `SIN_DESTINO_PARA_CODIGO` | Confirma tu correo o tu celular para recibir el código. | acceso, respaldo | en, pt |
| `SIN_DESTINO_SEGUNDO_FACTOR` | Tu cuenta no tiene correo ni celular para el código. Pídele a quien administra el equipo que lo agregue. | acceso |  |
| `SIN_DEVOLUCION` | Este pago no tiene nada por devolver. | breb | en, pt |
| `SIN_DIFERENCIA` | Esa transferencia no tiene ninguna diferencia por aclarar. | breb |  |
| `SIN_FRENO` | Este regalo no está frenando al rifador. | regalos |  |
| `SIN_FUENTES_PARA_LEER` | Clover todavía no tiene permiso para leer las páginas de esta lotería. Escribe tú el resultado. | sorteos |  |
| `SIN_LECTOR` | Clover todavía no sabe leer esa página. Pide primero que la agreguemos. | soporte_control |  |
| `SIN_LLAVE` | Primero pon la llave de Clover. | breb |  |
| `SIN_LOTERIA` | Esta rifa no juega con una lotería: su sorteo se reprograma en Sorteos con número aleatorio. | sorteos |  |
| `SIN_MAS_CODIGOS` | Ya no podemos enviarte más códigos para este pago. Cierra y elige otra vez cómo pagar. | pagos | en, pt |
| `SIN_MOVIMIENTOS` | No tienes ventas ni movimientos en esas fechas. | documentos |  |
| `SIN_NUMEROS` | Elige al menos un número. | boletos | en, pt |
| `SIN_NUMEROS_DISPONIBLES` | La rifa no está en venta: no tiene números disponibles. | documentos |  |
| `SIN_OPERADOR` | Esta rifa no pasa por un operador. | operador, rifas, sorteos |  |
| `SIN_PERFIL_RIFADOR` | Crea tu cuenta de rifador para seguir. | rifadores, rifas | en, pt |
| `SIN_PERMISO` | Esta sección es de las apps de compradores y rifadores. | acceso, soporte_control |  |
| `SIN_PROPUESTA` | No hay una propuesta del rifador por aceptar. | dinero_entrega, sorteos | en, pt |
| `SIN_PRUEBA_EN_CURSO` | No hay una prueba en curso. | social_contenido |  |
| `SIN_REENVIOS` | Ya se usó el reenvío permitido de esta solicitud. | transparencia |  |
| `SIN_REPORTADO` | Este reporte no tiene a quién sancionar. Descártalo o pásalo a Reclamos y fraude. | social_mensajes |  |
| `SIN_REPORTE_PREVIO` | Esta rifa todavía no tiene reporte previo: primero cierra las ventas. | sorteos |  |
| `SIN_REPROGRAMACION` | Este sorteo no necesita reprogramación. | transparencia |  |
| `SIN_RESPALDO` | Esta rifa no tiene el respaldo de Clover. Abre un reclamo y te ayudamos. | respaldo |  |
| `SIN_SALDO_POR_GIRAR` | Esta rifa no tiene derechos por girar. | dinero_entrega |  |
| `SIN_SEGUNDA_FIRMA` | Esta rifa no necesita otra firma: cambia la fecha directamente. | sorteos |  |
| `SIN_TEMAS` | Elige al menos un tema o apaga las respuestas automáticas. | asistente |  |
| `SIN_TRAMITE_PENDIENTE` | Esta rifa no tiene un trámite radicado esperando respuesta. | rifas |  |
| `SIN_VIDEO` | No llega video por ninguna señal. Empieza a transmitir y vuelve a salir. | transparencia |  |
| `SMS_NO_ENVIADO` | No pudimos enviarte el código. Inténtalo de nuevo en un momento. | acceso | en, pt |
| `SMS_RECHAZADO` | No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo. | acceso | en, pt |
| `SNS_NO_DISPONIBLE` | No pudimos comprobar el mensaje. Inténtalo de nuevo. | avisos |  |
| `SOLICITUD_EN_ESPERA` | Ya pediste entrar a este grupo. Puedes volver a pedirlo desde el {fecha}. | social_mensajes |  |
| `SOLICITUD_NO_ENCONTRADA` | No has pedido entrar a este grupo. | social_mensajes |  |
| `SOLICITUD_PENDIENTE` | Le llegó como solicitud. Podrás seguir escribiendo cuando la acepte. | social_mensajes |  |
| `SOLICITUD_SIN_FOTOS` | Podrás enviar fotos cuando acepte tu solicitud. Por ahora, escríbele. | social_mensajes |  |
| `SOLICITUD_YA_ACEPTADA` | Ya aceptaste esta solicitud. Puedes archivar el chat. | social_mensajes |  |
| `SOLO_ENSAYO` | Esto solo existe en ensayo. | transparencia |  |
| `SOLO_EN_ENSAYO` | El reloj solo se puede adelantar en local o ensayo. | catalogo, pagos |  |
| `SOLO_GRUPOS` | Solo eliges si se ven en tu perfil los grupos en los que estás. | social_mensajes |  |
| `SOLO_LECTURA` |  | acceso |  |
| `SOLO_QUIEN_PIDIO` | Solo quien hizo el pedido lo puede retirar. | aprobaciones |  |
| `SOLO_RESPONDIDAS` | Solo se reportan respuestas que el asistente envió. | asistente |  |
| `SOLO_RESPUESTAS` | Solo se reportan respuestas del asistente. | asistente |  |
| `SOLO_RIFADORES` | El asistente del rifador es para cuentas de rifador. | asistente, soporte_control |  |
| `SOLO_SIMULADO` | El sellador real no se puede hacer fallar. | transparencia |  |
| `SOPORTE_REQUERIDO` | Adjunta el soporte del banco. | dinero_entrega |  |
| `SORTEO_ALEATORIO_DISPONIBLE` | El sorteo con número al azar ya está disponible. | avisos | en, pt |
| `SORTEO_CAMBIO_ENTRE_TANTO` | El resultado cambió después de este pedido. Rechaza el pedido y haz uno nuevo. | sorteos |  |
| `SORTEO_CONFIRMADO` | Este resultado ya está confirmado. Corregirlo pide doble aprobación y motivo. | sorteos |  |
| `SORTEO_EN_CURSO` | No se termina la transmisión mientras se espera el número. | transparencia |  |
| `SORTEO_GNA_NO_ENCONTRADO` | Esta rifa no tiene sorteo con número aleatorio. | transparencia |  |
| `SORTEO_MUY_CERCA` | El sorteo es hoy: ya no alcanzamos a recordártelo. | avisos | en, pt |
| `SORTEO_NO_CONFIRMADO` | Solo se corrige un resultado confirmado. Si las fuentes no coinciden, pide una nueva captura. | sorteos |  |
| `SORTEO_NO_ENCONTRADO` | No encontramos ese sorteo. | sorteos |  |
| `SORTEO_NO_PROGRAMADO` | Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas. | sorteos, transparencia |  |
| `SORTEO_NO_PUBLICO` | Esta rifa todavía no tiene sorteo público. | transparencia |  |
| `SORTEO_SIN_CAPTURA` |  | sorteos |  |
| `SORTEO_SIN_COMPARAR` | Primero captura las dos fuentes y revisa que coincidan. Después pide la confirmación. | sorteos |  |
| `SORTEO_SIN_GANADOR` | Este sorteo todavía no tiene un boleto ganador. | documentos |  |
| `SORTEO_SIN_HORA` | Este sorteo no se va a hacer a esa hora. Primero ponle otra fecha. | transparencia |  |
| `SORTEO_SIN_LOTERIA` | Esta rifa se sortea con número aleatorio: no lleva lotería. Para usar una, cambia primero el tipo de  | rifas | en, pt |
| `SORTEO_SIN_PERSONA_1` | Primero otra persona debe revisar y armar el sorteo. | transparencia |  |
| `SORTEO_YA_CAPTURADO` | Alguien ya escribió el resultado de este sorteo: la fecha no se cambia así. | sorteos |  |
| `SORTEO_YA_PASO` | Esta rifa no tiene un sorteo por delante. | avisos | en, pt |
| `SORTEO_YA_SOLICITADO` | Este sorteo ya pidió su número. | transparencia |  |
| `TAMANO_INEXISTENTE` | No existe ese tamaño de rifa. | soporte_control |  |
| `TAMANO_INVALIDO` | El tamaño es la cantidad de boletos (100, 1000…). | soporte_control |  |
| `TAMANO_NO_PERMITIDO` | Las rifas pueden tener {opciones} boletos. | catalogo | en, pt |
| `TEMA_DESCONOCIDO` | Elige temas de la lista. | asistente |  |
| `TERMINOS_REQUERIDOS` | Acepta los términos para seguir. | rifadores | en, pt |
| `TERRITORIO_INVALIDO` | Elige el alcance: nacional, departamental o municipal. | social_contenido |  |
| `TEXTO_CON_OTRA_VERSION` | Hay una versión más nueva de este texto. Léela antes de aceptar. | internacional | en, pt |
| `TEXTO_IGUAL` | Ese mismo texto ya está cargado. | internacional |  |
| `TEXTO_MUY_LARGO` | El texto no puede pasar de {maximo} caracteres. | core | en, pt |
| `TEXTO_NO_ENCONTRADO` | No encontramos ese texto. | internacional | en, pt |
| `TIEMPO_INVALIDO` | Escoge entre {minimo} y {maximo} minutos. | breb |  |
| `TIPO_CUENTA_REQUERIDO` | Elige si es de ahorros o corriente. | rifadores | en, pt |
| `TIPO_DE_VIDEO_INVALIDO` | Ese tipo de video no está en la lista. | social_contenido |  |
| `TIPO_INVALIDO` | Ese tipo de devolución no se pide a mano. | dinero_entrega, soporte_control |  |
| `TIPO_NO_COINCIDE` | Ese no es el tipo de cuenta. | rifadores |  |
| `TIPO_NO_PERMITIDO` | Este archivo no es {lista}. Sube un archivo {lista}. | archivos | en, pt |
| `TIPO_NO_REPORTABLE` | Eso no se puede reportar desde aquí. | social_mensajes |  |
| `TIPO_PERSONA_REQUERIDO` | Elige si rifas como persona natural o jurídica. | rifadores | en, pt |
| `TIPO_RECLAMO_REQUERIDO` | Elige el tipo de reclamo. | soporte_control |  |
| `TIPO_RESPUESTA_INVALIDO` | Elige la respuesta: autorizada, con observaciones o negada. | rifas |  |
| `TIPO_SORTEO_INVALIDO` | El tipo de sorteo es «loteria» o «gna». | transparencia |  |
| `TITULAR_NO_COINCIDE` | La cuenta no está {de_quien.removesuffix('.')}. | rifadores |  |
| `TITULO_MUY_LARGO` | El título puede tener hasta 80 caracteres. | social_mensajes |  |
| `TODAVIA_EN_ESPERA` | Puedes confirmarlo desde el {comun.fecha(cambio.confirmar_desde)}. | juego_responsable |  |
| `TOKEN_RESERVA_REQUERIDO` | Falta el código de la reserva (cabecera X-Token-Reserva). | boletos |  |
| `TOPE_DIARIO_CORREOS` | Hoy ya no podemos enviar más códigos. Inténtalo mañana o escríbenos. | piloto |  |
| `TOPE_INVALIDO` | El tope mayor debe cubrir los premios y pasar del tope general. | respaldo |  |
| `TOPE_NO_PEDIDO` | Nadie ha pedido un tope mayor para esta rifa. | respaldo |  |
| `TOPE_NO_SUPERADO` | El respaldo de Clover ya cubre los premios de esta rifa. | respaldo |  |
| `TRADICION_A_NOMBRE_DE_OTRO` | El inmueble debe estar a nombre de {perfil.nombre_titular}. | rifas |  |
| `TRADUCCION_PUBLICADA` | Esa versión ya tiene su traducción publicada. | internacional |  |
| `TRAMITE_FUERA_DE_ORDEN` |  | dinero_entrega |  |
| `TRAMITE_INVALIDO` |  | dinero_entrega |  |
| `TRAMITE_NO_APLICA` | La escritura y el registro son solo para un premio que es vivienda. | dinero_entrega |  |
| `TRAMITE_NO_DISPONIBLE` |  | dinero_entrega |  |
| `TRANSFERENCIA_NO_ENCONTRADA` | No encontramos esa transferencia. | breb, dinero_entrega |  |
| `TRANSFERENCIA_NO_HECHA` | Todavía no te hemos transferido lo de esta rifa. | documentos |  |
| `TRANSFERENCIA_NO_SOSPECHOSA` | Solo se descartan las sospechosas: las demás traen plata. | breb |  |
| `TRANSFERENCIA_YA_RESUELTA` | Esta transferencia ya se resolvió. | breb |  |
| `TRANSICION_NO_PERMITIDA` | No se puede pasar … de «…» a «…». | core | en, pt |
| `TRANSMISION_NO_ENCONTRADA` | Este sorteo no tiene transmisión. | transparencia |  |
| `TRANSMISION_NO_EN_VIVO` | La transmisión no está al aire. | transparencia |  |
| `TRANSMISION_SIN_CONECTAR` | El servicio de video en vivo no está conectado. | transparencia |  |
| `TRANSMISION_YA_EMPEZO` | Las señales se crean antes de salir al aire. | transparencia |  |
| `UBICACION_REQUERIDA` | Para comprar necesitamos tu ubicación. Activa el permiso de ubicación e inténtalo de nuevo. | jugadores | en, pt |
| `UNICO_PAIS_ABIERTO` | Es el único país abierto y no se puede cerrar. Para parar las compras, suspende las ventas. | soporte_control |  |
| `UN_SOLO_MOTIVO` | Para rechazar elige un solo motivo de la lista. | rifas |  |
| `USA_SUSPENDER_VENTAS` | Las ventas se suspenden y se reanudan desde «Suspender ventas», no desde aquí. | aprobaciones |  |
| `USUARIO_NO_ENCONTRADO` | No encontramos ese usuario. | asistente, juego_responsable, social_mensajes, soporte_control |  |
| `VALOR_ASEGURADO_INVALIDO` | El valor asegurado debe ser mayor que $ 0. | rifas |  |
| `VALOR_INVALIDO` | Escribe cuánto quieres gastar como máximo. | aprobaciones, juego_responsable, respaldo, soporte_control |  |
| `VALOR_NO_ALCANZA` | Llegaron {comun.pesos(t.valor or 0)} y la compra vale {comun.pesos(cobro.precio)}: no se puede unir.  | breb |  |
| `VALOR_NO_COINCIDE` | El giro es por {formato_pesos(falta)}. Revisa el valor del soporte. | dinero_entrega |  |
| `VALOR_PREMIO_INVALIDO` | El valor del premio debe ser mayor que $ 0. | rifas | en, pt |
| `VALOR_REQUERIDO` | Escribe el valor nuevo del parámetro. | aprobaciones, soporte_control |  |
| `VENTAS_ABIERTAS` | Se concilia una rifa con las ventas cerradas. | dinero_entrega |  |
| `VENTAS_ACTIVAS` | Las ventas ya están abiertas. | soporte_control |  |
| `VENTAS_CERRADAS` | Las ventas de esta rifa cerraron el {_fecha_hora(rifa.cierre_ventas_en)}. | boletos | en, pt |
| `VENTAS_SIN_CERRAR` | Este reporte sale cuando cierren las ventas. | documentos |  |
| `VENTAS_SUSPENDIDAS` |  | catalogo |  |
| `VENTAS_YA_SUSPENDIDAS` | Las ventas ya están suspendidas. | soporte_control |  |
| `VERIFICACION_EN_REVISION` | Ya estamos revisando tu identidad. Te avisamos apenas tengamos respuesta. | rifadores | en, pt |
| `VERIFICACION_INCOMPLETA` | Faltan: {', '.join(faltan)}. | dinero_entrega, rifadores |  |
| `VERIFICACION_NO_DISPONIBLE` | Tu identidad ya está en revisión o verificada. No hace falta enviarla de nuevo. | dinero_entrega | en, pt |
| `VERIFICACION_NO_ENCONTRADA` | No encontramos esa verificación. | rifadores |  |
| `VERIFICACION_NO_PENDIENTE` | La verificación de este ganador no está en revisión manual. | dinero_entrega |  |
| `VERIFICACION_NO_VIGENTE` | Tu verificación o la revisión del premio no está vigente. Escríbenos. | rifas |  |
| `VERIFICACION_PEDIDA` | Necesitamos confirmar tu identidad antes de tu próxima compra. Toma la foto de tu documento en tu cuenta. | juego_responsable |  |
| `VERIFICACION_SIN_FOTOS` | No se puede aprobar sin la foto de la cédula y la selfie. Si pidió videollamada, agéndala primero. Si no,  | rifadores |  |
| `VERIFICACION_SIN_NUEVO_INTENTO` | No puedes enviar otra verificación con estos datos. Si crees que es un error, escríbenos. | rifadores | en, pt |
| `VERIFICACION_YA_APROBADA` | Tu identidad ya está verificada. No tienes que repetirla. | rifadores | en, pt |
| `VERSION_DESACTUALIZADA` | El texto de la autorización cambió. Vuelve a leerlo y acéptalo para seguir. | piloto |  |
| `VIDEOLLAMADA_NO_ENCONTRADA` | No encontramos esa videollamada. | rifadores |  |
| `VIDEOLLAMADA_NO_HA_EMPEZADO` | La hora de la videollamada todavía no llega. | rifadores |  |
| `VIDEOLLAMADA_PENDIENTE` | La videollamada es el {local:%d/%m/%Y} a las {local:%H:%M}. Apruébalo después de hablar. Si la van a hacer  | rifadores |  |
| `VIDEOLLAMADA_RESUELTA` | Esta videollamada ya se resolvió. | rifadores |  |
| `VIDEOLLAMADA_SIN_AGENDAR` | Primero agenda la videollamada. | rifadores |  |
| `VIDEO_CORTO` | El video dura {_mmss(d)}. El mínimo es {_mmss(minimo)}. | social_contenido |  |
| `VIDEO_EN_PREPARACION` | Estamos preparando este video. Vuelve a intentarlo en un minuto. | social_contenido |  |
| `VIDEO_EN_REVISION_POR_OTRA_PERSONA` | {_nombre_panel(db.get(Usuario, video.responsable_id))} está revisando este video. Puedes verlo, pero no  | social_contenido |  |
| `VIDEO_HORIZONTAL` | Este video es horizontal. Clover solo publica videos verticales (9:16). | social_contenido |  |
| `VIDEO_INVALIDO` | No podemos leer este archivo. Usa un video MP4 o MOV. | social_contenido |  |
| `VIDEO_LARGO` | El video dura {_mmss(d)}. El máximo es {_mmss(maximo)}. | social_contenido |  |
| `VIDEO_NO_DISPONIBLE` | El servicio de video no respondió. Inténtalo de nuevo. | en_vivo, transparencia | en, pt |
| `VIDEO_NO_ENCONTRADO` | Esta rifa no tiene video. | rifas, social_contenido |  |
| `VIDEO_NO_PREPARADO` | No pudimos preparar este video. Recházalo y pídele a la persona que suba otro. | social_contenido |  |
| `VIDEO_NO_RETIRABLE` | Este video ya no se puede retirar. | social_contenido |  |
| `VIDEO_NO_SE_LEE` | No pude leer este video. Súbelo en MP4 o MOV. | asistente |  |
| `VIDEO_RECHAZADO` |  | transparencia |  |
| `VIDEO_SIN_VOZ` | En este video no oigo a nadie hablar. Escríbeme lo que quieres decir y lo reviso contra las reglas. | asistente |  |
| `VIDEO_YA_DECIDIDO` | Este video ya no está vigente. | social_contenido |  |
| `VIDEO_YA_ENVIADO` | Ya enviaste este archivo. Sube otro o revisa Mis videos. | social_contenido |  |
| `VIN_INVALIDO` | El número de chasis tiene {premios.LARGO_CHASIS} caracteres. Llevas {len(chasis)}. | rifas |  |
| `YA_APELASTE` | Ya apelaste esta sanción. Solo se puede apelar una vez. | social_mensajes |  |
| `YA_CONFIRMADO` | Ya confirmaste que recibiste el premio. | dinero_entrega | en, pt |
| `YA_EN_RECLAMOS` | Este reporte ya se pasó a Reclamos y fraude. | social_mensajes |  |
| `YA_ESTAS_EN_VIVO` | Ya estás en vivo con otra rifa. Termina ese primero. | en_vivo | en, pt |
| `YA_ES_RESPONSABLE` | El caso ya está a nombre de {persona(nuevo)['nombre']}. | acceso |  |
| `YA_FIRMADA` | Otra persona ya dio la primera firma de {que}. Actualiza la página para ver cómo va. | dinero_entrega |  |
| `YA_NO_ERES_MIEMBRO` | Ya no eres parte de este grupo. | social_mensajes |  |
| `YA_RESUELTO` | Esta rifa ya tiene una decisión. | dinero_entrega |  |
