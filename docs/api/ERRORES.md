# Códigos de error de la API de Clover

Generado por `backend/scripts/exportar_contrato.py` a partir del código. Formato de todo error:
`{"error": {"codigo": "…", "mensaje": "…", "detalles": {…}}}`. Las apps deciden por `codigo` (estable)
y muestran `mensaje` (español, tuteando). Los mensajes con `{…}` llevan datos del caso.

| Código | Mensaje de ejemplo | Módulo |
| --- | --- | --- |
| `ACCION_DESCONOCIDA` | Esa acción no se puede pedir con doble aprobación. | aprobaciones |
| `ACCION_INVALIDA` | La acción no existe. | transparencia |
| `ACCION_NO_APLICA` | Esta partida no se resuelve con una devolución. | dinero_entrega |
| `ACCION_NO_ENCONTRADA` | No encontramos esa propuesta. | asistente |
| `ACCION_NO_PERMITIDA` | No se puede «{acc.value}» con el sorteo en «{ESTADOS_TEXTO[E(s.estado)]}». | transparencia |
| `ACCION_VENCIDA` | Esta propuesta venció. Pídela de nuevo. | asistente |
| `ACCION_YA_RESUELTA` | Esta propuesta ya se resolvió. | asistente |
| `ACTA_ANTES_DE_TIEMPO` | Podrás llenar el acta el día de la entrega. | dinero_entrega |
| `ACTA_FIRMADA` | El acta ya tiene las dos firmas. | transparencia |
| `ACTA_INCOMPLETA` | Te falta{'n' if len(faltan) > 1 else ''} {len(faltan)} dato{'s' if len(faltan) > 1 else ''} para  | dinero_entrega |
| `ACTA_NO_DISPONIBLE` | Podrás llenar el acta cuando la entrega esté confirmada con el ganador. | dinero_entrega, transparencia |
| `ACTO_REQUERIDO` | Escribe el número del acto de la autoridad que autoriza la nueva fecha. | transparencia |
| `ADAPTADOR_DESCONOCIDO` | CLOVER_TRN_SELLADOR={nombre} no existe. | adaptadores |
| `ADAPTADOR_NO_IMPLEMENTADO` | El sorteo con Chainlink VRF real no está construido: es la fase 3, que espera la respuesta de Coljuegos  | adaptadores |
| `ADJUNTO_INVALIDO` | Los adjuntos se suben primero a /archivos y se envía su referencia ARC-…. | asistente |
| `ADJUNTO_NO_ENCONTRADO` | No encontramos esa foto. | social_mensajes |
| `ALERTA_CERRADA` | Esta alerta ya se decidió. | soporte_control |
| `ALERTA_NO_ENCONTRADA` | No encontramos esa alerta. | soporte_control |
| `ALIAS_INVALIDO` | Usa letras, números, punto, guion o espacio en tu alias. | acceso, social_contenido |
| `ALIAS_OCUPADO` | Ese alias ya existe. Prueba con otro. | social_contenido |
| `ALMACEN_NO_CONFIGURADO` | Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde. | archivos |
| `ALMACEN_NO_DISPONIBLE` | No pudimos guardar ni leer el archivo ahora. Inténtalo más tarde. | archivos |
| `ANTES_DE_LA_ENTREGA` | Podrás confirmarlo el día acordado para la entrega. | dinero_entrega |
| `APELACION_CORTA` | Cuéntanos con al menos 20 caracteres por qué apelas. | social_mensajes |
| `APELACION_LARGA` | La apelación puede tener hasta 1.000 caracteres. | social_mensajes |
| `APELACION_NO_ENCONTRADA` | No encontramos esa apelación. | social_mensajes |
| `APP_DESCONOCIDA` | La app debe ser «compradores» o «rifadores». | asistente |
| `APROBACION_NO_ENCONTRADA` | No encontramos esa aprobación. | aprobaciones, rifas |
| `APROBACION_PENDIENTE` | Ya hay un pedido pendiente sobre esto ({ya.codigo}). Resuélvelo o retíralo antes de pedir otro. | aprobaciones |
| `APROBO_LA_RIFA` | Quien aprobó esta rifa no puede armar su sorteo. Pídeselo a otra persona del equipo. | transparencia |
| `ARCHIVOS_INVALIDOS` | Manda una o dos fotos del documento (frente y reverso). | jugadores |
| `ARCHIVO_DEMASIADO_GRANDE` | El archivo pesa más de {texto} MB. Sube uno más liviano. | archivos |
| `ARCHIVO_EN_USO` | Este archivo ya hace parte de una rifa enviada a revisión y no se puede borrar. | archivos |
| `ARCHIVO_INVALIDO` | Sube el archivo antes de guardarlo. | archivos, social_contenido, social_mensajes |
| `ARCHIVO_MUY_GRANDE` | El PDF de un boleto pesa menos de 5 MB. | transparencia |
| `ARCHIVO_NO_ES_BOLETO` | Este archivo no es un boleto de Clover o le faltan los datos de verificación. | transparencia |
| `ARCHIVO_REQUERIDO` | Sube la declaración firmada. | dinero_entrega, transparencia |
| `ARCHIVO_VACIO` | El archivo está vacío. Elige otro. | archivos |
| `AREA_INVALIDA` | Elige a qué área escalas. | soporte_control |
| `ARMADO_FUERA_DE_HORA` | El sorteo se arma entre las {comun.fecha_hora(desde)} y las {comun.fecha_hora(hasta)}. | transparencia |
| `ASIENTO_DESCUADRADO` | El asiento contable no cuadra. | pagos |
| `ASISTENTE_NO_DISPONIBLE` | El asistente no está disponible ahora. Intenta de nuevo más tarde. | asistente |
| `AUTOMATICA_NO_PERMITIDA` | Solo hay respuestas automáticas en chats con un rifador, en su nombre. | social_mensajes |
| `AUTORIZACION_REQUERIDA` | Necesitamos tu autorización para crear la cuenta. | acceso |
| `AVISO_INVALIDO` | El aviso está incompleto. | dinero_entrega, transparencia |
| `BANCO_NO_CONFIGURADO` | Los desembolsos reales todavía no están disponibles. Falta integrar el banco. | dinero_entrega |
| `BLOQUEADO_EN_CORRECCION` |  | rifas |
| `BLOQUEO_NO_ENCONTRADO` | Esa cuenta no tiene un bloqueo vigente. | soporte_control |
| `BLOQUES_DEMASIADOS` | Pide como máximo {_miles(MAX_BLOQUES)} bloques: usa un tamaño de bloque mayor. | boletos |
| `BOLETOS_INVALIDOS` | Elige boletos de una sola rifa. | dinero_entrega |
| `BOLETO_NO_ENCONTRADO` | No encontramos ese boleto. | boletos, dinero_entrega, transparencia |
| `CAMBIO_ENTRE_TANTO` | El valor cambió después de este pedido. Recházalo y pide uno nuevo sobre el valor vigente. | soporte_control |
| `CAMBIO_NO_PERMITIDO` | Una expulsión se confirma o se levanta (con doble aprobación). | social_mensajes |
| `CAMBIO_POSTERIOR` | La descripción cambió después. Edítala desde el paso Premio. | asistente |
| `CANAL_CERRADO` | Este canal está cerrado. Los compradores pueden seguir leyéndolo. | social_mensajes |
| `CANAL_INVALIDO` | Elige correo o celular. | acceso |
| `CANAL_NO_DISPONIBLE` | El canal se abre cuando la rifa sale a la venta. | social_mensajes |
| `CANAL_NO_ENCONTRADO` | No encontramos el canal de esa rifa. | social_mensajes |
| `CASILLAS_SIN_MARCAR` | Marca las dos casillas para seguir. | rifas |
| `CASO_CERRADO` | Este caso ya está cerrado. Si necesitas algo más, abre uno nuevo. | soporte_control |
| `CASO_NO_ENCONTRADO` | No encontramos ese caso. | asistente, soporte_control |
| `CASO_RESUELTO` | Este caso ya se resolvió. | asistente |
| `CATEGORIA_NO_PERMITIDA` | Elige una categoría de la lista: {opciones}. | catalogo |
| `CATEGORIA_REPETIDA` | Ya existe una categoría con ese nombre. | soporte_control |
| `CELULAR_INVALIDO` | Escribe un celular de 10 cifras que empiece por 3. | acceso |
| `CIERRE_ANTICIPADO` | Todavía no puedes cerrar las ventas. Cierran {texto}. | sorteos |
| `CIERRE_VENTAS_PASADO` | Ya pasó el cierre de ventas de esta rifa. No se puede publicar. | rifas |
| `CODIGOS_REQUERIDOS` | Envía al menos un código de rifa. | asistente |
| `CODIGO_BLOQUEADO` | El código se bloqueó por intentos fallidos. Pídele al ganador que genere uno nuevo en su app. | dinero_entrega |
| `CODIGO_INCORRECTO` | El código no es correcto. Te quedan {restantes} {plural}. | acceso |
| `CODIGO_INEXISTENTE` | Pide un código nuevo para seguir. | acceso |
| `CODIGO_INVALIDO` | Escribe el código completo: CLV-0000-XXXX. | boletos, dinero_entrega |
| `CODIGO_NO_DISPONIBLE` | Este premio ya no necesita código: está entregado o prescrito. | dinero_entrega |
| `CODIGO_NO_ENCONTRADO` | No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o  | boletos, transparencia |
| `CODIGO_NO_GENERADO` | No pudimos generar el código del boleto. | boletos, dinero_entrega |
| `CODIGO_VENCIDO` | Este código venció. Vuelve a escribir tu usuario y tu contraseña. | acceso, dinero_entrega |
| `CODIGO_YA_USADO` | Ya entregaste tu código al recibir el premio. | dinero_entrega |
| `COMENTARIO_LARGO` | El comentario puede tener hasta 200 caracteres. | dinero_entrega |
| `COMPROBANTE_NO_DISPONIBLE` | Este comprobante todavía no existe. Aparece cuando se complete el paso. | soporte_control |
| `CONFIRMACION_REQUERIDA` | Para seguir, confirma con el botón. | asistente, dinero_entrega, rifadores, social_contenido |
| `CONTRACARGO_ABIERTO` | La rifa tiene un contracargo abierto. Resuélvelo antes de pagar. | dinero_entrega |
| `CONTRACARGO_NO_ENCONTRADO` | No encontramos ese contracargo. | dinero_entrega |
| `CONTRACARGO_SIN_RESPUESTA` | Un contracargo sin respuesta no se puede ganar. | dinero_entrega |
| `CONTRASENA_CORTA` | La contraseña debe tener al menos {PANEL_CONTRASENA_MINIMO} caracteres. | acceso |
| `CONVERSACION_CERRADA` | Esta conversación está cerrada. | social_mensajes |
| `CONVERSACION_CONSIGO` | No puedes escribirte a ti mismo. | social_mensajes |
| `CONVERSACION_NO_ENCONTRADA` | No encontramos esa conversación. | asistente |
| `COORDINACION_NO_DISPONIBLE` |  | dinero_entrega |
| `CORRECCION_IGUAL` | La respuesta corregida tiene que ser distinta de la original. | asistente |
| `CORRECCION_LARGA` | La respuesta corregida puede tener hasta 600 caracteres. | asistente |
| `CORRECCION_NO_CUMPLE` | La respuesta corregida también tiene que cumplir las reglas del asistente. | asistente |
| `CORRECCION_NO_ENCONTRADA` | Este sorteo no tiene una corrección esperando aprobación. | sorteos |
| `CORRECCION_NO_PERMITIDA` | La rifa ya avanzó a la entrega del premio: su resultado no se corrige desde Sorteos. | sorteos |
| `CORRECCION_PENDIENTE` | El resultado de esta rifa tiene una corrección esperando la segunda aprobación. Liquida después. | sorteos |
| `CORREO_INVALIDO` | Escribe un correo válido, por ejemplo nombre@correo.com. | acceso |
| `CORREO_NO_ENVIADO` | No pudimos enviarte el código. Inténtalo de nuevo en un momento. | acceso |
| `CREDENCIALES_INVALIDAS` |  | acceso |
| `CUENTAS_REQUERIDAS` | Elige qué cuentas bloqueas. | soporte_control |
| `CUENTA_BLOQUEADA` | Bloqueamos el ingreso por {PANEL_BLOQUEO_MINUTOS} minutos después de  | acceso |
| `CUENTA_BLOQUEADA_POR_REVISION` | Tu cuenta está bloqueada mientras revisamos un caso. Si es un error, comunícate con soporte de Clover. | acceso |
| `CUENTA_CON_BOLETOS` | No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una  | acceso |
| `CUENTA_CON_RIFAS` | No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte. | acceso |
| `CUENTA_DEL_EQUIPO` | Esa es una cuenta del equipo del panel: su acceso se cambia en Configuración, no aquí. | soporte_control |
| `CUENTA_EXPULSADA` | Tu cuenta de Clover está cerrada por una expulsión. Tus boletos vigentes siguen siendo válidos para el  | acceso, social_mensajes |
| `CUENTA_FUERA_DE_LA_ALERTA` | Solo puedes bloquear desde aquí las cuentas que están en la alerta. | soporte_control |
| `CUENTA_NO_VERIFICADA` | La cuenta bancaria del rifador no está verificada. No se puede pagar. | dinero_entrega |
| `CUENTA_SUSPENDIDA` | Tu cuenta está suspendida mientras revisamos un caso. Por ahora no puedes comprar boletos, crear ni  | acceso, social_mensajes |
| `CUENTA_YA_BLOQUEADA` | Esa cuenta ya está bloqueada. | soporte_control |
| `CURSOR_INVALIDO` | La lista cambió. Vuelve a cargarla desde el principio. | social_contenido |
| `DATOS_DE_TARJETA` |  | asistente |
| `DATOS_EVIDENCIA_LARGOS` | Los datos del documento son demasiado largos. | rifas |
| `DATOS_INCOMPLETOS` | Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento. | asistente, boletos |
| `DATOS_INVALIDOS` | Revisa {campo}: debe tener entre {minimo} y {maximo} caracteres. | acceso, archivos, boletos |
| `DATOS_JUGADOR_INCOMPLETOS` | Completa tu registro antes de confirmarlo. | jugadores |
| `DATOS_JUGADOR_POR_ACTUALIZAR` | Han pasado 12 meses desde que confirmaste tus datos. Revísalos para seguir comprando. | jugadores |
| `DATOS_NOMINATIVOS` | Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un  | acceso |
| `DATO_INVALIDO` |  | jugadores |
| `DATO_REQUERIDO` | Falta un dato obligatorio del registro. | jugadores |
| `DECISION_ABIERTA` | Ya hay una propuesta esperando la segunda firma. | transparencia |
| `DECISION_INVALIDA` | Elige aprobar o rechazar. | dinero_entrega, soporte_control |
| `DECISION_NO_ENCONTRADA` | No hay una propuesta abierta con ese número. | transparencia |
| `DECISION_PROPIA` | Este reporte es sobre ti: lo decide otra persona del equipo. | social_mensajes |
| `DECLARACION_NO_DISPONIBLE` | Disponible cuando acuerden la entrega. | dinero_entrega |
| `DECLARACION_YA_RECIBIDA` | Ya recibimos la declaración. Clover la está revisando. | dinero_entrega |
| `DEMASIADAS_CONEXIONES` | Ya tienes otras conexiones en vivo abiertas. Cierra alguna e intenta de nuevo. | social_mensajes |
| `DEMASIADAS_CONSULTAS` | Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo. | core |
| `DEMASIADAS_EVIDENCIAS` | Puedes adjuntar hasta {max_ev} capturas. | social_mensajes |
| `DEMASIADAS_FOTOS` | Puedes subir hasta {FOTOS_MAXIMO} fotos. | rifas |
| `DEMASIADAS_INVITACIONES` | Puedes enviar hasta {maximo} invitaciones al día. | social_mensajes |
| `DEMASIADAS_NOVEDADES` | Puedes publicar hasta {tope} novedades al día. Mañana puedes seguir. | social_mensajes |
| `DEMASIADAS_PREGUNTAS` | Hiciste muchas preguntas en poco tiempo. Intenta más tarde. | social_contenido |
| `DEMASIADOS_ADJUNTOS` | Puedes enviar hasta {max_adj} fotos por mensaje. | social_mensajes, soporte_control |
| `DEMASIADOS_INTENTOS` | Hiciste demasiados intentos. Vuelve a escribir tu usuario y tu contraseña. | acceso |
| `DEMASIADOS_INTERESES` | Elige hasta {MAX_INTERESES} intereses. | acceso |
| `DEMASIADOS_MENSAJES` | Enviaste muchos mensajes seguidos. Espera un minuto y vuelve a intentarlo. | social_mensajes |
| `DEMASIADOS_REPORTES` | Enviaste muchos reportes hoy. Vuelve a intentarlo mañana. | social_mensajes |
| `DEPARTAMENTO_INVALIDO` | El departamento va con su código DANE de 2 cifras (05, 11…). | social_contenido |
| `DESCRIPCION_LARGA` | La descripción puede tener hasta 200 caracteres. | social_mensajes |
| `DESEMBOLSO_NO_ENCONTRADO` | Esta rifa todavía no tiene liquidación: el desembolso se arma al liquidarla. | dinero_entrega |
| `DESEMBOLSO_NO_POR_APROBAR` | Este desembolso no está esperando aprobación. | dinero_entrega |
| `DESEMBOLSO_NO_RETENIDO` | El desembolso no está retenido. | dinero_entrega |
| `DESEMBOLSO_RETENIDO` | El desembolso está retenido. Libéralo antes de seguir. | dinero_entrega |
| `DESEMBOLSO_YA_ENVIADO` | La orden ya salió al banco: no se puede retener desde el panel. | dinero_entrega |
| `DESEMBOLSO_YA_PEDIDO` | Este desembolso ya está pedido. | dinero_entrega |
| `DESHACER_VENCIDO` | Ya no se puede deshacer esta aprobación. Si hace falta, retira el video. | social_contenido |
| `DESISTIMIENTO_NO_PERMITIDO` | Solo se desiste del trámite de una rifa aprobada o radicada. | rifas |
| `DESTINO_DESCONOCIDO` | Elige a quién se escala. | asistente |
| `DESTINO_EN_USO` | Ese {dato} ya es de otra cuenta. Usa otro o ingresa con esa cuenta. | acceso |
| `DESTINO_NO_APLICA` | «Reportes» solo aplica a respuestas automáticas. | asistente |
| `DESTINO_REQUERIDO` | Dinos con quién quieres hablar. | social_mensajes |
| `DETALLE_MUY_LARGO` | Cuéntanos lo que pasó en hasta 500 caracteres. | social_mensajes |
| `DEVOLUCION_NO_ENCONTRADA` | No encontramos esa devolución. | dinero_entrega |
| `DEVOLUCION_NO_FALLIDA` | Solo se reintenta una devolución que falló en la pasarela. | dinero_entrega |
| `DEVOLUCION_NO_POR_APROBAR` | Esta devolución no espera aprobación. | dinero_entrega |
| `DEVOLUCION_NO_RETENIBLE` | Solo se retiene una devolución que espera aprobación. | dinero_entrega |
| `DEVOLUCION_NO_RETENIDA` | La devolución no está retenida. | dinero_entrega |
| `DEVOLUCION_RETENIDA` | La devolución está retenida. | dinero_entrega |
| `DIRECCION_INVALIDA` | Escribe la dirección completa, con ciudad. | dinero_entrega |
| `DISPOSITIVO_NO_ENCONTRADO` | No encontramos ese dispositivo en tu cuenta. | acceso |
| `DOCUMENTO_DISTINTO` | Tus boletos están a nombre de otro documento. Escríbenos para cambiarlo. | jugadores |
| `DOCUMENTO_EN_USO` | Ese documento ya está registrado en otra cuenta. | jugadores |
| `DOCUMENTO_INVALIDO` | Escribe solo números, sin puntos ni espacios. | acceso |
| `DOCUMENTO_NO_EDITABLE` | Tu documento ya está registrado y no se puede cambiar desde aquí. Escríbenos a soporte. | acceso |
| `DOCUMENTO_VENCIDO` | Tu documento está vencido. Renuévalo para jugar. | jugadores |
| `DOCUMENTO_YA_REGISTRADO` | Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta. | acceso |
| `DURACION_INVALIDA` | Elige una duración de la lista:  | social_mensajes |
| `ENLACE_NO_VALIDO` | Este enlace ya no sirve. Pide uno nuevo a quien te invitó. | social_mensajes |
| `ENTRADA_INVALIDA` | Elige quién puede entrar al grupo. | social_mensajes |
| `ENTREGA_ABIERTA` | Los pagos al rifador solo salen con la entrega cerrada. | dinero_entrega |
| `ENTREGA_CERRADA` | La entrega ya está cerrada. | dinero_entrega |
| `ENTREGA_NO_CERRABLE` | Solo se cierra una entrega con el acta registrada y por revisar. | dinero_entrega |
| `ENTREGA_NO_PAUSABLE` | La entrega ya está en pausa, cerrada o no existe. | dinero_entrega |
| `ENTREGA_NO_PAUSADA` | La entrega no está en pausa. | dinero_entrega |
| `ENTREGA_PAUSADA` | La entrega está en pausa mientras Clover revisa un caso. Te avisamos cuando siga. | dinero_entrega |
| `ENTREGA_SIN_ACTA` | Solo se pide corrección de un acta registrada y por revisar. | dinero_entrega |
| `ERROR_INTERNO` | No pudimos guardar el archivo. Inténtalo de nuevo. | archivos |
| `ESCENARIO_INVALIDO` | Ese escenario del proveedor simulado no existe. | dinero_entrega |
| `ESCENARIO_SOLO_EN_ENSAYO` | El escenario de la verificación solo existe en el entorno de ensayo. | rifadores, rifas |
| `ESPERA_INVALIDA` | Se puede seguir esperando hasta las {comun.hora_seg(maximo)} como máximo. | transparencia |
| `ESPERA_PARA_REENVIAR` | Puedes pedir otro código en {int(espera.total_seconds())} segundos. | acceso |
| `ESTADO_INVALIDO` | Elige una pestaña de la lista. | social_mensajes, sorteos |
| `EVENTO_NO_ENCONTRADO` | No encontramos ese registro de la bitácora. | auditoria |
| `EVIDENCIAS_SIN_REVISAR` | Marca «Revisé las dos nuevas evidencias» para dar la segunda aprobación. | sorteos |
| `EVIDENCIA_INVALIDA` | Elige al menos una evidencia de la lista. | dinero_entrega |
| `EVIDENCIA_NO_DISPONIBLE` | Esa evidencia no está disponible para este pago. | dinero_entrega |
| `EVIDENCIA_NO_ENCONTRADA` | No encontramos ese documento. | rifas |
| `EXPORTACION_MUY_GRANDE` | Son {total} registros. Acota las fechas o los filtros para exportar como mucho {MAXIMO_EXPORTACION}. | auditoria, soporte_control |
| `FACTURA_A_NOMBRE_DE_OTRO` |  | rifas |
| `FALLA_REQUERIDA` | Marca al menos un tipo de falla. | asistente |
| `FALTAN_FUENTES` | Falta capturar la fuente {' y la '.join(faltan)}. Hacen falta las dos para confirmar. | sorteos |
| `FALTA_DECLARACION` | Sube primero tu declaración jurada firmada. | dinero_entrega |
| `FALTA_SERIAL` | Escribe el número de serie del premio. | rifas |
| `FECHA_FUERA_DE_PLAZO` | La fecha debe ser antes del {comun.fecha_txt(limite + timedelta(days=1))}. | dinero_entrega |
| `FECHA_FUTURA` | La fecha de radicación no puede ser posterior a hoy. | rifas |
| `FECHA_INVALIDA` | Escribe la fecha como AAAA-MM-DD. | dinero_entrega, transparencia |
| `FECHA_SORTEO_INVALIDA` | La {lot.nombre} juega los {dias[lot.dia_semana]}. Elige otra fecha. | catalogo |
| `FECHA_SORTEO_MUY_CERCANA` | La fecha del sorteo debe estar a más de {params.dias_minimos_sorteo} días de hoy.  | catalogo |
| `FECHA_SORTEO_NO_COINCIDE` | La fecha del sorteo de la lotería debe ser la del sorteo de esta rifa: {esperada:%d/%m/%Y}. | sorteos |
| `FILTRO_INVALIDO` | Elige «para_ti» o «siguiendo». | social_contenido, social_mensajes |
| `FIRMA_INVALIDA` | El aviso no viene firmado por el banco o la pasarela. | dinero_entrega, pagos |
| `FORMATO_INVALIDO` | El formato es PDF o CSV. | soporte_control |
| `FORMATO_NO_DISPONIBLE` | Por ahora la bitácora se exporta solo en CSV | auditoria, soporte_control |
| `FOTO_INVALIDA` | La referencia de una foto es demasiado larga. | rifas |
| `FOTO_NO_ENCONTRADA` | Este perfil no tiene foto. | social_contenido |
| `FRANJA_INVALIDA` | Elige una de las franjas disponibles. | dinero_entrega |
| `FUENTES_INCOMPLETAS` | La corrección lleva las dos fuentes nuevas: la 1 y la 2. | sorteos |
| `FUENTES_INVALIDAS` | Revisa las dos fuentes nuevas: cada una lleva fuente (1 o 2), nombre, premio mayor de 4 cifras,  | sorteos |
| `FUENTE_SIN_CAPTURA` | La fuente {fuente} todavía no está capturada: no hace falta pedir una nueva captura. | sorteos |
| `GNA_NO_DISPONIBLE` | El sorteo con número aleatorio todavía no está disponible. | transparencia |
| `GRUPO_EN_REVISION` | Este grupo está en revisión o cerrado: no se puede editar. | social_mensajes |
| `GRUPO_LLENO` | Este grupo llegó al máximo de {maximo:,} miembros. | social_mensajes |
| `GRUPO_NO_PERMITIDO` | Elige un grupo de la lista de categorías. | rifas |
| `ID_CLIENTE_REPETIDO` | Ese identificador ya se usó en otra conversación. | social_mensajes |
| `INGRESO_CON_CONTRASENA` | Al panel se entra con usuario, contraseña y código. Usa la pantalla de ingreso del panel. | acceso |
| `INGRESO_SOLO_CORREO` | Por ahora el ingreso es solo con correo. | acceso |
| `INTENTO_INEXISTENTE` | Vuelve a escribir tu usuario y tu contraseña. | acceso |
| `INTERES_NO_PERMITIDO` | Elige tus intereses de la lista de categorías. | acceso |
| `INVITACION_NO_ENCONTRADA` | No tienes una invitación a este grupo. | social_mensajes |
| `INVITADO_NO_ENCONTRADO` | Ese correo no está en la lista de invitados. | piloto |
| `LECTOR_NO_CONFIGURADO` | Todavía no podemos leer tu documento automáticamente. Escribe tus datos a mano. | jugadores |
| `LECTURA_NO_ENCONTRADA` | Esa lectura ya no está. Vuelve a tomar las fotos. | jugadores |
| `LIMITE_ASISTENTE` | Llegaste al límite del asistente de este mes. Vuelve a estar disponible el {rifas.fecha_txt(fin)}. | asistente |
| `LIMITE_GRUPOS` | Ya creaste {maximo} grupos, el máximo. Para crear otro, cierra uno. | social_mensajes |
| `LIMITE_INVALIDO` | Escribe un límite entre $ 0 y $ 10.000.000. | asistente |
| `LIMITE_MENSAJES_DIA` | Llegaste al máximo de {maximo} mensajes de hoy con el asistente. Vuelve mañana. | asistente |
| `LIMITE_NUMEROS` | Puedes elegir hasta {params.max_numeros_por_compra} números por compra. | boletos |
| `LIQUIDACION_EXISTENTE` | Esta rifa ya tiene su liquidación. No se calcula dos veces. | sorteos |
| `LIQUIDACION_NO_ENCONTRADA` | Esta rifa todavía no tiene liquidación. Se calcula después del sorteo. | sorteos |
| `LISTA_MOTIVOS_DESCONOCIDA` | No existe la lista de motivos «{lista}». | catalogo |
| `LISTA_NO_SELLADA` | La lista de vendidos se sella al cierre de ventas. | transparencia |
| `LISTA_PRIVADA` | Solo tú ves quién te sigue. Los demás ven la cifra. | social_contenido |
| `LOTERIA_NO_DISPONIBLE` | Con {comun.miles(rifa.cantidad_boletos)} boletos solo se puede sortear con número aleatorio: el premio  | transparencia |
| `LOTERIA_NO_HABILITADA` | Esa lotería no está habilitada. | catalogo |
| `LOTE_NO_ENCONTRADO` | No encontramos ese lote. | transparencia |
| `LOTE_SIN_FALLA` | Solo se reintenta un lote pendiente o con falla. | transparencia |
| `MAYORIA_DE_EDAD_REQUERIDA` | Para comprar debes ser mayor de 18 años. | acceso |
| `MAYOR_DE_EDAD_REQUERIDO` | Para crear un grupo confirma primero que eres mayor de edad. | social_mensajes |
| `MEDIO_DE_PAGO_INVALIDO` | Elige un medio de pago: {_enumerar(nombres).replace(' y ', ' o ')}. | boletos |
| `MEDIO_PAGO_INVALIDO` | Elige un medio de pago de la lista. | rifas |
| `MENOR_DE_EDAD` | Para jugar en Clover debes tener {minima} años o más. | asistente, jugadores |
| `MENSAJE_LARGO` | Escribe hasta {largo} caracteres. | asistente |
| `MENSAJE_MUY_LARGO` | El mensaje puede tener hasta {maximo} caracteres. | social_mensajes |
| `MENSAJE_NO_ENCONTRADO` | No encontramos esa respuesta. | asistente |
| `MENSAJE_VACIO` | Escribe tu pregunta. | asistente, social_mensajes |
| `MES_INVALIDO` | Escribe el mes como AAAA-MM, por ejemplo 2026-12. | sorteos |
| `MIEMBRO_NO_ENCONTRADO` | Esa persona no está en el grupo. | social_mensajes |
| `MISMA_PERSONA` | Tú pediste este cambio: la segunda aprobación la da otra persona del equipo. | aprobaciones, dinero_entrega, transparencia |
| `MISMO_DESTINO` | Ese ya es tu {dato}. Escribe uno nuevo. | acceso |
| `MODO_DESCONOCIDO` | Elige cuándo contesta: «espera» o «al_instante». | asistente |
| `MODO_NO_SIMULADO` | Solo el operador simulado puede radicar sin responder. | rifas |
| `MODO_OPERADOR_INVALIDO` | Modo de operador desconocido: {modo}. | operador |
| `MODULO_NO_DISPONIBLE` | La mensajería todavía no está disponible. | core, dinero_entrega |
| `MONTO_INVALIDO` | El valor del contracargo no es válido. | dinero_entrega, pagos |
| `MOTIVO_CORTO` | Escribe el motivo (mínimo 10 caracteres): queda en el acta. | transparencia |
| `MOTIVO_DESCONOCIDO` | Elige un motivo de la lista. | catalogo, rifadores, social_mensajes |
| `MOTIVO_MUY_LARGO` | El motivo no puede pasar de {motivos.MAXIMO_DETALLE} caracteres. | aprobaciones, catalogo |
| `MOTIVO_OBLIGATORIO` | Escribe el motivo. El rifador lo ve. | rifas |
| `MOTIVO_REQUERIDO` | Escribe el motivo con al menos {MINIMO_DETALLE_RECHAZO_LIBRE} caracteres. | aprobaciones, catalogo, rifadores, social_contenido |
| `MUNICIPIO_NO_ENCONTRADO` | No encontramos ese municipio (código DANE de 5 dígitos). | jugadores |
| `NIT_YA_REGISTRADO` | Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos. | rifadores |
| `NOMBRE_CON_CONTACTO` | El nombre no puede tener teléfonos, correos ni enlaces. | social_mensajes |
| `NOMBRE_CORTO` | Escribe un nombre de al menos 3 caracteres. | social_mensajes |
| `NOMBRE_LARGO` | El nombre puede tener hasta 40 caracteres. | social_mensajes |
| `NORMA_REQUERIDA` | Este valor viene de la ley: solo cambia con una norma o una instrucción de la autoridad.  | soporte_control |
| `NOTA_REQUERIDA` | Escribe una nota para quien lo recibe. | asistente, sorteos |
| `NOTIFICACION_INVALIDA` | La notificación de la pasarela está incompleta. | pagos |
| `NOTIFICADOR_NO_CONFIGURADO` | Todavía no hay proveedor de correo ni de SMS para producción. | acceso |
| `NOVEDAD_MUY_LARGA` | La novedad puede tener hasta {maximo} caracteres. | social_mensajes |
| `NOVEDAD_NO_ENCONTRADA` | No encontramos esa novedad. | social_mensajes |
| `NOVEDAD_VACIA` | Escribe la novedad antes de publicarla. | social_mensajes |
| `NO_AUTENTICADO` | Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir. | acceso, social_contenido |
| `NO_A_TI_MISMO` | No puedes preguntar en tu propia rifa. | social_contenido |
| `NO_ENCONTRADO` | No encontramos lo que buscas. | core |
| `NO_ES_GRUPO` | Solo se cierra un grupo desde un reporte de grupo. | social_mensajes |
| `NO_HAY_OBSERVACIONES` | Esta rifa no tiene observaciones por corregir. | rifas |
| `NO_PUEDES_ESCRIBIR` | No puedes escribirle a esta persona. | social_mensajes |
| `NO_PUEDES_PREGUNTAR` | No puedes publicar preguntas en esta rifa. | social_contenido |
| `NO_SE_ARCHIVA` | Los canales no se archivan. Puedes silenciarlos. | social_mensajes |
| `NO_SE_PUEDE_BLOQUEAR` | No puedes bloquear al equipo de Clover. | social_contenido |
| `NO_SE_PUEDE_DESHACER` | Este cambio se deshace desde su paso. | asistente |
| `NO_TE_BLOQUEAS` | No puedes bloquear tu propia cuenta. | soporte_control |
| `NUEVA_CAPTURA_PENDIENTE` | Se pidió una nueva captura de la fuente {' y la '.join(map(str, pendientes))}.  | sorteos |
| `NUEVA_CAPTURA_YA_PEDIDA` | Ya se pidió una nueva captura de la fuente {fuente}. Espera a que la reemplacen. | sorteos |
| `NUEVO_INTENTO_NO_PERMITIDO` | Con este motivo no se puede permitir un nuevo intento. | rifadores |
| `NUMEROS_NO_DISPONIBLES` | No quedan suficientes números disponibles en esta rifa. | boletos |
| `NUMEROS_REPETIDOS` | Elegiste el {_enumerar([_f(n, rifa) for n in repetidos])} más de una vez. | boletos |
| `NUMERO_FUERA_DE_RANGO` | Esta rifa va de {_f(0, rifa)} a {_f(ultimo, rifa)}. | boletos |
| `NUMERO_REQUERIDO` | Escribe el número de autorización tal como aparece en la resolución. | rifas |
| `NUMERO_YA_RECIBIDO` | Este sorteo ya tiene su número: no se cambia ni se repite. | transparencia |
| `OBJETIVO_NO_ENCONTRADO` | No encontramos lo que quieres reportar. | social_mensajes |
| `OBJETIVO_REQUERIDO` | Dinos qué quieres reportar. | social_mensajes |
| `OBJETO_REQUERIDO` | Di sobre qué objeto es el pedido. | aprobaciones |
| `OBSERVACION_REQUERIDA` | Copia la observación del operador tal como llegó. | rifas |
| `OPCION_INVALIDA` | Elige sortear de nuevo o devolver a los compradores. | dinero_entrega, social_contenido |
| `OPERADOR_NO_DISPONIBLE` | El modo de operador «{self.modo}» todavía no está integrado. {self._razon} | operador |
| `OTS_NO_DISPONIBLE` | La prueba .ots existe cuando el lote se sella con OpenTimestamps. En ensayo el sello es simulado. | transparencia |
| `PAGO_DESCONOCIDO` | No sabemos a quién devolver: abre un caso. | dinero_entrega |
| `PAGO_EN_CURSO` | Ya hay un pago en curso para esta reserva. Espera su resultado. | boletos |
| `PAGO_NO_ENCONTRADO` | No encontramos el pago {ref}. | dinero_entrega, pagos |
| `PAGO_NO_POR_DEVOLVER` | Ese pago no está pendiente de devolución en Pagos. | dinero_entrega |
| `PAGO_PREVIO_PENDIENTE` |  | rifas |
| `PAGO_PREVIO_YA_HECHO` | Esta rifa ya está pagada. No tienes que pagar de nuevo. | rifas |
| `PAGO_SIN_MANEJADOR` | No hay quien aplique pagos de tipo {pago.tipo}. | pagos |
| `PARAMETRO_CAMBIO_ENTRE_TANTO` | El parámetro cambió después de este pedido. Rechaza el pedido y haz uno nuevo con el valor vigente. | aprobaciones |
| `PARAMETRO_FALTANTE` | Falta el parámetro «{nombre}» en la configuración. | catalogo |
| `PARAMETRO_INEXISTENTE` | No existe el parámetro «{clave}». | aprobaciones, soporte_control |
| `PARTIDAS_ABIERTAS` | Falta{'n' if abiertas > 1 else ''} {abiertas} partida{'s' if abiertas > 1 else ''} por resolver. | dinero_entrega |
| `PARTIDA_NO_ENCONTRADA` | No encontramos esa partida en esta rifa. | dinero_entrega |
| `PASARELA_NO_CONFIGURADA` | No pudimos leer el corte: no hay pasarela real configurada. | dinero_entrega, pagos |
| `PASO_INCOMPLETO` |  | rifas |
| `PEDIDO_NO_PERMITIDO` | La segunda aprobación de un desembolso se abre al dar la primera en Finanzas. | dinero_entrega |
| `PERIODO_INVALIDO` | El periodo va como AAAA-MM. | asistente |
| `PERMISO_PROTEGIDO` | Ese permiso no se le quita al superadministrador: nadie podría volver a aprobar la configuración. | soporte_control |
| `PERSONA_NO_ENCONTRADA` | No encontramos a esa persona del equipo. | soporte_control |
| `PESTANA_INVALIDA` | Elige una pestaña de la lista. | social_mensajes, soporte_control |
| `PILOTO_NO_CONFIGURADO` | Todavía no podemos enviar códigos. Inténtalo más tarde. | acceso |
| `PLAZO_APELACION_VENCIDO` | El plazo para apelar ({plazo} días) ya pasó. | social_mensajes |
| `PLAZO_VENCIDO` | El plazo para reclamar venció el {comun.fecha_txt(entrega.plazo_reclamo.date())}.  | dinero_entrega |
| `POLIZA_SIN_DATOS` | Para cotizar la póliza, completa el valor del premio (paso 1) y la fecha del sorteo (paso 3). | rifas |
| `PORTADA_INVALIDA` | Elige un cuadro del video. | social_contenido |
| `PRECIO_INVALIDO` | El precio debe ser mayor que $ 0. | rifas |
| `PREGUNTAS_CERRADAS` | Las preguntas se cerraron con las ventas. | social_contenido |
| `PREGUNTA_NO_DISPONIBLE` | Esta pregunta ya tiene respuesta del rifador o está oculta. | social_contenido |
| `PREGUNTA_NO_ENCONTRADA` | No encontramos esa pregunta. | social_contenido |
| `PREGUNTA_OCULTA` | Esta pregunta está oculta: no se puede responder. | social_contenido |
| `PREMIO_NO_ENCONTRADO` | No encontramos ese premio entre tus boletos. | dinero_entrega |
| `PROPOSITO_INVALIDO` | Dinos para qué es el archivo: elige un propósito de la lista. | archivos |
| `PROPUESTA_INVALIDA` | Te falta{'n' if len(errores) > 1 else ''} {len(errores)} dato{'s' if len(errores) > 1 else ''} para  | dinero_entrega |
| `PROVEEDOR_IDENTIDAD_NO_CONFIGURADO` | La verificación de identidad todavía no está disponible. Falta contratar el proveedor de identidad. | dinero_entrega, rifadores |
| `PRUEBA_INVALIDA` | Puntos desconocidos: {', '.join(sorted(desconocidos))}. | transparencia |
| `RANGO_DEMASIADO_GRANDE` | Pide como máximo {_miles(MAX_RANGO)} números por consulta. | boletos |
| `RANGO_INCOMPLETO` | Indica desde y hasta para bajar de nivel. | boletos |
| `RANGO_INVALIDO` | La fecha «Hasta» no puede ser anterior a «Desde». | soporte_control |
| `RANGO_MUY_LARGO` | El rango supera {meses} meses. Elige un rango más corto. | soporte_control |
| `REGLAS_NO_CUMPLIDAS` | No puedes aprobar: {n} {_plural(n, 'regla no se cumple', 'reglas no se cumplen')}.  | rifas |
| `REGLA_40_INCUMPLIDA` |  | rifas |
| `REGLA_INVALIDA` | La regla pide más cifras de las que trae el resultado. | catalogo |
| `RELOJ_HACIA_ATRAS` | El reloj de ensayo solo se adelanta (o vuelve a cero). | catalogo |
| `REPORTE_INVALIDO` | Elige un reporte de la lista. | soporte_control |
| `REPORTE_NO_ENCONTRADO` | No encontramos ese reporte. | social_mensajes |
| `REPORTE_PROPIO` | No puedes reportar algo tuyo. | social_mensajes |
| `REPORTE_RESUELTO` | Este reporte ya se resolvió. | social_mensajes |
| `REPORTE_YA_ENVIADO` | El reporte previo ya está en el operador. | sorteos |
| `REPROGRAMACION_ABIERTA` | Ya enviaste la solicitud de reprogramación. | transparencia |
| `REPROGRAMACION_NO_ENCONTRADA` | No hay una reprogramación registrada con ese número. | transparencia |
| `RESERVA_NO_ACTIVA` | Esta reserva ya no está activa. | boletos |
| `RESERVA_NO_ENCONTRADA` | No encontramos esa reserva. | boletos |
| `RESERVA_VENCIDA` | Tu reserva venció. Vuelve a elegir tus números. | boletos |
| `RESPONSABLE_SIN_PERMISO` | Esa persona no puede resolver casos: elige a alguien con ese permiso. | soporte_control |
| `RESPUESTA_NO_ENCONTRADA` | No encontramos esa respuesta. | asistente |
| `RESULTADOS_NO_COINCIDEN` | Las dos fuentes no coinciden. Nadie puede confirmar hasta que coincidan: pide una nueva captura. | sorteos |
| `RESULTADO_ANTES_DEL_SORTEO` | Todavía no hay resultado: la {_nombre_loteria(db, sorteo.loteria_codigo)} juega el  | sorteos |
| `RESULTADO_INVALIDO` | El número del premio mayor tiene 4 cifras. | catalogo, soporte_control |
| `REVISION_NO_SUPERADA` | La revisión previa tiene puntos en falla: el sorteo no se puede armar. | transparencia |
| `REVISION_REQUERIDA` | Marca la casilla «Revisé el desglose y la cuenta de destino.» | dinero_entrega |
| `RIFADOR_NO_COMPRA` | Escribe como comprador, no desde la cuenta del rifador. | asistente, boletos |
| `RIFADOR_NO_INICIA` | Solo puedes escribirle a quien compró en tus rifas. Si te escribe, le puedes responder. | social_mensajes |
| `RIFADOR_YA_REGISTRADO` | Ya tienes una cuenta de rifador. Sigue desde Inicio. | rifadores |
| `RIFA_DE_OTRO` | Esa rifa no es de la persona con la que quieres hablar. | social_mensajes |
| `RIFA_INCOMPLETA` |  | rifas |
| `RIFA_LIQUIDADA` | Esta rifa ya tiene liquidación: su resultado no se corrige desde Sorteos. | sorteos |
| `RIFA_NO_DESCARTABLE` | Tu rifa está «{visible}» y ya no se puede descartar. Solo se descartan los borradores. | rifas |
| `RIFA_NO_EDITABLE` | Tu rifa está «{visible}» y ya no se puede editar. | rifas |
| `RIFA_NO_ENCONTRADA` | No encontramos esa rifa. | boletos, dinero_entrega, rifas, social_contenido, social_mensajes, soporte_control, sorteos, transparencia |
| `RIFA_NO_EN_VENTA` | Las respuestas automáticas funcionan con rifas en venta. | asistente, boletos, social_contenido, sorteos |
| `RIFA_NO_RADICADA` | Solo se registra la respuesta de una rifa radicada. | rifas |
| `RIFA_NO_RECHAZADA` | Solo se reabre una rifa rechazada. | rifas |
| `RIFA_NO_SORTEADA` | Solo se liquida una rifa sorteada: primero confirma el resultado con un ganador. | sorteos |
| `RIFA_REQUERIDA` | Elige la rifa de la ficha. | soporte_control, transparencia |
| `RIFA_SIN_NO_VENDIDO` | La rifa no está esperando decisión por un número ganador no vendido. | dinero_entrega |
| `RIFA_SIN_TAMANO` | La rifa no tiene cantidad de boletos. | transparencia |
| `ROL_INVALIDO` | El rol puede ser «administrador» o «miembro». | social_mensajes |
| `SANCION_INVALIDA` | Elige advertencia, suspensión o expulsión. | social_mensajes |
| `SANCION_NO_APELABLE` | Esta sanción ya no está vigente: no hace falta apelarla. | social_mensajes |
| `SANCION_NO_ENCONTRADA` | No encontramos esa sanción. | social_mensajes |
| `SANCION_NO_PENDIENTE` | Esa sanción no es una expulsión por aprobar. | social_mensajes |
| `SANCION_NO_VIGENTE` | Solo se pide levantar una expulsión vigente. | social_mensajes |
| `SANCION_PROPIA` | No puedes sancionarte a ti mismo. | social_mensajes |
| `SENAL_CAIDA` | Esa señal está caída: no se puede pasar a ella. | transparencia |
| `SENAL_INVALIDA` | Señal «principal» o «alterna»; estado «caida» u «ok». | transparencia |
| `SENAL_YA_ACTIVA` | Esa señal ya está al aire. | transparencia |
| `SEPARACION_DE_FUNCIONES` | Tú rechazaste esta rifa: la revisión reabierta la decide otra persona del equipo. | aprobaciones, rifas, social_mensajes, sorteos |
| `SESION_REEMPLAZADA` | Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí. | acceso |
| `SIN_APROBACION_PENDIENTE` | Esta sanción no espera una segunda aprobación. | social_mensajes |
| `SIN_CAMBIOS` | El valor nuevo es igual al vigente. | aprobaciones, sorteos |
| `SIN_CONVERSACION` | Este reporte no es sobre una conversación. | social_mensajes |
| `SIN_CORTE` | Todavía no hay corte de la pasarela. Léelo primero. | dinero_entrega |
| `SIN_CUENTA_BANCARIA` | Aún no registras tu cuenta bancaria. | rifadores |
| `SIN_CUPO_MES` |  | rifas |
| `SIN_DESTINATARIOS` | No hay a quién devolverle dinero. | dinero_entrega |
| `SIN_DESTINO_SEGUNDO_FACTOR` | Tu cuenta no tiene correo ni celular para el código. Pídele a quien administra el equipo que lo agregue. | acceso |
| `SIN_NUMEROS` | Elige al menos un número. | boletos |
| `SIN_PERFIL_RIFADOR` | Crea tu cuenta de rifador para seguir. | rifadores, rifas |
| `SIN_PERMISO` | Esta sección es de las apps de compradores y rifadores. | acceso, soporte_control |
| `SIN_PROPUESTA` | No hay una propuesta del rifador por aceptar. | dinero_entrega |
| `SIN_REENVIOS` | Ya se usó el reenvío permitido de esta solicitud. | transparencia |
| `SIN_REPORTADO` | Este reporte no tiene a quién sancionar. Descártalo o pásalo a Reclamos y fraude. | social_mensajes |
| `SIN_REPORTE_PREVIO` | Esta rifa todavía no tiene reporte previo: primero cierra las ventas. | sorteos |
| `SIN_REPROGRAMACION` | Este sorteo no necesita reprogramación. | transparencia |
| `SIN_TEMAS` | Elige al menos un tema o apaga las respuestas automáticas. | asistente |
| `SIN_TRAMITE_PENDIENTE` | Esta rifa no tiene un trámite radicado esperando respuesta. | rifas |
| `SOLO_ENSAYO` | Esto solo existe en ensayo. | transparencia |
| `SOLO_EN_ENSAYO` | El reloj solo se puede adelantar en local o ensayo. | catalogo, pagos |
| `SOLO_LECTURA` |  | acceso |
| `SOLO_QUIEN_PIDIO` | Solo quien hizo el pedido lo puede retirar. | aprobaciones |
| `SOLO_RESPONDIDAS` | Solo se reportan respuestas que el asistente envió. | asistente |
| `SOLO_RESPUESTAS` | Solo se reportan respuestas del asistente. | asistente |
| `SOLO_RIFADORES` | El asistente del rifador es para cuentas de rifador. | asistente, soporte_control |
| `SOLO_SIMULADO` | El sellador real no se puede hacer fallar. | transparencia |
| `SORTEO_CAMBIO_ENTRE_TANTO` | El resultado cambió después de este pedido. Rechaza el pedido y haz uno nuevo. | sorteos |
| `SORTEO_CONFIRMADO` | Este resultado ya está confirmado. Corregirlo pide doble aprobación y motivo. | sorteos |
| `SORTEO_EN_CURSO` | No se termina la transmisión mientras se espera el número. | transparencia |
| `SORTEO_GNA_NO_ENCONTRADO` | Esta rifa no tiene sorteo con número aleatorio. | transparencia |
| `SORTEO_NO_CONFIRMADO` | Solo se corrige un resultado confirmado. Si las fuentes no coinciden, pide una nueva captura. | sorteos |
| `SORTEO_NO_ENCONTRADO` | No encontramos ese sorteo. | sorteos |
| `SORTEO_NO_PROGRAMADO` | Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas. | sorteos, transparencia |
| `SORTEO_NO_PUBLICO` | Esta rifa todavía no tiene sorteo público. | transparencia |
| `SORTEO_SIN_PERSONA_1` | Primero otra persona debe revisar y armar el sorteo. | transparencia |
| `SORTEO_YA_SOLICITADO` | Este sorteo ya pidió su número. | transparencia |
| `TAMANO_INEXISTENTE` | No existe ese tamaño de rifa. | soporte_control |
| `TAMANO_NO_PERMITIDO` | Las rifas pueden tener {opciones} boletos. | catalogo |
| `TEMA_DESCONOCIDO` | Elige temas de la lista. | asistente |
| `TERRITORIO_INVALIDO` | Elige el alcance: nacional o departamental. | social_contenido |
| `TEXTO_MUY_LARGO` | El texto no puede pasar de {maximo} caracteres. | soporte_control |
| `TIPO_INVALIDO` | Ese tipo de devolución no se pide a mano. | dinero_entrega, soporte_control |
| `TIPO_NO_PERMITIDO` | Este archivo no es {lista}. Sube un archivo {lista}. | archivos |
| `TIPO_NO_REPORTABLE` | Eso no se puede reportar desde aquí. | social_mensajes |
| `TIPO_RECLAMO_REQUERIDO` | Elige el tipo de reclamo. | soporte_control |
| `TIPO_RESPUESTA_INVALIDO` | Elige la respuesta: autorizada, con observaciones o negada. | rifas |
| `TIPO_SORTEO_DEL_NUCLEO` | El tipo de sorteo ya lo guarda la rifa. | transparencia |
| `TIPO_SORTEO_INVALIDO` | El tipo de sorteo es «loteria» o «gna». | transparencia |
| `TIPO_SORTEO_NO_EDITABLE` | No puedes cambiar cómo se elige al ganador después de que la autoridad apruebe la rifa. | transparencia |
| `TITULAR_NO_COINCIDE` | {titulo} {cuerpo} | rifadores |
| `TITULO_MUY_LARGO` | El título puede tener hasta 80 caracteres. | social_mensajes |
| `TOKEN_RESERVA_REQUERIDO` | Falta el código de la reserva (cabecera X-Token-Reserva). | boletos |
| `TOPE_DIARIO_CORREOS` | Hoy ya no podemos enviar más códigos. Inténtalo mañana o escríbenos. | piloto |
| `TRANSFERENCIA_NO_ENCONTRADA` | No encontramos esa transferencia. | dinero_entrega |
| `TRANSICION_NO_PERMITIDA` | No se puede pasar … de «…» a «…». | core |
| `TRANSMISION_NO_ENCONTRADA` | Este sorteo no tiene transmisión. | transparencia |
| `TRANSMISION_NO_EN_VIVO` | La transmisión no está al aire. | transparencia |
| `TRANSMISION_YA_EMPEZO` | La prueba se hace antes de salir al aire. | transparencia |
| `UBICACION_REQUERIDA` | Para comprar necesitamos tu ubicación. Activa el permiso de ubicación e inténtalo de nuevo. | jugadores |
| `UN_SOLO_MOTIVO` | Para rechazar elige un solo motivo de la lista. | rifas |
| `USUARIO_NO_ENCONTRADO` | No encontramos ese usuario. | asistente, social_mensajes, soporte_control |
| `VALOR_ASEGURADO_INVALIDO` | El valor asegurado debe ser mayor que $ 0. | rifas |
| `VALOR_INVALIDO` |  | aprobaciones |
| `VALOR_PREMIO_INVALIDO` | El valor del premio debe ser mayor que $ 0. | rifas |
| `VALOR_REQUERIDO` | Escribe el valor nuevo del parámetro. | aprobaciones |
| `VENTAS_ABIERTAS` | Se concilia una rifa con las ventas cerradas. | dinero_entrega |
| `VENTAS_CERRADAS` | Las ventas de esta rifa cerraron el {_fecha_hora(rifa.cierre_ventas_en)}. | boletos |
| `VERIFICACION_EN_REVISION` | Ya estamos revisando tu identidad. Te avisamos apenas tengamos respuesta. | rifadores |
| `VERIFICACION_INCOMPLETA` | Faltan: {', '.join(faltan)}. | dinero_entrega, rifadores |
| `VERIFICACION_NO_DISPONIBLE` | Tu identidad ya está en revisión o verificada. No hace falta enviarla de nuevo. | dinero_entrega |
| `VERIFICACION_NO_ENCONTRADA` | No encontramos esa verificación. | rifadores |
| `VERIFICACION_NO_PENDIENTE` | La verificación de este ganador no está en revisión manual. | dinero_entrega |
| `VERIFICACION_SIN_NUEVO_INTENTO` | No puedes enviar otra verificación con estos datos. Si crees que es un error, escríbenos. | rifadores |
| `VERIFICACION_YA_APROBADA` | Tu identidad ya está verificada. No tienes que repetirla. | rifadores |
| `VERSION_DESACTUALIZADA` | El texto de la autorización cambió. Vuelve a leerlo y acéptalo para seguir. | piloto |
| `VIDEO_CORTO` | El video dura {_mmss(d)}. El mínimo es {_mmss(minimo)}. | social_contenido |
| `VIDEO_EN_REVISION_POR_OTRA_PERSONA` | {_nombre_panel(db.get(Usuario, video.responsable_id))} está revisando este video. Puedes verlo, pero no  | social_contenido |
| `VIDEO_HORIZONTAL` | Este video es horizontal. Clover solo publica videos verticales (9:16). | social_contenido |
| `VIDEO_INVALIDO` | No podemos leer este archivo. Usa un video MP4 o MOV. | social_contenido |
| `VIDEO_LARGO` | El video dura {_mmss(d)}. El máximo es {_mmss(maximo)}. | social_contenido |
| `VIDEO_NO_DISPONIBLE` | El servicio de video todavía no está conectado. | social_contenido |
| `VIDEO_NO_ENCONTRADO` | No encontramos ese video. | social_contenido |
| `VIDEO_NO_RETIRABLE` | Este video ya no se puede retirar. | social_contenido |
| `VIDEO_YA_DECIDIDO` | Este video ya se decidió. | social_contenido |
| `VIDEO_YA_ENVIADO` | Ya enviaste este archivo. Sube otro o revisa Mis videos. | social_contenido |
| `VIN_INVALIDO` | El número de chasis tiene 17 caracteres. Llevas {len(vin)}. | rifas |
| `YA_APELASTE` | Ya apelaste esta sanción. Solo se puede apelar una vez. | social_mensajes |
| `YA_CONFIRMADO` | Ya confirmaste que recibiste el premio. | dinero_entrega |
| `YA_EN_RECLAMOS` | Este reporte ya se pasó a Reclamos y fraude. | social_mensajes |
| `YA_NO_ERES_MIEMBRO` | Ya no eres parte de este grupo. | social_mensajes |
| `YA_RESUELTO` | Esta rifa ya tiene una decisión. | dinero_entrega |
