/**
 * GENERADO, no editar. Sale de `../../docs/api/openapi.json` y `../../docs/api/ESTADO.md` con
 * `npm run contrato` (herramientas/generar-contrato.mjs). Para cambiarlo, regenera el contrato del backend.
 *
 * Clover API 0.1.0 · OpenAPI 3.1.0
 * 292 esquemas · 290 operaciones (290 «listo») · 0 rutas pendientes
 */

// ---- Esquemas (components.schemas) ----

export interface AccionPanelSalida {
  codigo: string;
  estado: string;
  mensaje: string;
  radicado?: string | null;
  numero_autorizacion?: string | null;
  /** Monto marcado por devolver, si hubo. */
  devolucion?: number | null;
  /** Códigos de motivo de la decisión. */
  motivo_codigos?: string[] | null;
}

export interface AccionSalida {
  accion: string;
  titulo: string;
  objeto_tipo: string;
  permiso_pedir: string;
  permiso_aprobar: string;
  lista_motivos: string;
  lista_rechazo: string | null;
}

export interface AccionTramiteSalida {
  codigo: string;
  estado: string;
  mensaje: string;
  radicado?: string | null;
  numero_autorizacion?: string | null;
  /** Monto marcado por devolver, si hubo. */
  devolucion?: number | null;
  /** Códigos de motivo de la decisión. */
  motivo_codigos?: string[] | null;
  tramite?: FilaTramite | null;
}

export interface AccionesSalida {
  puede_editar: boolean;
  puede_pagar: boolean;
  puede_reenviar: boolean;
  puede_publicar: boolean;
}

export interface Aceptacion {
  /** Solo la ve el rifador, para esta entrega. */
  direccion?: string | null;
}

export interface AceptarConsentimiento {
  correo: string;
  version: string;
  canal: 'web_compradores' | 'web_rifadores' | 'movil_compradores' | 'movil_rifadores' | 'panel';
}

export interface ActaEntrada {
  /** Código único que el ganador le da al rifador al recibir el premio (A-18) */
  codigo_verificacion?: string | null;
  /** ISO con zona; por omisión, ahora. */
  entregado_en?: string | null;
  lugar?: string | null;
  serial?: string | null;
  foto_premio_ref?: string | null;
  foto_con_ganador_ref?: string | null;
  tarjeta_propiedad_ref?: string | null;
  autoriza_fotos?: boolean;
  autoriza_publicar?: boolean;
  firma_entrega_ref?: string | null;
  firma_entrega_en?: string | null;
  firma_recibe_ref?: string | null;
  firma_recibe_en?: string | null;
  declaracion_rifador_aceptada?: boolean;
  cedula_vista_en_persona?: boolean;
}

export interface ActorEvento {
  id: string;
  codigo: string | null;
  nombre: string;
  clave: string | null;
  roles: string[];
}

export interface AjusteReloj {
  /** Instante al que se lleva el reloj. Fecha y hora ISO 8601. */
  adelantar_hasta?: string | null;
  /** true: vuelve a la hora real. */
  reiniciar?: boolean;
}

export interface AprobacionCorreccion {
  nota?: string | null;
  /** Si llega en false, no se aprueba. */
  reviso_evidencias?: boolean | null;
}

export interface AprobacionDinero {
  /** «Revisé el desglose y la cuenta de destino.» (desembolsos) */
  revisado?: boolean;
  /** Obligatorio sobre el umbral (lista aprobar_desembolso) */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  nota?: string | null;
}

/** Doble aprobación (`DobleAprobacion` del panel). `puedes_*` y `razon` son para quien consulta. */
export interface AprobacionSalida {
  id: string;
  codigo: string;
  accion: string;
  titulo: string;
  objeto_tipo: string;
  objeto_id: string;
  rifa_codigo: string | null;
  estado: string;
  motivo: MotivoAprobacion;
  datos: Record<string, unknown>;
  primera: Paso;
  segunda: PasoSegunda | null;
  rechazo: RechazoSalida | null;
  /** Fecha y hora ISO 8601. */
  cancelada_en: string | null;
  resultado: Record<string, unknown> | null;
  puedes_aprobar: boolean;
  puedes_rechazar: boolean;
  puedes_cancelar: boolean;
  razon: string | null;
}

/** Metadatos de un archivo. La ruta interna del almacén nunca sale por la API. */
export interface ArchivoSalida {
  referencia: string;
  proposito: string;
  /** Nombre que traía el archivo (solo para mostrar). */
  nombre: string;
  /** Tipo real, reconocido por el contenido. */
  tipo_contenido: string;
  /** Bytes. */
  tamano: number;
  sha256: string;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
  url_contenido: string;
}

export interface Asignacion {
  /** Código US-… o usuario del panel; vacío = tomarlo tú. */
  responsable?: string | null;
}

export interface AvisoInicio {
  codigo: string;
  texto: string;
  enlace: string;
  pantalla: string;
}

export interface Banda {
  visible: boolean;
  texto: string | null;
}

export interface Bloque {
  desde: number;
  hasta: number;
  rango: string;
  disponibles: number;
  reservados: number;
  vendidos: number;
  texto: string;
}

export interface BloqueoCuenta {
  /** Lista «bloquear_cuenta» (o «levantar_bloqueo_cuenta» al levantar) */
  motivo_codigo: string;
  motivo_detalle?: string;
  /** Código CS-… de la alerta que origina el bloqueo. */
  alerta?: string | null;
  /** Código CS-… del caso que origina el bloqueo. */
  caso?: string | null;
}

export interface BoletoCompacto {
  id: string;
  numero: number;
  numero_texto: string;
  ganador: boolean;
  codigo_verificacion?: string | null;
  codigo_corto?: string | null;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  precio_pagado?: number | null;
  titular?: string | null;
  estado?: string | null;
}

export interface BoletoGanadorPanel {
  numero: string;
  titular_nombre: string;
  titular_nombre_publico: string;
  estado: string;
  comprador?: CompradorPanel | null;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  valor?: number | null;
}

/** C4 · buscador: «0427 · Disponible» o «0427 ya se vendió. Cercanos disponibles:». */
export interface BusquedaNumero {
  numero: number;
  texto: string;
  estado: string;
  estado_texto: string;
  tuyo: boolean;
  mensaje: string;
  cercanos_disponibles: number[];
  cercanos_texto: string[];
  bloque_desde: number;
}

export interface CambioConfiguracion {
  /** parametro | loteria | tamano | categoria | permiso | rol_persona. */
  seccion: string;
  /** Clave del parámetro, código de lotería o categoría, cantidad, rol o código US-…. */
  objeto: string;
  /** parametro {valor} · loteria {habilitada?, dia_semana?, hora_sorteo?, nombre?} · tamano {estado} · categoria {estado?, nombre?, grupo?, grupo_nombre?} · permiso {permiso, dar} · rol_persona {rol}. */
  cambio: Record<string, unknown>;
  /** Si es futura, el cambio rige desde ese día. Fecha ISO (AAAA-MM-DD). */
  vigente_desde?: string | null;
  /** Lista «configuracion»; parámetros de ley: «norma_autoridad» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

/** PATCH: solo cambia lo que llega. `alias` o `ciudad` en null los borran. */
export interface CambiosCuenta {
  alias?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  ciudad?: string | null;
  intereses?: string[] | null;
}

export interface CampoLeidoSalida {
  campo: string;
  valor: string | null;
  confianza: number;
  fuente: 'codigo_barras' | 'zona_lectura_mecanica' | 'texto_impreso' | 'no_leido';
}

/** Captura reemplazada (por una nueva captura o por una corrección), tomada de la bitácora. */
export interface CapturaAnterior {
  fuente: number;
  nombre_fuente: string | null;
  numero_premio_mayor: string | null;
  serie: string | null;
  evidencia_ref: string | null;
  numero_sorteo_loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo_loteria?: string | null;
  capturado_por: PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  capturado_en: string | null;
  /** Fecha y hora ISO 8601. */
  reemplazada_en: string;
  reemplazada_por: PersonaPanel | null;
  motivo: 'nueva_captura' | 'correccion';
}

export interface CapturaSalida {
  fuente: number;
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string | null;
  evidencia_ref: string;
  capturado_por: PersonaPanel;
  /** Fecha y hora ISO 8601. */
  capturado_en: string;
  numero_sorteo_loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo_loteria?: string | null;
  /** Si se pidió capturarla de nuevo: no cuenta para confirmar hasta reemplazarla. */
  nueva_captura?: NuevaCapturaPedida | null;
}

export interface CasoPanelNuevo {
  tipo?: string;
  asunto?: string | null;
  descripcion: string;
  usuario_codigo?: string | null;
  rifa_codigo?: string | null;
  referencia?: string | null;
  /** Lista «abrir_caso» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

export interface CatalogoCategorias {
  categorias: CategoriaSalida[];
  grupos: GrupoSalida[];
}

/** Página uniforme de tarjetas, más el texto de la fila de resultados. */
export interface CatalogoSalida {
  items: TarjetaRifa[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
  /** «3 rifas en venta» */
  texto: string;
}

export interface CategoriaSalida {
  /** Código estable («computadores-y-tecnologia») */
  codigo: string;
  /** Nombre que elige el rifador en R7. */
  nombre: string;
  /** Código del grupo para los chips de C1 («tecnologia») */
  grupo: string;
  /** Nombre del grupo («Tecnología») */
  grupo_nombre: string;
  orden: number;
  /** «habilitada» o «por_validar» */
  estado: string;
  disponible_para_crear: boolean;
  fuente: string;
  referencia: string;
}

export interface Cierre {
  /** «Revisé el acta, la declaración juramentada y la foto.» */
  revisado: boolean;
  /** Casillas de la lista de revisión. */
  revision?: Record<string, boolean>;
}

export interface CierreRifador {
  /** Fecha y hora ISO 8601. */
  ventas_cerradas_en: string;
  emitidos: number;
  vendidos: number;
  no_vendidos: number;
  recaudo: number;
  porcentaje_vendido: number;
  ayuda: string;
}

export interface CierreSalida {
  rifa_codigo: string;
  estado: string;
  /** Fecha y hora ISO 8601. */
  ventas_cerradas_en: string;
  reservas_cerradas: number;
  reporte: ReporteSalida;
  sorteo_id: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string;
  cifras: number;
  mensaje: string;
}

export interface CodigoEnviado {
  canal: string;
  destino: string;
  /** Fecha y hora ISO 8601. */
  expira_en: string;
  /** Fecha y hora ISO 8601. */
  reenviar_desde: string;
}

export interface CompradorPanel {
  codigo: string;
  alias: string | null;
}

export interface ConceptoSimulacion {
  concepto: string;
  titulo: string;
  porcentaje_pb: number | null;
  porcentaje_texto: string;
  monto: number | null;
  fuente: string;
  chip: string;
}

export interface ConfirmacionCompra {
  titulo: string;
  texto: string;
  pie: string;
}

export interface ConfirmacionContacto {
  canal: 'correo' | 'celular';
  destino: string;
  codigo: string;
}

export interface Consentimiento {
  version: string;
  titulo: string;
  texto: string;
  /** true mientras el texto sea el borrador provisional. */
  pendiente_de_abogado: boolean;
}

export interface ConsentimientoDeCuenta {
  version: string;
  canal: string;
  /** Fecha y hora ISO 8601. */
  aceptado_en: string;
  /** Fecha y hora ISO 8601. */
  retirado_en: string | null;
  vigente: boolean;
}

export interface ConsentimientoRegistrado {
  registrado: boolean;
  version: string;
}

export interface Conteos {
  emitidos: number;
  disponibles: number;
  reservados: number;
  vendidos: number;
  porcentaje_vendido: number;
}

/** C2 y C4 · disponibilidad en vivo (liviana). `version` cambia cuando cambia algo de los números. */
export interface ConteosEnVivo {
  rifa_codigo: string;
  estado: string;
  ventas_abiertas: boolean;
  emitidos: number;
  disponibles: number;
  reservados: number;
  vendidos: number;
  porcentaje_vendido: number;
  /** «En vivo · 12 en reserva ahora» */
  en_vivo: string | null;
  disponibles_texto: string;
  /** Cambia cuando cambia algo (se compara por igualdad; es el ETag) */
  version: number;
  /** Fecha y hora ISO 8601. */
  actualizado_en: string;
}

export interface ConteosSalida {
  emitidos: number;
  vendidos: number;
  disponibles: number;
  reservados: number;
  porcentaje_vendido: number;
}

export interface ContracargoSimulado {
  pago_referencia: string;
  monto?: number | null;
  numero?: number | null;
  motivo?: string;
  referencia_contracargo?: string | null;
}

export interface Contrapropuesta {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  franja: string;
  comentario?: string | null;
}

/** Último pedido de corrección del sorteo (doble aprobación «sorteo.corregir»). */
export interface CorreccionResumen {
  id: string;
  codigo: string;
  estado: string;
  pedida_por: PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  motivo_codigo: string;
  motivo_detalle: string;
}

export interface CorreoPedido {
  correo: string;
}

export interface CorteSimulado {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha?: string | null;
  /** Referencias de pago que la pasarela cobró dos veces. */
  duplicados?: string[];
}

export interface CuentaBancariaRespuesta {
  /** UUID. */
  id: string;
  banco: string;
  tipo: string;
  tipo_visible: string;
  numero: string;
  ultimos4: string;
  titular: string;
  nit_visible: string | null;
  certificacion_ref: string;
  confirmada: boolean;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  mensaje?: string | null;
}

/** Cuenta del desembolso, enmascarada: solo los últimos 4 dígitos. */
export interface CuentaDestino {
  banco: string;
  tipo: string;
  tipo_visible: string;
  ultimos4: string;
  /** «terminada en 4321» */
  numero: string;
  titular: string;
}

export interface CuentaEliminada {
  eliminada: boolean;
  /** Fecha y hora ISO 8601. */
  eliminado_en: string;
  texto: string;
  /** Los boletos emitidos conservan la copia nominativa. */
  boletos_conservan_titular: boolean;
}

/** Lo que el comprador ve de su cuenta en C16. El documento sale enmascarado, nunca completo. */
export interface CuentaSalida {
  id: string;
  codigo: string;
  correo: string | null;
  celular: string | null;
  alias: string | null;
  nombres: string | null;
  apellidos: string | null;
  nombre_publico: string;
  tipo_documento: string | null;
  /** «terminada en 4821» */
  documento: string | null;
  roles: string[];
  datos_completos: boolean;
  ciudad: string | null;
  /** Códigos de categoría o de grupo de /categorias/catalogo. */
  intereses: string[];
  preferencias: Preferencias;
  /** Fecha y hora ISO 8601. */
  mayor_de_edad_declarado_en: string | null;
  mayor_de_edad: boolean;
  /** false si ya tiene boletos emitidos (el boleto es nominativo) */
  puede_cambiar_nombre: boolean;
  documento_texto: string | null;
  /** Fecha y hora ISO 8601. */
  creado_en: string | null;
}

export interface CuerpoAprobar {
  /** Lista aprobar_con_falla (si un chequeo no cumple) */
  motivo_codigo?: string | null;
  /** «Explica por qué» */
  motivo_detalle?: string | null;
}

export interface CuerpoMedidas {
  /** Rifa propia en venta (RF-…) */
  rifa_codigo: string;
  /** 1 a 150 caracteres, sin teléfonos ni enlaces. */
  texto: string;
  /** 15 a 60 segundos. */
  duracion_segundos: number;
  /** Ancho en píxeles (vertical 9:16) */
  ancho: number;
  /** Alto en píxeles. */
  alto: number;
}

export interface CuerpoMotivo {
  motivo_codigo: string;
  motivo_detalle?: string | null;
}

export interface CuerpoOcultar {
  /** Por qué la ocultas (queda registrado) */
  motivo?: string | null;
}

export interface CuerpoPerfil {
  /** 3 a 20 caracteres: letras, números, punto o guion bajo; único. */
  alias?: string | null;
  /** Referencia ARC-… de POST /archivos (propósito foto_perfil); vacío quita. */
  foto_ref?: string | null;
}

export interface CuerpoPregunta {
  /** 10 a 280 caracteres, sin teléfonos, correos ni enlaces. */
  texto: string;
}

export interface CuerpoPrivacidad {
  mostrar_foto?: boolean | null;
  mostrar_intereses?: boolean | null;
  mostrar_siguiendo?: boolean | null;
  mostrar_premios?: boolean | null;
  quien_escribe?: ('todos' | 'seguidos' | 'nadie') | null;
}

export interface CuerpoRechazo {
  /** Uno o más códigos de la lista rechazo_video. */
  motivos: string[];
  /** La ve el rifador tal cual (mínimo 20 caracteres) */
  nota_rifador: string;
  /** Solo el equipo. */
  nota_interna?: string | null;
}

export interface CuerpoRespuesta {
  /** 1 a 500 caracteres, sin teléfonos ni enlaces. */
  texto: string;
}

export interface CuerpoTerritorio {
  alcance: 'nacional' | 'departamental';
  /** Códigos DANE de 2 cifras. */
  departamentos?: string[];
  /** De dónde sale (resolución, operador…) */
  fuente?: string | null;
}

export interface CuerpoVideo {
  /** Rifa propia en venta (RF-…) */
  rifa_codigo: string;
  /** 1 a 150 caracteres, sin teléfonos ni enlaces. */
  texto: string;
  /** 15 a 60 segundos. */
  duracion_segundos: number;
  /** Ancho en píxeles (vertical 9:16) */
  ancho: number;
  /** Alto en píxeles. */
  alto: number;
  /** Referencia ARC-… de POST /archivos con propósito video_contenido. */
  archivo_ref: string;
  /** ARC-… con propósito portada_video (opcional) */
  portada_ref?: string | null;
  /** Segundo del video elegido como portada (opcional) */
  portada_segundo?: number | null;
}

export interface CuerpoVista {
  /** Segundos vistos (se guarda el mayor) */
  segundos?: number;
}

export interface CupoInicio {
  mes: string;
  usadas: number;
  maximo: number;
  restantes: number;
  indicador: string;
  texto: string;
  pie: string;
  accion: string;
  puede_enviar: boolean;
  proximo_mes_desde: string;
}

export interface CupoSalida {
  mes: string;
  nombre_mes: string;
  usadas: number;
  maximo: number;
  restantes: number;
  /** Fecha ISO (AAAA-MM-DD). */
  proximo_mes_desde: string;
  texto: string;
}

export interface DatoComprobante {
  etiqueta: string;
  valor: string;
}

/** C5 paso 3 · Tus datos. */
export interface DatosComprador {
  nombres: string;
  apellidos: string;
  tipo_documento: 'cc' | 'ce' | 'ppt' | 'pasaporte';
  numero_documento: string;
  alias?: string | null;
  mayor_de_edad: boolean;
  acepta_terminos: boolean;
  autoriza_datos: boolean;
}

/** Lo que la persona confirma. Todo lo que no venga se conserva como estaba. */
export interface DatosJugadorEntrada {
  tipo_documento?: ('cc' | 'ce' | 'ppt' | 'pasaporte') | null;
  numero_documento?: string | null;
  primer_nombre?: string | null;
  segundo_nombre?: string | null;
  primer_apellido?: string | null;
  segundo_apellido?: string | null;
  genero?: ('femenino' | 'masculino' | 'otro') | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_nacimiento?: string | null;
  /** Código DANE. */
  nacimiento_municipio?: string | null;
  /** Solo si nació fuera de Colombia. */
  nacimiento_pais?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  expedicion_fecha?: string | null;
  expedicion_municipio?: string | null;
  expedicion_pais?: string | null;
  /** Cédula de extranjería y PPT. Fecha ISO (AAAA-MM-DD). */
  vencimiento_documento?: string | null;
  /** Por omisión, el de la cuenta. */
  correo?: string | null;
  celular?: string | null;
  /** Donde vive (código DANE) */
  municipio?: string | null;
  /** La de POST /cuenta/jugador/lecturas, si escaneó. */
  lectura_id?: string | null;
  /** Campos que Clover propuso y la persona aceptó (p. ej. «municipio») */
  confirmados?: string[];
}

export interface DatosJugadorSalida {
  tipo_documento?: string | null;
  /** Solo los últimos 4 dígitos. */
  numero_documento?: string | null;
  primer_nombre?: string | null;
  segundo_nombre?: string | null;
  primer_apellido?: string | null;
  segundo_apellido?: string | null;
  genero?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_nacimiento?: string | null;
  nacimiento_municipio?: string | null;
  nacimiento_municipio_nombre?: string | null;
  nacimiento_pais?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  expedicion_fecha?: string | null;
  expedicion_municipio?: string | null;
  expedicion_municipio_nombre?: string | null;
  expedicion_pais?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  vencimiento_documento?: string | null;
  correo?: string | null;
  celular?: string | null;
  municipio?: string | null;
  municipio_nombre?: string | null;
}

export interface Decision {
  /** Fraude: descartar | bloquear | escalar. Chat: mantener_bloqueo | levantar_bloqueo | escalar. */
  decision: string;
  /** Cuentas a bloquear (códigos US-…); solo de la alerta. */
  usuarios?: string[];
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** Al escalar: cumplimiento | finanzas | operaciones. */
  area?: string | null;
  pausar_entrega_rifa?: string | null;
  mensaje_al_usuario?: string | null;
  /** Código US-… de quien recibe el mensaje. */
  mensaje_para?: string | null;
  proponer_advertencia?: boolean;
  nota?: string | null;
}

/**
 * A4 · Aprobar, devolver o rechazar. El motivo es obligatorio al devolver o rechazar.
 *
 * Motivo estructurado (segunda ronda): devolver con `motivos` (uno o más códigos de la lista `devolver_rifa`)
 * o `motivo_codigo`, y `motivo_detalle` (mensaje para el rifador, mínimo de la lista); rechazar con
 * `motivo_codigo` de `rechazo_rifa` y `motivo_detalle`. Solo `motivo` (texto libre) sigue valiendo como en
 * la primera ronda y queda con el código «otro».
 */
export interface DecisionEntrada {
  decision: 'aprobar' | 'devolver' | 'rechazar';
  motivo?: string | null;
  /** Lo que ve el rifador en R13 «Qué corregir» */
  observaciones?: string | null;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** Al devolver. */
  motivos?: string[] | null;
}

export interface DecisionRespuesta {
  mensaje: string;
  verificacion: VerificacionPanel;
}

export interface Declaracion {
  /** Referencia ARC-… de la declaración firmada (PDF, JPG o PNG) */
  archivo_ref: string;
}

export interface DepartamentoSalida {
  codigo: string;
  nombre: string;
  municipios: number;
}

/** A5 · Desistir del trámite (lista `desistir`): la rifa vuelve a «devuelta». */
export interface DesistimientoEntrada {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface DetalleBoleto {
  talon: Talon;
  estado: EstadoBoleto;
  tus_numeros: NumeroConEstado[];
  datos_compra: FilaDato[];
  titular_texto: string;
  como_se_elige: string[];
  cifras: number;
  linea_tiempo: PasoLineaTiempo[];
  datos_rifa: FilaDato[];
  rifador_verificado: boolean;
  sello: Record<string, unknown>;
  acciones: string[];
  ayuda_verificar: string;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  valor?: number | null;
  rifador_id?: string | null;
}

export interface DetalleError {
  codigo: string;
  mensaje: string;
  detalles?: Record<string, unknown>;
}

export interface DetalleReserva {
  id: string;
  estado: string;
  vigente: boolean;
  rifa: ResumenRifa;
  numeros: NumeroConEstado[];
  precio_unitario: number;
  cantidad: number;
  total: number;
  total_texto: string;
  /** Fecha y hora ISO 8601. */
  expira_en: string;
  segundos_restantes: number;
  temporizador_texto: string;
  con_dueno: boolean;
  compra: ResumenCompra;
  medios_pago: MedioPago[];
  pago: PagoResumido | null;
  /** Fecha y hora ISO 8601. */
  creada_en?: string | null;
}

/** A6 · Un día del calendario con sorteos (incluye rifas en venta cuyo sorteo cae ese día). */
export interface DiaCalendario {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  sorteos: number;
  /** Programados con las dos fuentes capturadas. */
  por_confirmar: number;
  /** Ya jugados y con alguna fuente sin capturar (o con nueva captura pedida) */
  por_capturar: number;
  /** Rifas en venta, todavía sin sorteo creado. */
  rifas_en_venta: number;
}

export interface DiasHabiles {
  transcurridos: number;
  total: number;
}

export interface Diferencia {
  campo: string;
  fuente_1: string | null;
  fuente_2: string | null;
}

export interface DispositivoEntrada {
  token: string;
  plataforma: 'ios' | 'android' | 'web';
}

export interface DispositivoSalida {
  token: string;
  plataforma: string;
  /** Fecha y hora ISO 8601. */
  registrado_en: string | null;
  /** Fecha y hora ISO 8601. */
  ultimo_uso: string | null;
}

export interface DobleAprobacion {
  requerida: boolean;
  /** Parámetro umbral_doble_aprobacion, en pesos. */
  umbral: number;
  texto: string;
}

export interface DocumentoRifador {
  tipo: 'certificado_camara' | 'verificacion_identidad' | 'certificacion_bancaria' | 'poliza';
  nombre: string;
  grupo: 'empresa' | 'rifas';
  estado: 'verificado' | 'en_revision' | 'rechazado' | 'pendiente' | 'vigente' | 'vencida';
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  fecha: string | null;
  /** null si no se conoce el vencimiento. Fecha ISO (AAAA-MM-DD). */
  vence: string | null;
  detalle: string | null;
  rifa_codigo: string | null;
  rifa_nombre: string | null;
}

export interface DocumentosRespuesta {
  items: DocumentoRifador[];
  total: number;
}

export interface EnvioVerificacion {
  /** Referencia ARC-… (propósito «identidad») */
  cedula_frente_ref?: string | null;
  cedula_reverso_ref?: string | null;
  selfie_ref?: string | null;
  /** Sin autorización: verificación en persona el día de la entrega. */
  biometria_autorizada: boolean;
  /** Solo ensayo: respuesta del proveedor simulado. */
  escenario?: ('aprobada' | 'en_revision' | 'rechazada' | 'no_coincide') | null;
  /** Solo ensayo: motivo del rechazo simulado. */
  motivo_codigo?: string | null;
}

/** Formato único de error. `codigo` es estable; ver docs/api/ERRORES.md. */
export interface ErrorRespuesta {
  error: DetalleError;
}

export interface Escalamiento {
  /** finanzas | cumplimiento | operaciones. */
  area: string;
  /** Lista «sop_escalar_caso» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

export interface EscenarioSalida {
  nombre: string;
  titulo: string;
  boletos_vendidos: number;
  ventas: number;
  costo_pasarela: number;
  derechos_causados: number;
  devolucion_derechos: number;
  comision_causada: number;
  devolucion_comision: number;
  desembolso: number;
  pagado_por_adelantado: number;
  te_quedan: number;
  valor_premio: number;
  ganancia_estimada: number;
}

export interface EstadoBoleto {
  clave: string;
  texto: string;
  cuenta_regresiva: string | null;
  segundos_para_sorteo: number | null;
  sorteo_texto: string | null;
  resultado_texto: string | null;
}

export interface EstadoDePago {
  referencia: string;
  tipo: string;
  estado: string;
  monto: number;
  medio: string;
  motivo: string | null;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
  /** Fecha y hora ISO 8601. */
  resuelto_en: string | null;
  url_pasarela: string | null;
}

export type EstadoRifa = 'borrador' | 'en_revision' | 'devuelta' | 'rechazada' | 'aprobada' | 'radicada' | 'autorizada' | 'en_venta' | 'ventas_cerradas' | 'ganador_no_vendido' | 'sorteada' | 'premio_entregado' | 'liquidada' | 'cancelada';

export interface EstadoVacio {
  titulo: string;
  cuerpo: string;
}

/** R4 · Estado de la verificación (Aprobada, En revisión manual, Rechazada). */
export interface EstadoVerificacionRespuesta {
  estado: string;
  estado_visible: string;
  modalidad: string | null;
  titulo: string;
  cuerpo: string;
  linea_tiempo: Hito[];
  motivo: MotivoRechazoRespuesta | null;
  respuesta_estimada: RespuestaEstimada | null;
  bloque_titulo: string | null;
  bloque: string[];
  boton: string | null;
  enlace: string | null;
  pie: string | null;
  puede_reintentar: boolean;
  intento: number;
  /** Fecha y hora ISO 8601. */
  enviada_en: string | null;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
}

export interface EventoDetalle {
  id: number;
  /** Fecha y hora ISO 8601. */
  ocurrido_en: string;
  actor_id: string | null;
  actor_rol: string | null;
  accion: string;
  entidad: string;
  entidad_id: string | null;
  datos: Record<string, unknown>;
  huella: string;
  /** Id legible: «BT-0000039» */
  codigo: string;
  /** null cuando actuó el sistema. */
  actor: ActorEvento | null;
  rifa_codigo: string | null;
  huella_anterior: string;
}

export interface EventoPanel {
  id: number;
  /** Fecha y hora ISO 8601. */
  ocurrido_en: string;
  actor_id: string | null;
  actor_rol: string | null;
  accion: string;
  entidad: string;
  entidad_id: string | null;
  datos: Record<string, unknown>;
  huella: string;
  /** Id legible: «BT-0000039» */
  codigo: string;
  /** null cuando actuó el sistema. */
  actor: ActorEvento | null;
  rifa_codigo: string | null;
}

export interface EventoSalida {
  id: number;
  /** Fecha y hora ISO 8601. */
  ocurrido_en: string;
  actor_id: string | null;
  actor_rol: string | null;
  accion: string;
  entidad: string;
  entidad_id: string | null;
  datos: Record<string, unknown>;
  huella: string;
}

/**
 * R10 · Evidencias. `datos` según el tipo: factura (numero_factura, a_nombre_de, nit, fecha, valor),
 * serial (vin, numero_motor, serial, imei), propiedad (descripcion).
 */
export interface EvidenciaEntrada {
  tipo: 'factura' | 'serial' | 'propiedad';
  archivo_ref: string;
  datos?: Record<string, unknown>;
}

export interface EvidenciaSalida {
  id: string;
  tipo: string;
  archivo_ref: string;
  datos: Record<string, unknown>;
  orden: number;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
}

export interface Faltante {
  paso: string;
  campo: string;
  codigo: string;
  mensaje: string;
}

export interface FechaSalida {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  /** Fecha y hora ISO 8601. */
  sorteo_en: string;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string;
}

export interface FestivoSalida {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  nombre: string;
}

/** C2 · Ficha de la rifa. */
export interface FichaSalida {
  codigo: string;
  estado: string;
  estado_visible: string;
  nombre: string | null;
  categoria: string | null;
  descripcion: string | null;
  valor_premio: number | null;
  fotos: string[];
  video: string | null;
  precio: number | null;
  conteos: ConteosSalida;
  vendidos_texto: string;
  en_vivo: string | null;
  sorteo: SorteoFicha;
  sello: SelloSalida;
  rifador: RifadorFicha;
  reglas: Regla[];
  juego_responsable: string;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
  /** Cifras con que se muestra un número: 0427 → 4. */
  ancho_numero?: number | null;
  /** La regla del tamaño usa la serie del premio mayor. */
  usa_serie?: boolean;
  /** Cifras del resultado que cuentan para ganar. */
  cifras_ganadoras?: number | null;
  /** Preguntas visibles de la rifa (C20; 0 sin la capa social) */
  preguntas?: number;
  categoria_codigo?: string | null;
  grupo?: string | null;
}

export interface FilaDato {
  rotulo: string;
  valor: string;
}

export interface FilaPago {
  concepto: string;
  titulo: string;
  /** «14 % de $ 80.000.000» */
  base: string;
  monto: number;
  /** «ley» o «supuesto» */
  fuente: string;
  /** «Regla legal» o «Supuesto» */
  chip: string;
}

/** A5 · Un trámite ante el operador (una rifa). */
export interface FilaTramite {
  rifa_codigo: string;
  nombre: string | null;
  rifador: string;
  rifador_codigo: string | null;
  estado: string;
  paso: 'por_radicar' | 'esperando' | 'por_registrar' | 'autorizada' | 'negada';
  modo: string;
  loteria: string | null;
  loteria_codigo: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  radicado: string | null;
  /** Fecha y hora ISO 8601. */
  radicado_en: string | null;
  /** Cuándo llegó al paso actual (aprobación, radicado, respuesta…) Fecha y hora ISO 8601. */
  recibido: string | null;
  /** Fecha y hora ISO 8601. */
  vence: string | null;
  vencido: boolean;
  dias_habiles: DiasHabiles | null;
  /** Respuesta del operador recibida y aún sin registrar. */
  respuesta: Record<string, unknown> | null;
  numero_autorizacion: string | null;
  responsable?: Record<string, unknown> | null;
}

export interface FiltrosExportacion {
  entidad?: string | null;
  entidad_id?: string | null;
  /** UUID. */
  actor_id?: string | null;
  rifa_codigo?: string | null;
  quien?: string | null;
  accion?: string | null;
  q?: string | null;
}

export interface FotosDocumento {
  /** Referencias ARC-… de POST /archivos con proposito=documento_registro (frente y, si hay, reverso) */
  archivos: string[];
}

export interface FuentePublica {
  fuente: number;
  nombre_fuente: string;
  evidencia_ref: string;
  /** Fecha y hora ISO 8601. */
  capturado_en: string;
}

/**
 * R15 · Ganador para coordinar la entrega (segunda ronda). Nunca lleva documento ni contacto directo.
 *
 * Va aparte de `ganador` (que conserva su forma de la primera ronda).
 */
export interface GanadorEntrega {
  numero: string;
  nombre_publico: string;
  /** Titular nominativo del boleto. */
  nombre_completo: string | null;
  ciudad: string | null;
  /** La verificación del ganador llega en otra ronda: hoy siempre «pendiente» */
  verificacion_identidad: 'pendiente' | 'verificada' | 'rechazada';
  verificacion_identidad_texto: string;
  /** Fecha y hora ISO 8601. */
  resultado_publicado_en: string | null;
  /** null hasta que exista el aviso al ganador. Fecha y hora ISO 8601. */
  notificado_en: string | null;
  /** Fecha y hora ISO 8601. */
  identidad_verificada_en: string | null;
  linea_tiempo: HitoSorteo[];
}

export interface GanadorRifador {
  numero: string;
  nombre_publico: string;
}

export interface GarantiaFila {
  clave: string;
  titulo: string;
  cumple: boolean;
  descripcion: string;
  dato: string | null;
  comprobante: DatoComprobante[];
}

/** C3 · Garantías. */
export interface GarantiasSalida {
  codigo: string;
  titulo: string;
  subtitulo: string;
  texto: string;
  filas: GarantiaFila[];
}

export interface GrupoBoletos {
  seccion: 'requiere_accion' | 'proximos' | 'realizados';
  rifa: ResumenRifa;
  estado: 'en_venta' | 'sorteo_pendiente' | 'ganador' | 'no_ganador' | 'otro';
  estado_texto: string;
  sorteo_texto: string | null;
  segundos_para_sorteo: number | null;
  cuenta_regresiva: string | null;
  progreso: Progreso | null;
  resultado_texto: string | null;
  boletos: BoletoCompacto[];
  accion: string | null;
}

export interface GrupoSalida {
  codigo: string;
  nombre: string;
  /** Códigos de las categorías del grupo. */
  categorias: string[];
}

export interface HistorialFila {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  loteria: string | null;
  cantidad_boletos: number | null;
  precio_boleto: number | null;
  vendidos: number;
  /** «0427»; null si no hubo ganador vendido. */
  ganador_numero: string | null;
  /** Cuando se registró la entrega del premio; null si aún no. Fecha y hora ISO 8601. */
  entrega_fecha: string | null;
  /** «1.000 boletos a $ 80.000 · 900 vendidos» */
  boletos_texto: string;
  /** «Sorteo 15/01/2027 · Lotería de Medellín» */
  sorteo_texto: string | null;
  /** «Ganó el N.º 0427 · Premio entregado 22/01/2027» */
  ganador_texto: string | null;
}

export interface HistorialPanel {
  desde: string | null;
  hacia: string;
  actor: string | null;
  motivo: string | null;
  /** Fecha y hora ISO 8601. */
  ocurrido_en: string;
}

export interface Hito {
  hito: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  /** Fecha y hora ISO 8601. */
  fecha: string | null;
  texto: string;
}

export interface HitoSalida {
  clave: string;
  titulo: string;
  estado: 'hecho' | 'actual' | 'pendiente' | 'desvio';
  /** Fecha y hora ISO 8601. */
  fecha: string | null;
  detalle: string | null;
}

/** Un paso de una línea de tiempo (R15, R17). `paso` es estable; `titulo` es el texto de la pantalla. */
export interface HitoSorteo {
  paso: string;
  titulo: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  /** Fecha y hora ISO 8601. */
  fecha: string | null;
}

export interface InfoEntorno {
  entorno: string;
  es_ensayo: boolean;
  banda: Banda;
  modo_operador: string;
  /** Fecha y hora ISO 8601. */
  hora_servidor: string;
  reloj_desplazado: boolean;
  version: string;
  /** false cuando no hay SMS (piloto con correo real): esconder el ingreso por celular. */
  ingreso_celular?: boolean;
}

export interface IngresoPanel {
  /** Usuario del panel («agomez») o correo. */
  usuario: string;
  contrasena: string;
}

/** R6 · Inicio del rifador. */
export interface InicioRespuesta {
  saludo: string;
  nombre: string;
  fecha_texto: string;
  insignia: Insignia;
  aviso: AvisoInicio | null;
  ventas_hoy: VentasHoy | null;
  cupo: CupoInicio;
  rifas_activas: RifaInicio[];
  rifas_activas_total: number;
  vacio: EstadoVacio | null;
  tareas: TareaInicio[];
  tareas_total: number;
  mensajes_sin_leer?: number | null;
  preguntas_sin_responder?: number | null;
}

export interface Insignia {
  verificado: boolean;
  texto: string | null;
}

export interface InsigniaPublica {
  activa: boolean;
  texto: string;
  /** «Activa» o «Inactiva» */
  etiqueta: string;
  explicacion: string;
}

export interface Invitado {
  correo: string;
  nota: string | null;
  /** Fecha y hora ISO 8601. */
  invitado_en: string;
  /** Fecha y hora ISO 8601. */
  retirado_en: string | null;
  tiene_cuenta: boolean;
  consentimiento_vigente: boolean;
}

export interface LecturaCorte {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha?: string | null;
}

export interface LecturaSalida {
  /** Mándalo como lectura_id al guardar: así quedan marcados los datos leídos. */
  id: string;
  lector: string;
  campos: CampoLeidoSalida[];
  /** Las fotos y lo leído se borran a esta hora o al confirmar. Fecha y hora ISO 8601. */
  se_borra_en: string;
  nota: string;
}

export interface LiquidacionSalida {
  rifa_codigo: string;
  rifa_nombre: string | null;
  boletos_vendidos: number;
  boletos_emitidos: number | null;
  precio_boleto: number | null;
  total_emitido: number | null;
  ventas: number;
  costo_pasarela: number;
  derechos_pagados: number;
  derechos_causados: number;
  devolucion_derechos: number;
  comision_pagada: number;
  comision_causada: number;
  devolucion_comision: number;
  poliza_pagada: number;
  desembolso: number;
  pagado_por_adelantado: number;
  neto_despues_de_costos: number;
  valor_premio: number | null;
  neto_despues_del_premio: number | null;
  estado_desembolso: string;
  estado_desembolso_texto: string;
  nota: string | null;
  porcentajes: PorcentajeUsado[];
  /** Fecha y hora ISO 8601. */
  calculada_en: string;
  linea_desembolso?: HitoSorteo[];
  doble_aprobacion?: DobleAprobacion | null;
  cuenta_destino?: CuentaDestino | null;
}

export interface MatrizPermisos {
  roles: string[];
  permisos: string[];
  matriz: Record<string, string[]>;
  solo_lectura: string[];
}

export interface MedioPago {
  clave: string;
  nombre: string;
  descripcion: string;
}

export interface MensajeApp {
  texto: string;
  adjuntos?: string[];
}

export interface MensajeBuzon {
  canal: string;
  destino: string;
  asunto: string;
  cuerpo: string;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface MensajePanel {
  texto: string;
  /** Nota del equipo: el usuario no la ve. */
  interno?: boolean;
  /** Deja el caso «esperando al usuario» */
  esperar_usuario?: boolean;
}

/** Paginación uniforme (un item por rifa, ya ordenados por sección) más el resumen de C9. */
export interface MisBoletos {
  items: GrupoBoletos[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
  resumen: string;
  filtro: string;
  vacio: boolean;
  mensaje_filtro: string | null;
}

export interface Motivo {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface MotivoAprobacion {
  codigo: string;
  texto: string | null;
  detalle: string;
}

export interface MotivoRechazoRespuesta {
  etiqueta?: string;
  codigo: string;
  texto: string;
  como_corregir: string[];
  boton: string;
  paso: string;
}

export interface MotivoSalida {
  lista: string;
  codigo: string;
  texto: string;
  minimo_detalle: number;
  detalle_opcional: boolean;
}

export interface MunicipioSalida {
  /** Código DIVIPOLA del DANE (5 dígitos) */
  codigo: string;
  nombre: string;
  departamento_codigo: string;
  departamento: string;
  /** Municipio, Área no municipalizada o Isla. */
  tipo: string;
  /** Cabecera municipal. */
  latitud: number;
  longitud: number;
}

export interface NuevaCapturaPedida {
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  pedida_por: PersonaPanel | null;
  nota: string | null;
}

export interface NuevoInvitado {
  correo: string;
  nota?: string | null;
}

export interface NumeroConEstado {
  numero: number;
  texto: string;
  estado: string;
  estado_texto: string;
  tuyo: boolean;
}

export interface NumeroPropio {
  numero: string;
  estado: string;
}

/** C4 · «Elegir al azar»: números libres al azar. NO los reserva: se reservan con POST …/reservas. */
export interface NumerosAlAzar {
  rifa_codigo: string;
  cantidad: number;
  numeros: number[];
  numeros_texto: string[];
  /** Siempre false: elegir al azar no aparta los números. */
  reservados?: boolean;
  mensaje?: string | null;
}

/** C4 · cuadrícula de un bloque (o cualquier rango de hasta `max_rango` números). */
export interface NumerosEnRango {
  desde: number;
  hasta: number;
  rango: string;
  numeros: NumeroConEstado[];
}

/** R8 · Números y precio. */
export interface NumerosEntrada {
  cantidad?: number | null;
  /** Precio del boleto en pesos. */
  precio?: number | null;
}

/**
 * C4 · disponibilidad. Con `desde`, `hasta` y `tamano_bloque` los bloques bajan de nivel dentro de ese
 * rango; sin ellos cubren la rifa entera (100 bloques).
 */
export interface NumerosRifa {
  rifa: ResumenRifa;
  ventas_abiertas: boolean;
  rango: string;
  conteos: Conteos;
  disponibles_texto: string;
  tamano_bloque: number;
  bloques: Bloque[];
  mios: number[];
  max_numeros_por_compra: number;
  max_rango: number;
  reserva_minutos: number;
  /** Inicio del rango de los bloques. */
  desde?: number | null;
  /** Fin del rango de los bloques. */
  hasta?: number | null;
}

export interface NumerosSalida {
  cantidad: number | null;
  tamano_por_validar?: boolean;
  /** «Este tamaño está por validar…» */
  aviso_tamano?: string | null;
  precio: number | null;
  total_emitido: number | null;
  /** «N.º 0000 a N.º 0999» */
  numeracion: string | null;
  /** Ayuda del tamaño elegido (R8) */
  ayuda: string | null;
  /** «En pesos, sin centavos. Con 1.000 boletos, el precio máximo…» */
  ayuda_precio: string | null;
  regla_40: Regla40Salida | null;
}

export interface OrigenCampo {
  origen: 'documento' | 'confirmado' | 'manual';
  /** codigo_barras | zona_lectura_mecanica | texto_impreso | cuenta | propuesta. */
  fuente: string | null;
}

export interface Pagina_AprobacionSalida_ {
  items: AprobacionSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_EventoPanel_ {
  items: EventoPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_FilaTramite_ {
  items: FilaTramite[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_HistorialFila_ {
  items: HistorialFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_MunicipioSalida_ {
  items: MunicipioSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_RifaFila_ {
  items: RifaFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_RifaPanelFila_ {
  items: RifaPanelFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_SorteoResumen_ {
  items: SorteoResumen[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_VentaReciente_ {
  items: VentaReciente[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_VerificacionPanel_ {
  items: VerificacionPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_dict_str__Any__ {
  items: Record<string, unknown>[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface PagoIniciado {
  referencia: string;
  monto: number;
  estado: string;
  medio: string;
  url_pasarela: string;
  resumen: ResumenCompra;
}

export interface PagoPanel {
  referencia: string;
  estado: string;
  medio: string;
  monto: number;
  detalle: Record<string, unknown>;
  motivo: string | null;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
  /** Fecha y hora ISO 8601. */
  resuelto_en: string | null;
}

export interface PagoPrevioCreado {
  referencia: string;
  estado: string;
  medio: string;
  monto: number;
  derechos: number;
  comision: number;
  poliza: number;
  url_pasarela: string;
}

/** R12 · «Pagar y enviar a revisión». */
export interface PagoPrevioEntrada {
  medio: string;
  confirma_veracidad: boolean;
  acepta_reglamento: boolean;
}

export interface PagoPrevioInfo {
  referencia: string | null;
  estado: string | null;
  medio: string | null;
  monto: number | null;
  derechos: number | null;
  comision: number | null;
  poliza: number | null;
  comprobante_derechos: string | null;
  /** Fecha y hora ISO 8601. */
  pagado_en: string | null;
  aviso: string | null;
}

export interface PagoPrevioResumen {
  filas: FilaPago[];
  total: number;
  notas: string[];
}

export interface PagoPrevioSimulado {
  derechos: number;
  comision: number;
  poliza: number;
  total: number;
}

export interface PagoResumido {
  referencia: string;
  estado: string;
  medio: string;
  monto: number;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface ParametroSalida {
  clave: string;
  valor: unknown;
  unidad: string;
  /** El valor como se muestra («14 %»), cuando aplica. */
  texto: string | null;
  /** «ley» o «supuesto» */
  fuente: string;
  referencia: string;
  descripcion: string;
}

export interface ParametrosSalida {
  parametros: ParametroSalida[];
  tamanos_rifa: TamanoSalida[];
}

export interface Paso {
  quien: PersonaRef | null;
  /** Fecha y hora ISO 8601. */
  cuando: string | null;
}

export interface PasoLineaTiempo {
  clave: string;
  titulo: string;
  texto: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  progreso?: Record<string, unknown> | null;
  /** Fecha del paso (ISO), cuando la hay. Fecha y hora ISO 8601. */
  fecha?: string | null;
}

export interface PasoSalida {
  numero: number;
  clave: string;
  nombre: string;
  completo: boolean;
}

export interface PasoSegunda {
  quien: PersonaRef | null;
  /** Fecha y hora ISO 8601. */
  cuando: string | null;
  nota?: string | null;
}

export interface Pausa {
  motivo: string;
}

export interface PedidoAprobacion {
  accion: string;
  objeto_id: string;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  datos?: Record<string, unknown>;
}

/** A6 · Pedir la corrección de un resultado confirmado (primera aprobación de dos). */
export interface PedidoCorreccion {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  fuentes: SolicitudCaptura[];
}

export interface PedidoDevolucion {
  tipo: 'boleto' | 'compradores_rifa' | 'pago_sin_boleto' | 'pago_previo_rifador';
  rifa_codigo?: string | null;
  boletos?: string[];
  pago_referencia?: string | null;
  motivo_codigo: string;
  motivo_detalle?: string | null;
  caso?: string | null;
}

/** A6 · Pedir que una fuente se capture de nuevo. La captura marcada no cuenta para confirmar. */
export interface PedidoNuevaCaptura {
  fuente: 1 | 2;
  nota: string;
}

export interface Pendientes {
  A3: ResumenCola;
  A4: ResumenCola;
  A5: ResumenCola;
  A6: ResumenCola;
  aprobaciones: ResumenCola;
  /** Fecha y hora ISO 8601. */
  calculado_en: string;
}

/** R19 · Lo que ven los compradores. La insignia y las cifras las pone el sistema. */
export interface PerfilPublicoRespuesta {
  nombre_publico: string;
  descripcion: string | null;
  foto_ref: string | null;
  ciudad: string | null;
  verificado: boolean;
  insignia: InsigniaPublica;
  rifas_realizadas: number;
  premios_entregados: number;
  /** «03/2025» */
  en_clover_desde: string;
  /** Fecha y hora ISO 8601. */
  en_clover_desde_en: string;
  /** «Cali · En Clover desde 03/2025» */
  linea: string;
  cifras_pie: string;
  /** null: la capa social llega en otra ronda. */
  seguidores: number | null;
  editables: string[];
  mensaje?: string | null;
}

export interface PerfilRifadorRespuesta {
  /** UUID. */
  usuario_id: string;
  tipo_persona: string;
  tipo_persona_visible: string;
  nombre_titular: string;
  nit: string | null;
  nit_visible: string | null;
  representante_nombre: string | null;
  documento: string;
  certificado_camara_ref: string | null;
  ciudad: string | null;
  estado_verificacion: string;
  estado_verificacion_visible: string;
  verificado: boolean;
  insignia: string | null;
  /** Fecha y hora ISO 8601. */
  verificado_en: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface PersonaEquipo {
  id: string;
  codigo: string;
  usuario_panel: string | null;
  /** Igual a usuario_panel (nombre que usa el panel) */
  clave: string | null;
  nombre: string;
  correo: string | null;
  roles: string[];
  /** Rol principal (el de más permisos) */
  rol: string | null;
  activo: boolean;
  /** Fecha y hora ISO 8601. */
  ultimo_ingreso: string | null;
  segundo_factor: 'activo' | 'inactivo';
  /** Fecha y hora ISO 8601. */
  bloqueado_hasta: string | null;
}

export interface PersonaPanel {
  id: string;
  nombre: string;
}

export interface PersonaRef {
  id: string;
  codigo: string;
  nombre: string;
  clave: string | null;
}

/** R11 · Póliza: con la aseguradora aliada (se cotiza y se paga en R12) o propia. */
export interface PolizaEntrada {
  modo: 'aliada' | 'propia';
  aseguradora?: string | null;
  numero?: string | null;
  valor_asegurado?: number | null;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_hasta?: string | null;
  documento_ref?: string | null;
}

export interface PolizaSalida {
  modo: string | null;
  aseguradora: string | null;
  numero: string | null;
  valor_asegurado: number | null;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_hasta: string | null;
  documento_ref: string | null;
  tipo: string | null;
  prima: number | null;
  prima_texto: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  vigencia_minima: string | null;
  requisitos: string[];
  /** Resumen para R12: «Cubre $ 32.000.000 hasta el 15/05/2027» */
  texto: string | null;
}

export interface PorcentajeUsado {
  clave: string;
  pb: number;
  texto: string;
  fuente: string;
  referencia: string | null;
}

/** C16 · Notificaciones. `resultados` va siempre activa («Siempre te avisamos si ganas o no»). */
export interface Preferencias {
  /** Recordatorio el día del sorteo. */
  sorteos: boolean;
  /** Resultados de mis sorteos (fija: siempre activa) */
  resultados: boolean;
  /** Rifas nuevas según tus intereses. */
  novedades_rifas: boolean;
  /** Mensajes nuevos. */
  mensajes: boolean;
  /** Las que no se pueden apagar. */
  fijas: string[];
}

/** Lo que no llega no cambia. */
export interface PreferenciasEntrada {
  sorteos?: boolean | null;
  resultados?: boolean | null;
  novedades_rifas?: boolean | null;
  mensajes?: boolean | null;
}

/** R7 · Premio. La primera foto es la portada. */
export interface PremioEntrada {
  nombre?: string | null;
  categoria?: string | null;
  descripcion?: string | null;
  /** Valor del premio en pesos. */
  valor?: number | null;
  /** Referencias de 3 a 8 fotos; la primera es la portada. */
  fotos?: string[] | null;
  /** Referencia del video (opcional) */
  video?: string | null;
}

export interface PremioSalida {
  nombre: string | null;
  /** Nombre de la categoría (lista única de GET /categorias/catalogo) */
  categoria: string | null;
  /** Código estable de la categoría. */
  categoria_codigo?: string | null;
  descripcion: string | null;
  valor: number | null;
  fotos: string[];
  portada: string | null;
  video: string | null;
}

export interface Progreso {
  vendidos: number;
  emitidos: number;
  porcentaje: number;
  texto: string;
}

export interface Propuesta {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  franja?: string | null;
  hora?: string | null;
  lugar: string;
  quien_entrega: string;
  telefono: string;
  comentario?: string | null;
}

export interface QueCorregir {
  titulo: string;
  texto: string;
  nota: string;
}

/**
 * A5 · Cuerpo OPCIONAL de la radicación.
 *
 * - Radicación propia escrita a mano: `radicado` (+ `fecha`, `comprobante_ref`). Queda esperando respuesta.
 * - `esperar_respuesta` (solo fuera de producción, modo simulado): el operador simulado radica y no responde.
 */
export interface RadicacionEntrada {
  radicado?: string | null;
  /** Fecha y hora de radicación (por omisión, ahora) Fecha y hora ISO 8601. */
  fecha?: string | null;
  comprobante_ref?: string | null;
  esperar_respuesta?: boolean;
}

/** A4 · Pedir la reapertura de una rifa rechazada (primera aprobación). Lista `reabrir_rifa`. */
export interface ReaperturaEntrada {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface RechazoAprobacion {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface RechazoCorreccion {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface RechazoSalida {
  quien: PersonaRef | null;
  /** Fecha y hora ISO 8601. */
  cuando: string | null;
  motivo_codigo: string | null;
  motivo_texto: string | null;
  motivo_detalle: string | null;
}

export interface Recibido {
  /** «Recibí el premio nuevo, en su empaque y en buen estado.» */
  confirmo: boolean;
}

export interface ReclamoNuevo {
  /** Código de la lista de GET …/tipos (pago, boleto, sorteo, entrega, cuenta, otro…) */
  tipo: string;
  /** Qué pasó: de 20 a 1.000 caracteres. */
  descripcion: string;
  rifa_codigo?: string | null;
  /** Pago, boleto o reserva relacionados. */
  referencia?: string | null;
  /** Opcional; si falta se toma de la descripción. */
  asunto?: string | null;
  /** Hasta 3 referencias ARC-… (propósito adjunto_reclamo) */
  adjuntos?: string[];
}

export interface RegistroJugador {
  /** Todos los datos obligatorios están. */
  registrado: boolean;
  datos: DatosJugadorSalida | null;
  /** Por campo: de dónde salió el valor. */
  origenes: Record<string, OrigenCampo>;
  faltan: string[];
  /** Última confirmación de la persona. Fecha y hora ISO 8601. */
  confirmado_en: string | null;
  /** Hasta cuándo vale (jugador_actualizacion_meses) Fecha y hora ISO 8601. */
  vence_actualizacion: string | null;
  requiere_actualizacion: boolean;
  dias_para_actualizar: number | null;
  correo_cuenta: string | null;
  puede_comprar: boolean;
}

export interface Regla {
  titulo: string;
  texto: string;
}

export interface Regla40Salida {
  total_emitido: number;
  premio_minimo: number;
  valor_premio: number;
  cumple: boolean;
  precio_maximo: number;
  mensaje: string | null;
  /** «Cumple. Tu premio está justo en el mínimo.» o «No cumple. Faltan …» */
  estado: string;
}

export interface ReglaChequeo {
  clave: string;
  regla: string;
  dato: string;
  cumple: boolean;
}

export interface Reloj {
  /** Fecha y hora ISO 8601. */
  hora_real: string;
  /** Fecha y hora ISO 8601. */
  hora_sistema: string;
  desplazamiento_segundos: number;
}

export interface ReportePrevioRifador {
  radicado: string | null;
  enviado_al_operador: boolean;
  /** Fecha y hora ISO 8601. */
  generado_en: string;
  texto: string;
  /** Fecha y hora ISO 8601. */
  enviado_operador_en?: string | null;
  linea_tiempo?: HitoSorteo[];
}

export interface ReporteSalida {
  emitidos: number;
  vendidos: number;
  no_vendidos: number;
  anulados: number;
  recaudo: number;
  porcentaje_vendido: number;
  radicado_operador: string | null;
  enviado_al_operador: boolean;
  /** Fecha y hora ISO 8601. */
  generado_en: string;
}

export interface ReservaCreada {
  id: string;
  estado: string;
  rifa_codigo: string;
  numeros: number[];
  numeros_texto: string[];
  cantidad: number;
  precio_unitario: number;
  total: number;
  total_texto: string;
  /** Fecha y hora ISO 8601. */
  expira_en: string;
  segundos_restantes: number;
  /** Solo en reservas sin sesión. Se entrega una sola vez: guárdalo. */
  token_reserva?: string | null;
  siguiente_paso: string;
  /** Fecha y hora ISO 8601. */
  creada_en?: string | null;
}

export interface Resolucion {
  /** accion_tomada | sin_accion. */
  resultado: string;
  /** Respuesta para el usuario (obligatoria con acción) */
  respuesta?: string | null;
  accion?: string | null;
  /** Lista «cerrar_sin_accion» (si es sin acción) */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface ResolucionContracargo {
  resultado: 'ganado' | 'perdido';
}

export interface ResolucionNoVendido {
  opcion: 'sortear_de_nuevo' | 'devolver_a_compradores';
  nota?: string | null;
}

export interface RespuestaContracargo {
  evidencias: string[];
}

export interface RespuestaEstimada {
  etiqueta: string;
  /** Fecha y hora ISO 8601. */
  en: string;
  texto: string;
  pie: string;
}

/**
 * A5 · Registrar la respuesta del operador. Autorizada pide `numero`; con observaciones pide `observacion`
 * y motivo de la lista `observaciones`; negada pide motivo de la lista `negacion`.
 */
export interface RespuestaOperadorEntrada {
  tipo: 'autorizada' | 'con_observaciones' | 'negada';
  numero?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_resolucion?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_hasta?: string | null;
  observacion?: string | null;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  documento_ref?: string | null;
}

/** Ensayo · El operador simulado responde a una rifa radicada que espera respuesta. */
export interface RespuestaSimuladaEntrada {
  tipo: 'autorizada' | 'con_observaciones' | 'negada' | 'sin_respuesta';
  /** Días hábiles desde el radicado (0, 5, 15, 16…) */
  demora_dias?: number;
  /** true: además la registra (como «respuesta-operador») */
  registrar?: boolean;
}

export interface ResultadoBanco {
  resultado?: 'pagada' | 'devuelta';
  motivo?: string | null;
  evento_id?: string | null;
}

/** C7 (pagada), C8 (pago fallido o reserva vencida) o «Estamos confirmando tu pago». */
export interface ResultadoCompra {
  tipo: 'boletos_emitidos' | 'confirmando_pago' | 'reserva_activa' | 'pago_fallido' | 'reserva_vencida' | 'reserva_cancelada';
  reserva_id: string;
  rifa_codigo: string;
  titulo: string;
  textos: string[];
  confirmacion?: ConfirmacionCompra | null;
  boletos?: Talon[];
  numeros?: NumeroConEstado[];
  aviso_numeros?: string | null;
  referencia_intento?: string | null;
  referencia_texto?: string | null;
  hubo_cobro?: boolean;
  cobro_texto?: string | null;
  reclamo?: string | null;
  accion?: string | null;
}

export interface ResultadoDevolucion {
  resultado?: 'hecha' | 'fallida';
  motivo?: string | null;
}

export interface ResultadoNotificacion {
  evento_id: string;
  duplicada: boolean;
  efecto: string | null;
  estado_pago?: string | null;
}

export interface ResultadoPublico {
  rifa_codigo: string;
  rifa_nombre: string | null;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string;
  intento: number;
  estado: 'esperando_sorteo' | 'confirmando' | 'confirmado';
  cifras: number;
  regla: string;
  regla_no_vendido: string;
  numero_premio_mayor: string | null;
  serie: string | null;
  cifras_ganadoras: string | null;
  numero_ganador: string | null;
  ganador_vendido: boolean | null;
  ganador_nombre_publico: string | null;
  boletos_vendidos: number | null;
  boletos_emitidos: number | null;
  fuentes: FuentePublica[];
  /** Fecha y hora ISO 8601. */
  confirmado_en: string | null;
  confirmado_por: string | null;
  mensaje: string | null;
  nuevo_sorteo: SorteoProgramado | null;
  tus_numeros?: NumeroPropio[] | null;
  ganaste?: boolean | null;
}

export interface ResultadoSimulado {
  resultado: 'aprobado' | 'rechazado';
}

export interface ResultadoSorteoPublico {
  numero_premio_mayor: string | null;
  serie: string | null;
  numero_ganador: number | null;
  numero_ganador_texto: string | null;
  /** Fecha y hora ISO 8601. */
  confirmado_en: string | null;
}

export interface ResumenCola {
  pendientes: number;
  /** null si la cola no tiene plazo definido en los parámetros. */
  vencen_hoy: number | null;
  vencidos?: number | null;
  /** Fecha y hora ISO 8601. */
  mas_antiguo: string | null;
}

/** C6 · Resumen de compra. */
export interface ResumenCompra {
  rifa: string | null;
  rifador: string | null;
  sorteo_texto: string | null;
  loteria: string | null;
  numeros: string[];
  precio_unitario: number;
  precio_texto: string;
  cantidad: number;
  total: number;
  total_texto: string;
  titular_texto: string | null;
  boton: string;
}

export interface ResumenEnvios {
  /** Fecha ISO (AAAA-MM-DD). */
  dia: string;
  tope_diario: number;
  enviados_hoy: number;
  omitidos_hoy: number;
  fallidos_hoy: number;
  pendientes: number;
  notificador: string;
}

export interface ResumenRifa {
  codigo: string;
  nombre: string | null;
  rifador: string | null;
  rifador_verificado: boolean;
  estado: string;
  precio_boleto: number | null;
  precio_texto: string | null;
  cantidad_boletos: number | null;
  valor_premio: number | null;
  loteria: string | null;
  loteria_corta: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  sorteo_texto: string | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  cierre_texto: string | null;
  numero_autorizacion: string | null;
  linea: string;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
}

/** R12 · Revisa y paga. */
export interface ResumenSalida {
  codigo: string;
  premio: PremioSalida;
  numeros: NumerosSalida;
  sorteo: SorteoSalida;
  evidencias_listas: string;
  poliza: PolizaSalida;
  pago_previo: PagoPrevioResumen | null;
  faltantes: Faltante[];
  requisitos_rifador: Faltante[];
  cupo: CupoSalida;
  medios_pago: string[];
  puede_pagar: boolean;
  motivo_no_puede: string | null;
  aviso_pago: string | null;
}

export interface Retiro {
  retirados: number;
  mensaje: string;
}

/** Todo lo de una rifa para su rifador: pasos R7 a R12 y estado de la revisión (R13). */
export interface RifaDetalle {
  codigo: string;
  estado: string;
  estado_visible: string;
  modo_operador: string;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  /** Fecha y hora ISO 8601. */
  actualizada_en: string;
  /** Fecha y hora ISO 8601. */
  enviada_en: string | null;
  /** Fecha y hora ISO 8601. */
  publicada_en: string | null;
  premio: PremioSalida;
  numeros: NumerosSalida;
  sorteo: SorteoSalida;
  evidencias: EvidenciaSalida[];
  evidencias_listas: string;
  poliza: PolizaSalida;
  pasos: PasoSalida[];
  faltantes: Faltante[];
  pago_previo: PagoPrevioInfo | null;
  observaciones: string | null;
  que_corregir: QueCorregir | null;
  radicado: string | null;
  numero_autorizacion: string | null;
  /** Fecha y hora ISO 8601. */
  autorizada_en: string | null;
  linea_tiempo: HitoSalida[];
  sello: SelloSalida;
  cupo: CupoSalida;
  acciones: AccionesSalida;
  /** «https://…/r/RF-00200» */
  enlace?: string | null;
  /** DELETE /rifador/rifas/{codigo} está permitido. */
  puede_descartar?: boolean;
}

/** Una fila de «Mis rifas». */
export interface RifaFila {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  cantidad_boletos: number | null;
  vendidos: number;
  /** Fecha y hora ISO 8601. */
  actualizada_en: string;
}

export interface RifaInicio {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  sorteo_en: string | null;
  sorteo_texto: string | null;
  loteria: string | null;
  loteria_texto: string | null;
  faltan_dias: number | null;
  con_ventas: boolean;
  emitidos: number | null;
  vendidos: number | null;
  reservados: number | null;
  disponibles: number | null;
  porcentaje: number | null;
  avance_texto: string | null;
  recaudo: number | null;
  recaudo_texto: string | null;
  numero_autorizacion: string | null;
  enviada_texto: string | null;
}

/** A4 y A5: todo para revisar y radicar. */
export interface RifaPanelDetalle {
  codigo: string;
  estado: string;
  modo_operador: string;
  premio: PremioSalida;
  numeros: NumerosSalida;
  sorteo: SorteoSalida;
  evidencias: EvidenciaSalida[];
  poliza: PolizaSalida;
  pagos_previos: PagoPanel[];
  derechos_pagados: number | null;
  comision_pagada: number | null;
  poliza_pagada: number | null;
  comprobante_derechos: string | null;
  rifador: RifadorPanel | null;
  chequeo: ReglaChequeo[];
  chequeo_resumen: string;
  observaciones: string | null;
  radicado: string | null;
  numero_autorizacion: string | null;
  /** Fecha y hora ISO 8601. */
  autorizada_en: string | null;
  historial: HistorialPanel[];
  tramites: TramitePanel[];
}

export interface RifaPanelFila {
  codigo: string;
  nombre: string | null;
  estado: string;
  rifador: string;
  valor_premio: number | null;
  total_emitido: number | null;
  porcentaje_premio: string | null;
  loteria: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** Fecha y hora ISO 8601. */
  enviada_en: string | null;
  /** «4 de 6 cumplen» */
  reglas: string;
  rifador_codigo?: string | null;
  loteria_codigo?: string | null;
  /** Claves del chequeo que no cumplen. */
  reglas_que_fallan?: string[];
  vendidos?: number;
  /** Supuesto: alto con 2 o más reglas que fallan, medio con 1, bajo con 0. */
  riesgo?: ('alto' | 'medio' | 'bajo') | null;
  /** En revisión: llegada a revisión + 72 h. Aprobada: 2 días hábiles desde la aprobación, 18:00. Fecha y hora ISO 8601. */
  vence?: string | null;
  responsable?: Record<string, unknown> | null;
  modo_operador?: string | null;
}

export interface RifadorFicha {
  nombre: string;
  verificado: boolean;
  ciudad: string | null;
  en_clover_desde: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

export interface RifadorPanel {
  codigo_usuario: string | null;
  nombre: string;
  tipo_persona: string;
  nit: string | null;
  ciudad: string | null;
  verificado: boolean;
  /** Fecha y hora ISO 8601. */
  verificado_en: string | null;
  rifas_realizadas: number;
  rifas_en_el_mes: number;
}

export interface RifadorTarjeta {
  nombre: string;
  verificado: boolean;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

export interface SegundaAprobacion {
  nota?: string | null;
}

export interface SegundoFactor {
  intento: string;
  codigo: string;
}

export interface SegundoFactorEnviado {
  intento: string;
  canal: string;
  /** Enmascarado: «a•••@clover.example» */
  destino: string;
  /** Fecha y hora ISO 8601. */
  expira_en: string;
  /** Intentos para escribir el código. */
  intentos_restantes: number;
}

export interface SelloFila {
  clave: string;
  titulo: string;
  cumple: boolean;
  dato: string | null;
}

export interface SelloSalida {
  completo: boolean;
  resumen: string;
  filas: SelloFila[];
}

export interface SeparacionFunciones {
  aprobaron_la_rifa: PersonaPanel[];
  fuente_1: PersonaPanel | null;
  fuente_2: PersonaPanel | null;
  confirmo: PersonaPanel | null;
  puedes_capturar: boolean;
  puedes_confirmar: boolean;
  razon: string | null;
  puedes_pedir_nueva_captura?: boolean;
  puedes_pedir_correccion?: boolean;
  razon_correccion?: string | null;
}

export interface SesionAbierta {
  token: string;
  tipo?: string;
  es_nuevo: boolean;
  usuario: UsuarioPublico;
}

export interface SesionPanel {
  token: string;
  tipo?: string;
  /** Fecha y hora ISO 8601. */
  expira_inactividad: string;
  usuario: UsuarioPublico;
}

/** R8 · Simulador público. */
export interface SimulacionEntrada {
  cantidad: number;
  precio: number;
  valor_premio: number;
  poliza?: 'aliada' | 'propia';
}

export interface SimulacionSalida {
  tamano_por_validar: boolean;
  aviso_tamano: string | null;
  regla_40: Regla40Salida;
  pago_previo: PagoPrevioSimulado;
  conceptos: ConceptoSimulacion[];
  escenarios: EscenarioSalida[];
  numeracion: string;
  ayuda: string;
  ayuda_precio: string;
  /** Texto cuando no cumple el 40 % y se ocultan las cuentas. */
  cuentas_ocultas: string | null;
  nota: string;
}

/** Resultado oficial copiado de una fuente (A6). La fuente 1 y la 2 las capturan personas distintas. */
export interface SolicitudCaptura {
  fuente: 1 | 2;
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string;
  evidencia_ref: string;
  numero_sorteo_loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo_loteria?: string | null;
}

export interface SolicitudCodigo {
  canal: 'correo' | 'celular';
  destino: string;
}

export interface SolicitudContacto {
  canal: 'correo' | 'celular';
  destino: string;
}

/** R5 · Datos bancarios. El número completo nunca se guarda ni se devuelve. */
export interface SolicitudCuentaBancaria {
  banco?: string | null;
  tipo?: string | null;
  numero?: string | null;
  numero_confirmacion?: string | null;
  certificacion_ref?: string | null;
  titular_certificacion?: string | null;
  numero_certificacion_ultimos4?: string | null;
}

export interface SolicitudIngreso {
  canal: 'correo' | 'celular';
  destino: string;
  codigo: string;
  app?: 'compradores' | 'rifadores' | 'panel';
}

/** C6 «Pagar»: medio elegido en la hoja «Elige cómo pagar». */
export interface SolicitudPago {
  medio: string;
  /** Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación» */
  ubicacion?: UbicacionCompra | null;
}

/** R19 · PATCH: solo cambian los campos que llegan. `foto_ref` null o vacío quita la foto. */
export interface SolicitudPerfilPublico {
  descripcion?: string | null;
  foto_ref?: string | null;
  ciudad?: string | null;
}

/** R2 · Crear cuenta de rifador (el correo o celular ya se validó con el código). */
export interface SolicitudRegistro {
  tipo_persona?: string | null;
  nombre_completo?: string | null;
  numero_cedula?: string | null;
  razon_social?: string | null;
  nit?: string | null;
  representante_nombre?: string | null;
  representante_cedula?: string | null;
  certificado_camara_ref?: string | null;
  ciudad?: string | null;
  mayor_de_edad?: boolean;
  acepta_terminos?: boolean;
  autoriza_datos?: boolean;
}

/** C4 «Reservar»: números elegidos y/o cuántos más al azar. */
export interface SolicitudReserva {
  numeros?: number[];
  al_azar?: number;
  /** Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación» */
  ubicacion?: UbicacionCompra | null;
}

/**
 * R3 · Enviar cédula (frente y reverso), autorización biométrica y selfie.
 *
 * Las fotos no pasan por Clover: llegan referencias opacas del archivo cifrado en el proveedor.
 * `escenario` y `motivo_codigo` solo valen fuera de producción (proveedor simulado).
 */
export interface SolicitudVerificacion {
  cedula_frente_ref?: string | null;
  cedula_reverso_ref?: string | null;
  selfie_ref?: string | null;
  biometria_autorizada: boolean;
  escenario?: ('aprobada' | 'revision_manual' | 'rechazada') | null;
  motivo_codigo?: string | null;
}

export interface SorteoDetalle {
  id: string;
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string;
  intento: number;
  cifras: number;
  estado: string;
  resultado: string | null;
  fuentes_capturadas: number;
  coinciden: boolean | null;
  /** Del reporte previo; antes del reporte, los de hoy. */
  vendidos?: number | null;
  emitidos?: number | null;
  correccion_pendiente?: boolean;
  regla: string;
  capturas: CapturaSalida[];
  diferencias: Diferencia[];
  numero_premio_mayor: string | null;
  serie: string | null;
  numero_ganador: string | null;
  boleto_ganador: BoletoGanadorPanel | null;
  reporte: ReporteSalida | null;
  separacion: SeparacionFunciones;
  /** Fecha y hora ISO 8601. */
  confirmado_en: string | null;
  siguiente_intento: SorteoProgramado | null;
  mensaje: string | null;
  anteriores?: CapturaAnterior[];
  correccion?: CorreccionResumen | null;
}

/** R9 · Sorteo. */
export interface SorteoEntrada {
  loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha?: string | null;
}

export interface SorteoFicha {
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  fecha_texto: string | null;
  /** «Faltan 46 días» */
  faltan: string | null;
  loteria: app__modulos__rifas__esquemas__LoteriaSalida | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  cierre_texto: string | null;
  cifras: number | null;
  como_se_elige: string | null;
  ejemplo: string | null;
}

export interface SorteoProgramado {
  id: string;
  intento: number;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string;
}

export interface SorteoResumen {
  id: string;
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string;
  intento: number;
  cifras: number;
  estado: string;
  resultado: string | null;
  fuentes_capturadas: number;
  coinciden: boolean | null;
  /** Del reporte previo; antes del reporte, los de hoy. */
  vendidos?: number | null;
  emitidos?: number | null;
  correccion_pendiente?: boolean;
}

export interface SorteoRifador {
  rifa_codigo: string;
  rifa_nombre: string | null;
  estado: string;
  estado_visible: string;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  cierre: CierreRifador | null;
  reporte_previo: ReportePrevioRifador | null;
  regla: string | null;
  regla_no_vendido: string | null;
  resultado: ResultadoPublico | null;
  ganador: GanadorRifador | null;
  ganador_entrega?: GanadorEntrega | null;
  /** Fecha y hora ISO 8601. */
  ventas_cerradas_en?: string | null;
  /** Fecha y hora ISO 8601. */
  resultado_publicado_en?: string | null;
}

export interface SorteoSalida {
  loteria: app__modulos__rifas__esquemas__LoteriaSalida | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** «Viernes 15/01/2027 · 23:00» */
  fecha_texto: string | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  cierre_texto: string | null;
  /** «Últimas tres cifras del premio mayor» */
  ganador: string | null;
  como_se_elige: string | null;
  ejemplo: string | null;
  rango: string | null;
  regla_no_vendido: string | null;
  /** Fecha y hora ISO 8601. */
  siguiente_sorteo: string | null;
}

export interface Talon {
  id: string;
  rifa_codigo: string;
  rifa: string | null;
  etiqueta: string;
  datos: FilaDato[];
  linea_responsable: string;
  numero: number;
  numero_texto: string;
  codigo_verificacion: string;
  qr_contenido: string;
  estado: string;
  /** El código sin el prefijo «ENSAYO-» */
  codigo_corto?: string | null;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  /** Valor pagado por el boleto, en pesos. */
  valor?: number | null;
  /** «Laura R.» */
  titular?: string | null;
}

export interface TamanoSalida {
  /** Boletos de la rifa (potencia de 10) */
  cantidad: number;
  /** Cifras del número de boleto y del número ganador. */
  cifras: number;
  /** Ancho con que se muestran los números (ceros a la izquierda) */
  ancho_numero: number;
  primer_numero: string;
  ultimo_numero: string;
  /** Partes del resultado que forman el ganador, de la más significativa. */
  regla: Record<string, unknown>;
  regla_texto: string;
  /** «habilitado» o «por_validar» */
  estado: string;
  /** Si en este entorno se pueden crear rifas de este tamaño. */
  disponible_para_crear: boolean;
  fuente: string;
  referencia: string;
  descripcion: string;
}

export interface TareaInicio {
  codigo: string;
  texto: string;
  pantalla: string;
  rifa?: string | null;
}

/** C1 · Tarjeta de rifa (con lo que antes obligaba a pedir la ficha de cada tarjeta). */
export interface TarjetaRifa {
  codigo: string;
  nombre: string | null;
  categoria: string | null;
  portada: string | null;
  rifador: RifadorTarjeta;
  precio: number | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  cantidad: number | null;
  vendidos: number;
  disponibles: number;
  porcentaje_vendido: number;
  /** «64 % vendido · 342 disponibles» */
  progreso: string;
  /** «5 garantías · Res. 0000 de 2026» */
  sello: string;
  loteria: app__modulos__rifas__esquemas__LoteriaSalida | null;
  valor_premio?: number | null;
  /** Cierre de ventas (ISO) Fecha y hora ISO 8601. */
  cierre_ventas_en?: string | null;
  reservados?: number;
  estado?: string;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
  /** Código de la lista única de categorías. */
  categoria_codigo?: string | null;
  /** Grupo de la categoría (chip de C1), p. ej. «tecnologia» */
  grupo?: string | null;
  grupo_nombre?: string | null;
}

export interface TramitePanel {
  tipo: string;
  modo: string;
  estado: string;
  radicado: string | null;
  numero_autorizacion: string | null;
  mensaje: string | null;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface TramiteSalida {
  id: string;
  modo: string;
  tipo: string;
  rifa_id: string | null;
  estado: string;
  radicado: string | null;
  numero_autorizacion: string | null;
  mensaje: string | null;
  respuesta: Record<string, unknown>;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
  /** Fecha y hora ISO 8601. */
  respondido_en: string | null;
}

/** Dónde está la persona al comprar (Coljuegos 2025 §3.3.2.1). La da el dispositivo (GPS o red). */
export interface UbicacionCompra {
  latitud: number;
  longitud: number;
  /** Radio de precisión en metros. */
  precision_m?: number | null;
  /** Hora del dispositivo al tomarla, con zona. Fecha y hora ISO 8601. */
  capturada_en?: string | null;
}

export interface UbicacionSalida {
  municipio: MunicipioSalida | null;
  /** limite_oficial | cabecera_mas_cercana | fuera_de_cobertura. */
  metodo: string;
  /** null = no se puede asegurar con el método aproximado. */
  en_colombia: boolean | null;
  /** Distancia a la cabecera (método aproximado) */
  distancia_km: number | null;
  aproximado: boolean;
}

/** Lo que el propio usuario ve de sí mismo. El documento sale enmascarado, nunca completo. */
export interface UsuarioPublico {
  id: string;
  codigo: string;
  correo: string | null;
  celular: string | null;
  alias: string | null;
  nombres: string | null;
  apellidos: string | null;
  nombre_publico: string;
  tipo_documento: string | null;
  documento: string | null;
  roles: string[];
  datos_completos: boolean;
  permisos?: string[];
  solo_lectura?: boolean;
  usuario_panel?: string | null;
}

/** Una compra. Sin documento ni contacto del comprador. */
export interface VentaReciente {
  /** Alias del comprador, o «Comprador» si no tiene. */
  alias: string;
  /** «Laura R.» */
  nombre_publico: string;
  /** «0427, 0428» con el ancho del tamaño. */
  numeros: string;
  cantidad: number;
  total: number;
  /** pse | tarjeta | nequi | daviplata (null si no hubo pago en línea) */
  medio: string | null;
  medio_visible: string | null;
  /** Fecha y hora ISO 8601. */
  hora: string;
}

export interface VentasDia {
  /** Día en hora de Bogotá. Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  boletos: number;
  recaudo: number;
}

export interface VentasHoy {
  etiqueta: string;
  boletos: number;
  boletos_texto: string;
  recaudo: number;
  recaudo_texto: string;
  pie: string;
}

export interface VentasRifaHoy {
  boletos: number;
  recaudo: number;
  /** «38 boletos · $ 3.040.000» */
  texto: string;
}

/** R14 · Ventas en vivo de una rifa: hoy, total, compradores, últimos 7 días y reservas vivas. */
export interface VentasRifaRespuesta {
  rifa_codigo: string;
  /** Fecha y hora ISO 8601. */
  actualizado_en: string;
  emitidos: number;
  hoy: VentasRifaHoy;
  total: VentasRifaTotal;
  compradores_distintos: number;
  /** Los últimos 7 días, del más antiguo a hoy (con ceros) */
  por_dia: VentasDia[];
  reservados_ahora: number;
  /** Fecha y hora ISO 8601. */
  proxima_reserva_vence: string | null;
}

export interface VentasRifaTotal {
  boletos: number;
  recaudo: number;
  /** Vendidos sobre emitidos, en % entero (64) */
  porcentaje: number;
}

export interface Verificacion {
  resultado: 'valido' | 'anulado';
  titulo: string;
  codigo: string;
  /** Fecha y hora ISO 8601. */
  consultado_en: string;
  consultado_texto: string;
  rifa: string | null;
  numero: number;
  numero_texto: string;
  titular: string | null;
  estado_boleto: string;
  estado_boleto_texto: string;
  estado_rifa: string;
  estado_rifa_texto: string;
  sorteo_texto: string | null;
  rifador: string | null;
  rifador_verificado: boolean;
  autorizacion: string | null;
  sello: Record<string, unknown>;
  historial: PasoLineaTiempo[];
  /** Fecha y hora ISO 8601. */
  anulado_en?: string | null;
  anulado_texto?: string | null;
  motivo_anulacion?: string | null;
  texto?: string | null;
  /** El código sin el prefijo «ENSAYO-» */
  codigo_corto?: string | null;
  rifa_codigo?: string | null;
  cantidad_boletos?: number | null;
  vendidos?: number | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en?: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo?: string | null;
  loteria?: string | null;
  /** «las 3 últimas cifras del número del premio mayor» */
  regla?: string | null;
  /** Cifras que cuentan para ganar. */
  cifras?: number | null;
  /** Cifras con que se muestra el número (0427 → 4) */
  ancho_numero?: number | null;
  usa_serie?: boolean | null;
  /** Resultado confirmado (`resultado` ya es «valido» o «anulado») */
  resultado_sorteo?: ResultadoSorteoPublico | null;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  rifador_id?: string | null;
}

export interface VerificacionPanel {
  /** UUID. */
  id: string;
  /** UUID. */
  rifador_id: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  representante_nombre: string | null;
  tipo_persona: string;
  tipo_persona_visible: string;
  documento: string;
  ciudad: string | null;
  /** Fecha y hora ISO 8601. */
  enviada_en: string;
  /** Fecha y hora ISO 8601. */
  vence_en: string | null;
  resultado_proveedor: string;
  resultado_proveedor_visible: string;
  modalidad: string;
  biometria_autorizada: boolean;
  estado: string;
  estado_visible: string;
  motivo_codigo: string | null;
  motivo: string | null;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
  /** Derivado del resultado del proveedor (supuesto): rechazada → alto, revisión manual → medio, aprobada → bajo. */
  riesgo?: string | null;
  /** Solo en rechazadas: si el rifador puede corregir y enviar de nuevo. */
  permitir_nuevo_intento?: boolean | null;
}

export interface app__modulos__auditoria__rutas__PedidoExportacion {
  formato?: string;
  /** Fecha y hora ISO 8601. */
  desde?: string | null;
  /** Fecha y hora ISO 8601. */
  hasta?: string | null;
  filtros?: FiltrosExportacion;
}

export interface app__modulos__catalogo__rutas__LoteriaSalida {
  codigo: string;
  nombre: string;
  dia_semana: number;
  dia: string;
  hora_sorteo: string;
  /** Fecha ISO (AAAA-MM-DD). */
  primera_fecha_posible: string;
}

export interface app__modulos__dinero_entrega__rutas__DecisionVerificacion {
  decision: 'aprobar' | 'rechazar';
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  nota?: string | null;
}

/**
 * A3 · Aprobar o rechazar.
 *
 * - Rechazar: `motivo_codigo` de la lista `rechazo_perfil` (`GET /admin/motivos?lista=rechazo_perfil`) y
 *   `motivo_detalle` (nota interna, mínimo 20 caracteres; el rifador no la ve). Compatibilidad: con uno de los
 *   5 códigos de la primera ronda se acepta la nota en `motivo`, como antes.
 * - `permitir_nuevo_intento` (por defecto true): con `cedula_alterada`, `menor_de_edad` o `cedula_registrada`
 *   queda en false (pedir true con esos motivos → 422 NUEVO_INTENTO_NO_PERMITIDO).
 * - Aprobar cuando el proveedor no aprobó solo: `nota` (o `motivo`) de al menos 20 caracteres y
 *   `confirma_revision: true` («Revisé la cédula y la selfie…»).
 */
export interface app__modulos__rifadores__esquemas__DecisionVerificacion {
  decision: 'aprobar' | 'rechazar';
  motivo_codigo?: string | null;
  /** Primera ronda: nota del panel. */
  motivo?: string | null;
  /** Nota interna: el rifador no la ve. */
  motivo_detalle?: string | null;
  /** Por defecto true. */
  permitir_nuevo_intento?: boolean | null;
  /** Al aprobar: por qué apruebas. */
  nota?: string | null;
  /** Casilla «Revisé la cédula y la selfie, y confirmo que son de la misma persona» */
  confirma_revision?: boolean | null;
}

export interface app__modulos__rifas__esquemas__LoteriaSalida {
  codigo: string;
  nombre: string;
  /** «Juega los viernes · 23:00» */
  juega: string;
}

export interface app__modulos__soporte_control__esquemas__PedidoExportacion {
  /** rifas | ventas | resultados | derechos | bitacora | ficha. */
  reporte: string;
  /** pdf | csv. */
  formato?: string;
  /** Fecha ISO (AAAA-MM-DD). */
  desde?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  hasta?: string | null;
  loteria?: string | null;
  estado?: string | null;
  rifador?: string | null;
  q?: string | null;
  /** Para la ficha completa de una rifa. */
  rifa_codigo?: string | null;
}

// ---- Operaciones ----

/** Estado de una ruta según ESTADO.md: «listo», «pendiente» o implementada fuera del plan. */
export type EstadoOperacion = 'listo' | 'pendiente' | 'fuera_del_plan';

/** Tipos de cada operación: parámetros de ruta, consulta, encabezados, cuerpo y respuesta de éxito. */
export interface Operaciones {
  /** Comprobación de vida · Todas · listo */
  'GET /salud': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, string>;
  };
  /** Entorno actual: los clientes pintan la banda de ensayo con esto · Todas · listo */
  'GET /entorno': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: InfoEntorno;
  };
  /** Porcentajes, límites legales, supuestos y catálogo de tamaños, con su fuente (para que las pantallas no los repitan) · Todas · listo */
  'GET /parametros': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: ParametrosSalida;
  };
  /** Catálogo de tamaños de rifa con su regla de sorteo y estado (R8) · R8 · listo */
  'GET /tamanos-rifa': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: TamanoSalida[];
  };
  /** Loterías habilitadas y su primera fecha posible (R9) · R9 · listo */
  'GET /loterias': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: app__modulos__catalogo__rutas__LoteriaSalida[];
  };
  /** Fechas válidas de sorteo: solo días de esa lotería y a más de 30 días (calendario de R9) · R9 · listo */
  'GET /loterias/{codigo}/fechas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: never;
    cuerpo: never;
    salida: FechaSalida[];
  };
  /** Nombres de las categorías usables (forma de la primera ronda; ver /categorias/catalogo) · C1 · listo */
  'GET /categorias': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: string[];
  };
  /** Lista única de categorías con su código, su grupo para compradores y su estado (C1, R7, A11) · C1 · R7 · A11 · listo */
  'GET /categorias/catalogo': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: CatalogoCategorias;
  };
  /** Festivos de Colombia para contar días hábiles (A5, A7, R4) · A5 · A7 · R4 · listo */
  'GET /calendario/festivos': {
    ruta: never;
    consulta: {
      anio: number;
    };
    encabezados: never;
    cuerpo: never;
    salida: FestivoSalida[];
  };
  /** Hora del sistema en ensayo · Ensayo · listo */
  'GET /ensayo/reloj': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Reloj;
  };
  /** Adelantar el reloj de ensayo (solo administradores) · Ensayo · listo */
  'PUT /ensayo/reloj': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AjusteReloj;
    salida: Reloj;
  };
  /** Buzón simulado: aquí llegan los códigos de acceso en local y ensayo · Ensayo · listo */
  'GET /ensayo/buzon': {
    ruta: never;
    consulta: {
      /** Correo o celular. */
      destino: string;
      canal?: string;
    };
    encabezados: never;
    cuerpo: never;
    salida: MensajeBuzon[];
  };
  /** Matriz de roles y permisos del panel (A11) · A11 · listo */
  'GET /admin/permisos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: MatrizPermisos;
  };
  /** Personas del equipo con rol de panel (A11 · Equipo) · A11 · listo */
  'GET /admin/equipo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PersonaEquipo[];
  };
  /** Pendientes de cada cola para el menú y el tablero (A2); no deja registro en la bitácora · A2 · listo */
  'GET /admin/pendientes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pendientes;
  };
  /** Enviar un código de un solo uso al correo o al celular (C5, R2, A1) · C5 · R2 · A1 · listo */
  'POST /acceso/codigos': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: SolicitudCodigo;
    salida: CodigoEnviado;
  };
  /** Ingresar o crear la cuenta con el código recibido · C5 · R2 · A1 · listo */
  'POST /acceso/sesiones': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: SolicitudIngreso;
    salida: SesionAbierta;
  };
  /** Cerrar la sesión · Todas · listo */
  'DELETE /acceso/sesiones/actual': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Mis datos · C5 · C16 · listo */
  'GET /usuarios/yo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: UsuarioPublico;
  };
  /** Cambiar datos sueltos: alias, nombres, apellidos, ciudad, intereses (C16, C18) · C16 · C18 · listo */
  'PATCH /usuarios/yo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CambiosCuenta;
    salida: CuentaSalida;
  };
  /** Eliminar mi cuenta (C16). 409 CUENTA_CON_BOLETOS si tienes boletos por sortear o reservas activas · C16 · listo */
  'DELETE /usuarios/yo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CuentaEliminada;
  };
  /** Completar nombre, documento y mayoría de edad (C5 paso 3) · C5 · listo */
  'PUT /usuarios/yo/datos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DatosComprador;
    salida: UsuarioPublico;
  };
  /** Ingreso al panel, paso 1: usuario y contraseña; envía el código del segundo factor (A1) · A1 · listo */
  'POST /acceso/panel/ingreso': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: IngresoPanel;
    salida: SegundoFactorEnviado;
  };
  /** Ingreso al panel, paso 2: código del segundo factor; abre la sesión del panel (A1) · A1 · listo */
  'POST /acceso/panel/segundo-factor': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: SegundoFactor;
    salida: SesionPanel;
  };
  /** Mi cuenta: datos, ciudad, intereses (C16) · C16 · listo */
  'GET /usuarios/yo/cuenta': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CuentaSalida;
  };
  /** Cambiar correo o celular, paso 1: enviar un código al dato NUEVO (C16) · C16 · listo */
  'POST /usuarios/yo/contacto': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudContacto;
    salida: CodigoEnviado;
  };
  /** Cambiar correo o celular, paso 2: confirmar con el código recibido (C16) · C16 · listo */
  'POST /usuarios/yo/contacto/confirmacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ConfirmacionContacto;
    salida: CuentaSalida;
  };
  /** Mis notificaciones (C16) · C16 · listo */
  'GET /usuarios/yo/notificaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Preferencias;
  };
  /** Guardar mis notificaciones (C16) · C16 · listo */
  'PUT /usuarios/yo/notificaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PreferenciasEntrada;
    salida: Preferencias;
  };
  /** Registrar el token de notificaciones push de este teléfono o navegador · Notificaciones · listo */
  'POST /usuarios/yo/dispositivos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DispositivoEntrada;
    salida: DispositivoSalida;
  };
  /** Quitar el token de push (al cerrar sesión en el teléfono) · Notificaciones · listo */
  'DELETE /usuarios/yo/dispositivos/{token}': {
    ruta: {
      token: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Crear la cuenta de rifador: persona natural o jurídica y declaraciones (R2) · R2 · listo */
  'POST /rifador/registro': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudRegistro;
    salida: PerfilRifadorRespuesta;
  };
  /** Mi perfil de rifador (R2, R6) · R2 · R18 · listo */
  'GET /rifador/perfil': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PerfilRifadorRespuesta;
  };
  /** Estado de la verificación: Aprobada, En revisión manual o Rechazada (R4) · R4 · listo */
  'GET /rifador/verificacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: EstadoVerificacionRespuesta;
  };
  /** Enviar la verificación de identidad: cédula, autorización biométrica y selfie (R3 → R4) · R3 · listo */
  'POST /rifador/verificacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudVerificacion;
    salida: EstadoVerificacionRespuesta;
  };
  /** Mi cuenta bancaria activa, con el número enmascarado (R5) · R5 · listo */
  'GET /rifador/cuenta-bancaria': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CuentaBancariaRespuesta;
  };
  /** Registrar o cambiar la cuenta bancaria donde se desembolsa (R5) · R5 · listo */
  'PUT /rifador/cuenta-bancaria': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCuentaBancaria;
    salida: CuentaBancariaRespuesta;
  };
  /** Inicio del rifador: ventas de hoy, cupo del mes, rifas activas y pendientes (R6) · R6 · listo */
  'GET /rifador/inicio': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: InicioRespuesta;
  };
  /** Ventas en vivo de mi rifa: hoy, total, compradores, últimos 7 días y reservas (R14) · R14 · listo */
  'GET /rifador/rifas/{codigo}/ventas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: VentasRifaRespuesta;
  };
  /** Compras recientes de mi rifa, sin documento ni contacto (R14, paginado) · R14 · listo */
  'GET /rifador/rifas/{codigo}/ventas/recientes': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_VentaReciente_;
  };
  /** Rifas anteriores: sorteadas, con premio entregado o liquidadas (R18, paginado) · R18 · listo */
  'GET /rifador/historial': {
    ruta: never;
    consulta: {
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_HistorialFila_;
  };
  /** Documentos: certificado de Cámara, identidad, certificación bancaria y pólizas (R18) · R18 · listo */
  'GET /rifador/documentos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DocumentosRespuesta;
  };
  /** Mi perfil público: descripción, foto, ciudad, insignia y cifras (R19) · R19 · listo */
  'GET /rifador/perfil-publico': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PerfilPublicoRespuesta;
  };
  /** Editar descripción, foto y ciudad del perfil público (R19). Lo demás lo pone Clover · R19 · listo */
  'PATCH /rifador/perfil-publico': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudPerfilPublico;
    salida: PerfilPublicoRespuesta;
  };
  /** Cola de verificaciones de identidad por revisar (A3) · A3 · listo */
  'GET /admin/verificaciones': {
    ruta: never;
    consulta: {
      estado?: 'en_revision_manual' | 'aprobada' | 'rechazada' | 'todas';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_VerificacionPanel_;
  };
  /** Aprobar o rechazar una verificación en revisión manual, con motivo de la lista (A3) · A3 · listo */
  'POST /admin/verificaciones/{verificacion_id}/decision': {
    ruta: {
      /** UUID. */
      verificacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__rifadores__esquemas__DecisionVerificacion;
    salida: DecisionRespuesta;
  };
  /** Mis rifas (paginado) · Mis rifas · listo */
  'GET /rifador/rifas': {
    ruta: never;
    consulta: {
      /** true: incluye los borradores descartados. */
      incluir_canceladas?: boolean;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_RifaFila_;
  };
  /** Crear una rifa en borrador (R7) · R7 · listo */
  'POST /rifador/rifas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaDetalle;
  };
  /** Mi rifa: pasos, faltantes, pago previo y estado de la revisión (R7 a R13) · R13 · listo */
  'GET /rifador/rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaDetalle;
  };
  /** Descartar un borrador: pasa a «cancelada» (R7 a R12). Otros estados → 409 · R7–R12 · listo */
  'DELETE /rifador/rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Premio (R7) · R7 · listo */
  'PUT /rifador/rifas/{codigo}/premio': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue sin exigir el paso completo. false («Siguiente»): el paso debe quedar completo. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PremioEntrada;
    salida: RifaDetalle;
  };
  /** Números y precio (R8) · R8 · listo */
  'PUT /rifador/rifas/{codigo}/numeros': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue sin exigir el paso completo. false («Siguiente»): el paso debe quedar completo. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NumerosEntrada;
    salida: RifaDetalle;
  };
  /** Sorteo y resultado de mi rifa (R15) · R15 · listo */
  'GET /rifador/rifas/{codigo}/sorteo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: SorteoRifador;
  };
  /** Sorteo: lotería y fecha válida, y cómo se elige al ganador (R9) · R9 · listo */
  'PUT /rifador/rifas/{codigo}/sorteo': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue sin exigir el paso completo. false («Siguiente»): el paso debe quedar completo. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SorteoEntrada;
    salida: RifaDetalle;
  };
  /** Subir factura, serial o prueba de propiedad (R10). Reemplaza la del mismo tipo · R10 · listo */
  'POST /rifador/rifas/{codigo}/evidencias': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: EvidenciaEntrada;
    salida: EvidenciaSalida;
  };
  /** Quitar un documento (R10) · R10 · listo */
  'DELETE /rifador/rifas/{codigo}/evidencias/{evidencia_id}': {
    ruta: {
      codigo: string;
      /** UUID. */
      evidencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Póliza: cotizar con la aseguradora aliada o subir una propia (R11) · R11 · listo */
  'PUT /rifador/rifas/{codigo}/poliza': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue sin exigir el paso completo. false («Siguiente»): el paso debe quedar completo. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PolizaEntrada;
    salida: RifaDetalle;
  };
  /** Revisa y paga: bloques, pago previo con la fuente de cada porcentaje, faltantes y cupo (R12) · R12 · listo */
  'GET /rifador/rifas/{codigo}/resumen': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ResumenSalida;
  };
  /** Pagar y enviar a revisión (R12). Abre la pasarela; la rifa pasa a revisión al aprobarse el pago · R12 · listo */
  'POST /rifador/rifas/{codigo}/pago-previo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PagoPrevioEntrada;
    salida: PagoPrevioCreado;
  };
  /** Reenviar a revisión después de corregir, sin pagar de nuevo (R10 modo corrección, R13) · R13 · listo */
  'POST /rifador/rifas/{codigo}/reenvio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaDetalle;
  };
  /** Publicar la rifa autorizada: se abren las ventas (R13) · R13 · listo */
  'POST /rifador/rifas/{codigo}/publicacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaDetalle;
  };
  /** Simulador de números y precio: regla del 40 %, pago previo y lo que te queda (R8) · R8 · listo */
  'POST /simulaciones': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: SimulacionEntrada;
    salida: SimulacionSalida;
  };
  /** Revisión de rifas: la cola (A4) · A4 · listo */
  'GET /admin/rifas': {
    ruta: never;
    consulta: {
      /** Por ejemplo en_revision. */
      estado?: EstadoRifa | null;
      /** Código, premio, rifador o radicado. */
      q?: string | null;
      /** Código o nombre de la lotería. */
      loteria?: string | null;
      riesgo?: ('alto' | 'medio' | 'bajo') | null;
      /** recibido (por omisión): las más viejas primero. */
      orden?: ('riesgo_y_vencimiento' | 'recibido') | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_RifaPanelFila_;
  };
  /** Autorizaciones: trámites por paso con plazos en días hábiles (A5) · A5 · listo */
  'GET /admin/tramites': {
    ruta: never;
    consulta: {
      /** Sin paso: los pendientes (por radicar, esperando y por registrar) */
      paso?: ('por_radicar' | 'esperando' | 'por_registrar' | 'autorizada' | 'negada') | null;
      modo?: ('simulado' | 'aliado' | 'propio') | null;
      loteria?: string | null;
      /** Rifa, código, rifador o radicado. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_FilaTramite_;
  };
  /** Detalle para revisar o radicar: premio, evidencias, póliza, pagos, rifador, chequeo e historial (A4, A5) · A4 · listo */
  'GET /admin/rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaPanelDetalle;
  };
  /** Aprobar, devolver o rechazar una rifa en revisión, con motivo de la lista (A4) · A4 · listo */
  'POST /admin/rifas/{codigo}/decision': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DecisionEntrada;
    salida: AccionPanelSalida;
  };
  /** Pedir la reapertura de una rifa rechazada: primera aprobación de «rifa.reabrir» (A4) · A4 · listo */
  'POST /admin/rifas/{codigo}/reapertura': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ReaperturaEntrada;
    salida: AprobacionSalida;
  };
  /** Segunda aprobación de la reapertura: la rifa vuelve a revisión (A4) · A4 · listo */
  'POST /admin/rifas/{codigo}/reapertura/aprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SegundaAprobacion | null;
    salida: AprobacionSalida;
  };
  /** Rechazar la reapertura pedida, con motivo de la lista «rechazo_reapertura» (A4) · A4 · listo */
  'POST /admin/rifas/{codigo}/reapertura/rechazo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RechazoAprobacion;
    salida: AprobacionSalida;
  };
  /** Radicar la rifa aprobada ante el operador; cuerpo opcional para la radicación propia (A5) · A5 · listo */
  'POST /admin/rifas/{codigo}/radicacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RadicacionEntrada | null;
    salida: AccionPanelSalida;
  };
  /** Registrar la respuesta del operador: autorizada, con observaciones o negada (A5) · A5 · listo */
  'POST /admin/rifas/{codigo}/respuesta-operador': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RespuestaOperadorEntrada;
    salida: AccionTramiteSalida;
  };
  /** Desistir del trámite: la rifa aprobada o radicada vuelve al rifador (A5) · A5 · listo */
  'POST /admin/rifas/{codigo}/desistimiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DesistimientoEntrada;
    salida: AccionPanelSalida;
  };
  /** Operador simulado: responde a una rifa radicada que espera respuesta (A5, solo local y ensayo) · Ensayo · listo */
  'POST /ensayo/operador/{codigo}/respuesta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RespuestaSimuladaEntrada;
    salida: AccionTramiteSalida;
  };
  /** Rifas en venta, con filtros (C1) · C1 · listo */
  'GET /rifas': {
    ruta: never;
    consulta: {
      /** Nombre exacto de UNA categoría. */
      categoria?: string | null;
      /** Varias categorías (códigos o nombres) separadas por comas. */
      categorias?: string | null;
      /** Código de grupo de /categorias/catalogo. */
      grupo?: string | null;
      precio_min?: number | null;
      precio_max?: number | null;
      /** Fecha ISO (AAAA-MM-DD). */
      sorteo_desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      sorteo_hasta?: string | null;
      /** Cantidad exacta de boletos. */
      cantidad?: number | null;
      /** Tramo: desde esta cantidad de boletos. */
      cantidad_min?: number | null;
      /** Tramo: hasta esta cantidad de boletos. */
      cantidad_max?: number | null;
      loteria?: string | null;
      /** Busca un premio o un rifador. */
      q?: string | null;
      /** recomendadas: primero tus intereses (con sesión), luego el sorteo más cercano. */
      orden?: 'sorteo_cercano' | 'precio' | 'recientes' | 'mas_vendidas' | 'recomendadas';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CatalogoSalida;
  };
  /** Ficha de la rifa (C2) · C2 · listo */
  'GET /rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: FichaSalida;
  };
  /** Garantías de la rifa con su comprobante (C3) · C3 · listo */
  'GET /rifas/{codigo}/garantias': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: GarantiasSalida;
  };
  /** Modo de operador del entorno (las rifas nuevas nacen con este modo) · A5 · listo */
  'GET /admin/operador/modo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, string>;
  };
  /** Trámites ante el operador (A5) · A5 · listo */
  'GET /admin/operador/tramites': {
    ruta: never;
    consulta: {
      /** UUID. */
      rifa_id?: string | null;
      tipo?: string | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: TramiteSalida[];
  };
  /** Disponibilidad de la rifa: conteos, bloques (en varios niveles) y mis números reservados (C4) · C4 · listo */
  'GET /rifas/{codigo}/numeros': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Inicio del rango para bajar de nivel (con `hasta`) */
      desde?: number | null;
      /** Fin del rango para bajar de nivel (con `desde`) */
      hasta?: number | null;
      /** Números por bloque. Sin él: 100 bloques del rango (mínimo 100 en la rifa entera) */
      tamano_bloque?: number | null;
    };
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: NumerosRifa;
  };
  /** Elegir números libres al azar, sin reservarlos (C4 «Elegir al azar») · C4 · listo */
  'GET /rifas/{codigo}/numeros/azar': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Cuántos números (hasta el máximo por compra) */
      cantidad?: number;
      /** Números que no se deben elegir: 427,428. */
      excluir?: string | null;
    };
    encabezados: never;
    cuerpo: never;
    salida: NumerosAlAzar;
  };
  /** Conteos en vivo, livianos, con ETag: responde 304 si no cambió nada (C2, C4) · C2 · C4 · listo */
  'GET /rifas/{codigo}/conteos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      'If-None-Match'?: string | null;
    };
    cuerpo: never;
    salida: ConteosEnVivo;
  };
  /** Disponibilidad en vivo por Server-Sent Events: «conteos» al conectar y al cambiar (C2, C4) · C2 · C4 · listo */
  'GET /rifas/{codigo}/numeros/eventos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Estado de cada número de un rango, hasta 1.000 por consulta (C4, cuadrícula) · C4 · listo */
  'GET /rifas/{codigo}/numeros/rango': {
    ruta: {
      codigo: string;
    };
    consulta: {
      desde: number;
      hasta: number;
    };
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: NumerosEnRango;
  };
  /** Buscar un número: su estado y hasta 3 cercanos disponibles (C4, buscador) · C4 · listo */
  'GET /rifas/{codigo}/numeros/{numero}': {
    ruta: {
      codigo: string;
      numero: number;
    };
    consulta: never;
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: BusquedaNumero;
  };
  /** Reservar números, con o sin sesión (C4 «Reservar») · C4 · listo */
  'POST /rifas/{codigo}/reservas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudReserva;
    salida: ReservaCreada;
  };
  /** Reserva: tiempo restante, números con su estado actual y resumen de compra (C5, C6, C8) · C5 · C6 · C8 · listo */
  'GET /reservas/{reserva_id}': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DetalleReserva;
  };
  /** Cancelar la reserva y liberar sus números (C6) · C4 · listo */
  'DELETE /reservas/{reserva_id}': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DetalleReserva;
  };
  /** Asociar a mi cuenta la reserva hecha sin sesión (C5 → C6) · C5 · listo */
  'POST /reservas/{reserva_id}/asociacion': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DetalleReserva;
  };
  /** Pagar la reserva: crea el cobro en la pasarela (C6 «Pagar») · C6 · listo */
  'POST /reservas/{reserva_id}/pagos': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudPago;
    salida: PagoIniciado;
  };
  /** Resultado de la compra: boletos emitidos (C7), pago fallido o reserva vencida (C8) · C7 · C8 · listo */
  'GET /reservas/{reserva_id}/resultado': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      /** Token que entregó la reserva hecha sin sesión (C4 → C5). */
      'X-Token-Reserva'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ResultadoCompra;
  };
  /** Mis boletos agrupados por rifa, paginados (C9) · C9 · listo */
  'GET /boletos': {
    ruta: never;
    consulta: {
      estado?: 'todos' | 'por_sortear' | 'sorteados';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: MisBoletos;
  };
  /** Detalle de mi boleto (C10) · C10 · listo */
  'GET /boletos/{boleto_id}': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DetalleBoleto;
  };
  /** Verificador público de boletos, sin cuenta (C15) · C15 · listo */
  'GET /verificador/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Verificacion;
  };
  /** Aviso firmado de la pasarela (idempotente). Único camino para confirmar un pago. · Pasarela · listo */
  'POST /pasarela/notificaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      'x-firma-pasarela'?: string;
    };
    cuerpo: never;
    salida: ResultadoNotificacion;
  };
  /** Estado de un pago (C6, R12) · C6 · R12 · listo */
  'GET /pagos/{referencia}': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: EstadoDePago;
  };
  /** Pasarela simulada: decide el final del pago y envía el aviso firmado (solo local y ensayo) · Ensayo · listo */
  'POST /ensayo/pasarela/{referencia}/resultado': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResultadoSimulado;
    salida: ResultadoNotificacion;
  };
  /** Cerrar las ventas y enviar el reporte previo al sorteo (A6) · A6 · listo */
  'POST /admin/rifas/{codigo}/cierre-ventas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CierreSalida;
  };
  /** Reintentar el envío del reporte previo al operador (A6) · A6 · listo */
  'POST /admin/rifas/{codigo}/reporte-previo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ReporteSalida;
  };
  /** Cola de sorteos (A6) · A6 · listo */
  'GET /admin/sorteos': {
    ruta: never;
    consulta: {
      estado?: ('programado' | 'confirmado') | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_SorteoResumen_;
  };
  /** Calendario del mes: sorteos por día, por confirmar y por capturar (A6) · A6 · listo */
  'GET /admin/sorteos/calendario': {
    ruta: never;
    consulta: {
      mes: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: DiaCalendario[];
  };
  /** Detalle del sorteo: fuentes, comparación y separación de funciones (A6) · A6 · listo */
  'GET /admin/sorteos/{sorteo_id}': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: SorteoDetalle;
  };
  /** Capturar el resultado oficial de una fuente (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/capturas': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCaptura;
    salida: SorteoDetalle;
  };
  /** Confirmar el resultado: ganador o número no vendido (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/confirmacion': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: SorteoDetalle;
  };
  /** Pedir una nueva captura de una fuente; no cuenta para confirmar hasta reemplazarla (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/pedidos-captura': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoNuevaCaptura;
    salida: SorteoDetalle;
  };
  /** Pedir la corrección de un resultado confirmado: aprobación 1 de 2 (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/correccion': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoCorreccion;
    salida: AprobacionSalida;
  };
  /** Dar la segunda aprobación a la corrección del resultado (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/correccion/aprobacion': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AprobacionCorreccion;
    salida: AprobacionSalida;
  };
  /** Rechazar la corrección del resultado: el confirmado se mantiene (A6) · A6 · listo */
  'POST /admin/sorteos/{sorteo_id}/correccion/rechazo': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RechazoCorreccion;
    salida: AprobacionSalida;
  };
  /** Liquidación de una rifa (A6, R17) · A7 · listo */
  'GET /admin/rifas/{codigo}/liquidacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: LiquidacionSalida;
  };
  /** Calcular la liquidación de una rifa sorteada (A6, R17) · A7 · R17 · listo */
  'POST /admin/rifas/{codigo}/liquidacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: LiquidacionSalida;
  };
  /** Liquidación de mi rifa (R17) · R17 · listo */
  'GET /rifador/rifas/{codigo}/liquidacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: LiquidacionSalida;
  };
  /** Resultado del sorteo de una rifa (C11). Con sesión, incluye tus números. · C11 · listo */
  'GET /rifas/{codigo}/resultado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ResultadoPublico;
  };
  /** Quién hizo qué y cuándo (A10, A12) · A10 · A12 · listo */
  'GET /admin/bitacora': {
    ruta: never;
    consulta: {
      entidad?: string | null;
      entidad_id?: string | null;
      /** UUID. */
      actor_id?: string | null;
      /** Fecha y hora ISO 8601. */
      desde?: string | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: EventoSalida[];
  };
  /** Comprueba la cadena de huellas de la bitácora · A10 · A12 · listo */
  'GET /admin/bitacora/integridad': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Bitácora paginada con filtros, nombres y código de rifa (A10, A12) · A10 · A12 · listo */
  'GET /admin/bitacora/eventos': {
    ruta: never;
    consulta: {
      /** Fecha y hora ISO 8601. */
      desde?: string | null;
      /** Fecha y hora ISO 8601. */
      hasta?: string | null;
      entidad?: string | null;
      entidad_id?: string | null;
      /** UUID. */
      actor_id?: string | null;
      rifa_codigo?: string | null;
      /** Nombre, usuario del panel, correo o «sistema» */
      quien?: string | null;
      /** Acción exacta o prefijo: «rifa» trae «rifa.*» */
      accion?: string | null;
      /** Texto libre en acción, entidad y datos. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_EventoPanel_;
  };
  /** Un registro de la bitácora (A10) · A10 · A12 · listo */
  'GET /admin/bitacora/eventos/{evento_id}': {
    ruta: {
      evento_id: number;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: EventoDetalle;
  };
  /** Exportar la bitácora en CSV (o PDF si soporte_control está activo); deja «bitacora.exportada» (A10, A12) · A10 · A12 · listo */
  'POST /admin/bitacora/exportaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__auditoria__rutas__PedidoExportacion;
    salida: null;
  };
  /** Motivos estructurados de cada lista del panel (COMUN §8.2: A3, A4, A6, A7, A11…) · Panel · listo */
  'GET /admin/motivos': {
    ruta: never;
    consulta: {
      lista?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: MotivoSalida[];
  };
  /** Acciones que se piden con doble aprobación y sus permisos · Panel · listo */
  'GET /admin/aprobaciones/acciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AccionSalida[];
  };
  /** Pedidos de doble aprobación, del más reciente al más antiguo · Panel · listo */
  'GET /admin/aprobaciones': {
    ruta: never;
    consulta: {
      /** pendiente | aprobada | rechazada | cancelada | todas. */
      estado?: string | null;
      accion?: string | null;
      objeto_tipo?: string | null;
      objeto_id?: string | null;
      rifa_codigo?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_AprobacionSalida_;
  };
  /** Pedir un cambio con doble aprobación: primera aprobación (A4, A6, A7, A11, A15) · Panel · listo */
  'POST /admin/aprobaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoAprobacion;
    salida: AprobacionSalida;
  };
  /** Detalle de un pedido · Panel · listo */
  'GET /admin/aprobaciones/{ident}': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AprobacionSalida;
  };
  /** Segunda aprobación: ejecuta el cambio (otra persona, con permiso de aprobar) · Panel · listo */
  'POST /admin/aprobaciones/{ident}/aprobacion': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SegundaAprobacion | null;
    salida: AprobacionSalida;
  };
  /** Rechazar un pedido con motivo (otra persona, con permiso de aprobar) · Panel · listo */
  'POST /admin/aprobaciones/{ident}/rechazo': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RechazoAprobacion;
    salida: AprobacionSalida;
  };
  /** Retirar un pedido pendiente (solo quien lo pidió) · Panel · listo */
  'POST /admin/aprobaciones/{ident}/cancelacion': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AprobacionSalida;
  };
  /** Subir un archivo (R2, R3, R5, R7, R10, R11, R19, C13, C21, A6) · R2 · R5 · R7 · R10 · R11 · R19 · C13 · C21 · listo */
  'POST /archivos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ArchivoSalida;
  };
  /** Metadatos de un archivo (dueño o panel) · Todas · listo */
  'GET /archivos/{referencia}': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ArchivoSalida;
  };
  /** Borrar un archivo propio que no esté en uso · R7 · R10 · C21 · listo */
  'DELETE /archivos/{referencia}': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Descargar el contenido de un archivo (dueño o panel) · Todas · listo */
  'GET /archivos/{referencia}/contenido': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Buscar municipios (DANE) · C5 · listo */
  'GET /municipios': {
    ruta: never;
    consulta: {
      /** Nombre o parte (sin importar tildes) o código. */
      q?: string | null;
      /** Código DANE del departamento. */
      departamento?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: never;
    cuerpo: never;
    salida: Pagina_MunicipioSalida_;
  };
  /** Departamentos (DANE) · C5 · listo */
  'GET /municipios/departamentos': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: DepartamentoSalida[];
  };
  /** Municipio y departamento de una latitud y longitud (sin servicios externos) · C5 · listo */
  'GET /municipios/ubicacion': {
    ruta: never;
    consulta: {
      latitud: number;
      longitud: number;
    };
    encabezados: never;
    cuerpo: never;
    salida: UbicacionSalida;
  };
  /** Un municipio por código · C5 · listo */
  'GET /municipios/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: MunicipioSalida;
  };
  /** Mi registro de jugador · C5 · listo */
  'GET /cuenta/jugador': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RegistroJugador;
  };
  /** Guardar y confirmar mis datos · C5 · listo */
  'PUT /cuenta/jugador': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DatosJugadorEntrada;
    salida: RegistroJugador;
  };
  /** Leer el documento: devuelve los campos con su confianza y fuente (no guarda nada como dato) · C5 · listo */
  'POST /cuenta/jugador/lecturas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: FotosDocumento;
    salida: LecturaSalida;
  };
  /** «Mis datos siguen iguales»: renueva la confirmación de los 12 meses · C5 · listo */
  'POST /cuenta/jugador/confirmacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RegistroJugador;
  };
  /** Mis premios por reclamar o entregados (C12) · C12 · listo */
  'GET /premios': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** Premio con sus tres pasos, plazo y entrega (C12–C14) · C12 · listo */
  'GET /premios/{boleto_id}': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Enviar la verificación de identidad del ganador (C13) · C13 · listo */
  'POST /premios/{boleto_id}/verificacion': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: EnvioVerificacion;
    salida: Record<string, unknown>;
  };
  /** Aceptar la propuesta de entrega del rifador (C14) · C14 · listo */
  'POST /premios/{boleto_id}/entrega/aceptacion': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Aceptacion;
    salida: Record<string, unknown>;
  };
  /** Proponer otra fecha y franja (C14) · C14 · listo */
  'POST /premios/{boleto_id}/entrega/contrapropuesta': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Contrapropuesta;
    salida: Record<string, unknown>;
  };
  /** Generar un código de verificación nuevo; se muestra una sola vez (C12, A-18) · C12 · listo */
  'POST /premios/{boleto_id}/codigo': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Subir la declaración jurada firmada (C14) · C14 · listo */
  'PUT /premios/{boleto_id}/declaracion': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Declaracion;
    salida: Record<string, unknown>;
  };
  /** Confirmar que recibió el premio (C14, irreversible) · C14 · listo */
  'POST /premios/{boleto_id}/recibido': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Recibido;
    salida: Record<string, unknown>;
  };
  /** Entrega del premio (R16) · R16 · listo */
  'GET /rifador/rifas/{codigo}/entrega': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Proponer fecha, hora y lugar (R16) · R16 · listo */
  'POST /rifador/rifas/{codigo}/entrega/propuesta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Propuesta;
    salida: Record<string, unknown>;
  };
  /** Aceptar la contrapropuesta del ganador (R16) · R16 · listo */
  'POST /rifador/rifas/{codigo}/entrega/aceptacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Registrar la entrega con el acta (R16) · R16 · listo */
  'POST /rifador/rifas/{codigo}/entrega/acta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ActaEntrada;
    salida: Record<string, unknown>;
  };
  /** Subir la declaración del ganador firmada en papel (R16) · R16 · listo */
  'PUT /rifador/rifas/{codigo}/entrega/declaracion-ganador': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Declaracion;
    salida: Record<string, unknown>;
  };
  /** Desembolso: línea, estado y comprobante (R17) · R17 · listo */
  'GET /rifador/rifas/{codigo}/desembolso': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Cola de entregas (A8) · A8 · listo */
  'GET /admin/entregas': {
    ruta: never;
    consulta: {
      pestana?: 'pendientes' | 'cerradas' | 'todas';
      vencidas?: boolean;
      q?: string | null;
      loteria?: string | null;
      rifador?: string | null;
      estado_premio?: ('pendiente_por_reclamar' | 'prescrito' | 'entregado') | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Reporte «Premios por tiquete»: Pagado, Por pagar o Prescrito (A8, RQ-269) · A8 · listo */
  'GET /admin/entregas/reporte-premios': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle de la entrega de una rifa (A8) · A8 · listo */
  'GET /admin/entregas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Cerrar la entrega (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/cierre': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Cierre;
    salida: Record<string, unknown>;
  };
  /** Pedir corrección del acta (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/correccion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Abrir caso de incumplimiento (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/incumplimiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Pausar la entrega por fraude o corrección (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/pausa': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Pausa;
    salida: Record<string, unknown>;
  };
  /** Reanudar la entrega (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/reanudacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Pausa;
    salida: Record<string, unknown>;
  };
  /** Decidir la revisión manual del ganador (C13) · C13 · listo */
  'POST /admin/entregas/{codigo}/verificacion/decision': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__dinero_entrega__rutas__DecisionVerificacion;
    salida: Record<string, unknown>;
  };
  /** Estado de la regla «ganador no vendido» (A6) · A6 · listo */
  'GET /admin/rifas/{codigo}/ganador-no-vendido': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Decidir qué pasa si el ganador no se vendió (A6) · A6 · listo */
  'POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResolucionNoVendido;
    salida: Record<string, unknown>;
  };
  /** Encabezado de finanzas: pendientes, corte y conteos (A7) · A7 · listo */
  'GET /admin/finanzas/resumen': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Desembolsos por segmento (A7) · A7 · listo */
  'GET /admin/finanzas/desembolsos': {
    ruta: never;
    consulta: {
      segmento?: 'abiertos' | 'por_aprobar' | 'retenidos' | 'pagados';
      mas_del_umbral?: boolean;
      loteria?: string | null;
      rifador?: string | null;
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle del desembolso de una rifa (A7) · A7 · listo */
  'GET /admin/finanzas/desembolsos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir el desembolso (A7) · A7 · listo */
  'POST /admin/finanzas/desembolsos/{codigo}/solicitud': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aprobar el desembolso: 1 de 1, 1 de 2 o 2 de 2 (A7) · A7 · listo */
  'POST /admin/finanzas/desembolsos/{codigo}/aprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AprobacionDinero;
    salida: Record<string, unknown>;
  };
  /** Retener el desembolso (A7) · A7 · listo */
  'POST /admin/finanzas/desembolsos/{codigo}/retencion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Liberar el desembolso (A7, «Deshacer») · A7 · listo */
  'DELETE /admin/finanzas/desembolsos/{codigo}/retencion': {
    ruta: {
      codigo: string;
    };
    consulta: {
      motivo_codigo: string;
      motivo_detalle?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Leer el corte de la pasarela (A7) · A7 · listo */
  'POST /admin/finanzas/cortes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LecturaCorte;
    salida: Record<string, unknown>;
  };
  /** Conciliación por rifa (A7) · A7 · listo */
  'GET /admin/finanzas/conciliacion': {
    ruta: never;
    consulta: {
      estado?: ('con_diferencia' | 'conciliado') | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Conciliación de una rifa con sus partidas (A7) · A7 · listo */
  'GET /admin/finanzas/conciliacion/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Resolver una partida: explicacion, devolucion, anulacion o caso (A7) · A7 · listo */
  'POST /admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}': {
    ruta: {
      codigo: string;
      partida: string;
      accion: 'explicacion' | 'devolucion' | 'anulacion' | 'caso';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Conciliar la rifa (A7) · A7 · listo */
  'POST /admin/finanzas/conciliacion/{codigo}/cierre': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Devoluciones (A7) · A7 · listo */
  'GET /admin/finanzas/devoluciones': {
    ruta: never;
    consulta: {
      /** abiertas | todas | por_aprobar | aprobacion_1 | en_pago | devuelta | fallida | anulada | retenida. */
      estado?: string | null;
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir una devolución (A7) · A7 · listo */
  'POST /admin/finanzas/devoluciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoDevolucion;
    salida: Record<string, unknown>;
  };
  /** Detalle de una devolución (A7) · A7 · listo */
  'GET /admin/finanzas/devoluciones/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aprobar la devolución: 1 de 2 o 2 de 2 (A7) · A7 · listo */
  'POST /admin/finanzas/devoluciones/{codigo}/aprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AprobacionDinero;
    salida: Record<string, unknown>;
  };
  /** Retener una devolución (A7) · A7 · listo */
  'POST /admin/finanzas/devoluciones/{codigo}/retencion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Liberar una devolución (A7) · A7 · listo */
  'DELETE /admin/finanzas/devoluciones/{codigo}/retencion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Reintentar una devolución que falló (A7) · A7 · listo */
  'POST /admin/finanzas/devoluciones/{codigo}/reintento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Contracargos (A7) · A7 · listo */
  'GET /admin/finanzas/contracargos': {
    ruta: never;
    consulta: {
      /** abiertos | todos | por_responder | respondido | aceptado | ganado | perdido. */
      estado?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle de un contracargo (A7) · A7 · listo */
  'GET /admin/finanzas/contracargos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Responder con evidencia (A7) · A7 · listo */
  'POST /admin/finanzas/contracargos/{codigo}/respuesta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RespuestaContracargo;
    salida: Record<string, unknown>;
  };
  /** Aceptar el contracargo y anular el boleto (A7) · A7 · listo */
  'POST /admin/finanzas/contracargos/{codigo}/aceptacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Motivo;
    salida: Record<string, unknown>;
  };
  /** Saldos del libro y si cuadra (A7, A12) · A7 · listo */
  'GET /admin/finanzas/libro': {
    ruta: never;
    consulta: {
      rifa?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aviso firmado del banco: resultado de una transferencia (idempotente) · Avisos · listo */
  'POST /dinero/avisos/banco': {
    ruta: never;
    consulta: never;
    encabezados: {
      'x-firma'?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aviso firmado de la pasarela: devoluciones y contracargos (idempotente) · Avisos · listo */
  'POST /dinero/avisos/pasarela': {
    ruta: never;
    consulta: never;
    encabezados: {
      'x-firma'?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Banco simulado: resultado de la transferencia de un desembolso · Ensayo · listo */
  'POST /ensayo/banco/{codigo}/resultado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResultadoBanco;
    salida: Record<string, unknown>;
  };
  /** Pasarela simulada: resultado de cada pago de una devolución · Ensayo · listo */
  'POST /ensayo/pasarela/devoluciones/{codigo}/resultado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResultadoDevolucion;
    salida: Record<string, unknown>;
  };
  /** Pasarela simulada: llega un contracargo · Ensayo · listo */
  'POST /ensayo/pasarela/contracargos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ContracargoSimulado;
    salida: Record<string, unknown>;
  };
  /** Pasarela simulada: el banco decide el contracargo · Ensayo · listo */
  'POST /ensayo/pasarela/contracargos/{codigo}/resultado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResolucionContracargo;
    salida: Record<string, unknown>;
  };
  /** Pasarela simulada: arma el corte del día (con cobros duplicados si se piden) · Ensayo · listo */
  'POST /ensayo/pasarela/corte': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CorteSimulado;
    salida: Record<string, unknown>;
  };
  /** Texto vigente de la autorización de datos (borrador pendiente de abogado) · Piloto · listo */
  'GET /piloto/consentimiento': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Consentimiento;
  };
  /** Aceptar la autorización antes de pedir el código (misma respuesta para cualquier correo) · Piloto · listo */
  'POST /piloto/consentimientos': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: AceptarConsentimiento;
    salida: ConsentimientoRegistrado;
  };
  /** Qué autorizaciones de datos diste, cuándo y por qué canal · Piloto · listo */
  'GET /cuenta/consentimientos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ConsentimientoDeCuenta[];
  };
  /** Retirar la autorización: no recibes más correos y se cierran tus sesiones · Piloto · listo */
  'POST /cuenta/consentimientos/retiro': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Retiro;
  };
  /** Lista de invitados del piloto cerrado · A11 · listo */
  'GET /admin/piloto/invitados': {
    ruta: never;
    consulta: {
      /** true: incluye a quienes se retiró. */
      retirados?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Invitado[];
  };
  /** Invitar un correo al piloto (queda en la bitácora) · A11 · listo */
  'POST /admin/piloto/invitados': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevoInvitado;
    salida: Invitado;
  };
  /** Retirar a alguien del piloto: sin códigos ni avisos, y se cierran sus sesiones · A11 · listo */
  'POST /admin/piloto/invitados/retiro': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CorreoPedido;
    salida: Invitado;
  };
  /** Correos de hoy frente al tope diario (sin destinos ni contenidos) · A11 · listo */
  'GET /admin/piloto/envios': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ResumenEnvios;
  };
  /** Autorizaciones de datos de un correo (para atender una consulta del titular) · A11 · listo */
  'POST /admin/piloto/consentimientos/consulta': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CorreoPedido;
    salida: ConsentimientoDeCuenta[];
  };
  /** Tipos de reclamo y plazo de respuesta (C16) · C16 · listo */
  'GET /cuenta/reclamos/tipos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mis reclamos (C16) · C16 · listo */
  'GET /cuenta/reclamos': {
    ruta: never;
    consulta: {
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_dict_str__Any__;
  };
  /** Abrir un reclamo (C16) · C16 · listo */
  'POST /cuenta/reclamos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ReclamoNuevo;
    salida: Record<string, unknown>;
  };
  /** Detalle de un reclamo con sus respuestas (C16) · C16 · listo */
  'GET /cuenta/reclamos/{numero}': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Agregar información a un reclamo (C16) · C16 · listo */
  'POST /cuenta/reclamos/{numero}/mensajes': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MensajeApp;
    salida: Record<string, unknown>;
  };
  /** Cerrar mi reclamo (C16) · C16 · listo */
  'POST /cuenta/reclamos/{numero}/cierre': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Tipos de caso de soporte y plazo de respuesta (R18) · R18 · listo */
  'GET /rifador/soporte/tipos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mis caso de soportes (R18) · R18 · listo */
  'GET /rifador/soporte': {
    ruta: never;
    consulta: {
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_dict_str__Any__;
  };
  /** Abrir un caso de soporte (R18) · R18 · listo */
  'POST /rifador/soporte': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ReclamoNuevo;
    salida: Record<string, unknown>;
  };
  /** Detalle de un caso de soporte con sus respuestas (R18) · R18 · listo */
  'GET /rifador/soporte/{numero}': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Agregar información a un caso de soporte (R18) · R18 · listo */
  'POST /rifador/soporte/{numero}/mensajes': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MensajeApp;
    salida: Record<string, unknown>;
  };
  /** Cerrar mi caso de soporte (R18) · R18 · listo */
  'POST /rifador/soporte/{numero}/cierre': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Conteos de A9: casos, alertas, bloqueos en chats y asignados a mí · A9 · listo */
  'GET /admin/casos/resumen': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Cola de A9 por pestaña (soporte, alertas, chats) · A9 · listo */
  'GET /admin/casos': {
    ruta: never;
    consulta: {
      pestana?: string;
      segmento?: string;
      mios?: boolean;
      rifa?: string | null;
      responsable?: string | null;
      /** Caso, usuario o rifa. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_dict_str__Any__;
  };
  /** Abrir un caso desde el panel (motivo de la lista abrir_caso) · A9 · listo */
  'POST /admin/casos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CasoPanelNuevo;
    salida: Record<string, unknown>;
  };
  /** Detalle de un caso o una alerta (A9) · A9 · listo */
  'GET /admin/casos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Tomar o reasignar un caso o una alerta (A9) · A9 · listo */
  'POST /admin/casos/{codigo}/asignacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Asignacion;
    salida: Record<string, unknown>;
  };
  /** Responder al usuario o dejar una nota interna (A9) · A9 · listo */
  'POST /admin/casos/{codigo}/mensajes': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MensajePanel;
    salida: Record<string, unknown>;
  };
  /** Escalar un caso o una alerta a otra área, con motivo (A9) · A9 · listo */
  'POST /admin/casos/{codigo}/escalamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Escalamiento;
    salida: Record<string, unknown>;
  };
  /** Resolver un caso de soporte o cerrarlo sin acción (A9) · A9 · listo */
  'POST /admin/casos/{codigo}/resolucion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Resolucion;
    salida: Record<string, unknown>;
  };
  /** Decidir una alerta: descartar, bloquear cuentas o escalar; en chats, mantener o levantar el bloqueo (A9) · A9 · listo */
  'POST /admin/casos/{codigo}/decision': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Decision;
    salida: Record<string, unknown>;
  };
  /** Correr las reglas de fraude ahora (solo abren alertas; no bloquean) · A9 · listo */
  'POST /admin/fraude/evaluaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Cuentas bloqueadas (A9) · A9 · listo */
  'GET /admin/bloqueos': {
    ruta: never;
    consulta: {
      estado?: string;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_dict_str__Any__;
  };
  /** Bloquear una cuenta, con motivo (A9) · A9 · listo */
  'POST /admin/usuarios/{codigo}/bloqueo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: BloqueoCuenta;
    salida: Record<string, unknown>;
  };
  /** Levantar el bloqueo de una cuenta, con motivo (A9) · A9 · listo */
  'POST /admin/usuarios/{codigo}/bloqueo/levantamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: BloqueoCuenta;
    salida: Record<string, unknown>;
  };
  /** Todo A11: loterías, porcentajes y límites, tamaños, categorías, matriz y equipo · A11 · listo */
  'GET /admin/configuracion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir un cambio de configuración: queda pendiente de la segunda aprobación de otra persona (A11) · A11 · listo */
  'POST /admin/configuracion/cambios': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CambioConfiguracion;
    salida: Record<string, unknown>;
  };
  /** Quién cambió qué en A11 · A11 · listo */
  'GET /admin/configuracion/historial': {
    ruta: never;
    consulta: {
      seccion?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_dict_str__Any__;
  };
  /** Encabezado de A12: datos al, rifas autorizadas, ventas y derechos pagados · A12 · listo */
  'GET /fiscalizacion/resumen': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Rifas radicadas, con autorización, lotería, sorteo, boletos, valor y estado (A12) · A12 · listo */
  'GET /fiscalizacion/rifas': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
      loteria?: string | null;
      estado?: string | null;
      /** Código US-… o parte del nombre. */
      rifador?: string | null;
      /** Id, rifa o número de autorización. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Ventas por rifa: vendidos, recaudado, pasarela y diferencia, con totales de la página (A12) · A12 · listo */
  'GET /fiscalizacion/ventas': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
      loteria?: string | null;
      estado?: string | null;
      /** Código US-… o parte del nombre. */
      rifador?: string | null;
      /** Id, rifa o número de autorización. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Resultados: premio mayor, cifras, boleto ganador y fuentes (A12) · A12 · listo */
  'GET /fiscalizacion/resultados': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
      loteria?: string | null;
      estado?: string | null;
      /** Código US-… o parte del nombre. */
      rifador?: string | null;
      /** Id, rifa o número de autorización. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Derechos de explotación: total emitido, derechos, pago y comprobante, con totales (A12) · A12 · listo */
  'GET /fiscalizacion/derechos': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
      loteria?: string | null;
      estado?: string | null;
      /** Código US-… o parte del nombre. */
      rifador?: string | null;
      /** Id, rifa o número de autorización. */
      q?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Ficha completa de una rifa: datos legales, ventas, resultado, derechos (A12) · A12 · listo */
  'GET /fiscalizacion/rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Acta del resultado en PDF (A12 · ver comprobante); deja «Consultó» en la bitácora · A12 · listo */
  'GET /fiscalizacion/rifas/{codigo}/acta.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Exportaciones hechas: quién, cuándo, qué y su huella (A12) · A12 · listo */
  'GET /fiscalizacion/exportaciones': {
    ruta: never;
    consulta: {
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Exportar un reporte (rifas, ventas, resultados, derechos, bitácora o ficha) en PDF o CSV (A12, A10) · A12 · listo */
  'POST /fiscalizacion/exportaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__soporte_control__esquemas__PedidoExportacion;
    salida: null;
  };
  /** Feed de videos «Para ti» o «Siguiendo» (C17), por cursor · C17 · listo */
  'GET /descubrir': {
    ruta: never;
    consulta: {
      pestana?: 'para_ti' | 'siguiendo';
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Opciones de intereses y las elegidas (C18; se guardan con PATCH /usuarios/yo) · C18 · listo */
  'GET /descubrir/intereses': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Un video público (C17) · C17 · listo */
  'GET /videos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Archivo del video (admite Range). Público si el video es visible; el dueño y el panel siempre · C17 · listo */
  'GET /videos/{codigo}/contenido': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      Range?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Portada del video · C17 · listo */
  'GET /videos/{codigo}/portada': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Registrar que vi el video (idempotente) · C17 · listo */
  'POST /videos/{codigo}/vistas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoVista | null;
    salida: Record<string, unknown>;
  };
  /** Guardar el video (idempotente) · C17 · listo */
  'PUT /videos/{codigo}/guardado': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Quitar de guardados (idempotente) · C17 · listo */
  'DELETE /videos/{codigo}/guardado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Contar un compartido y obtener el texto y el enlace · C17 · listo */
  'POST /videos/{codigo}/compartidos': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** «No me interesa»: sale de mi feed (idempotente) · C17 · listo */
  'PUT /videos/{codigo}/no-me-interesa': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mis videos guardados (por cursor) · C17 · listo */
  'GET /cuenta/guardados': {
    ruta: never;
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Perfil del rifador (C19): R19 + seguidores, insignia y estado · C19 · listo */
  'GET /rifadores/{codigo}/perfil': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Rifas activas o pasadas del rifador (C19), por cursor · C19 · listo */
  'GET /rifadores/{codigo}/rifas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      tipo?: 'activas' | 'pasadas';
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Videos publicados del rifador (C19), por cursor · C19 · listo */
  'GET /rifadores/{codigo}/videos': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Premios entregados con evidencia (C19), por cursor · C19 · listo */
  'GET /rifadores/{codigo}/entregas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mi perfil (C21) · C21 · listo */
  'GET /cuenta/perfil-social': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Editar alias y foto (C21). La ciudad va por PATCH /usuarios/yo · C21 · listo */
  'PATCH /cuenta/perfil-social': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPerfil;
    salida: Record<string, unknown>;
  };
  /** «Ver cómo te ven» (C21 → C22) · C21 · listo */
  'GET /cuenta/perfil-social/vista-publica': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Perfil de otro comprador: solo lo que decidió mostrar (C22) · C22 · listo */
  'GET /compradores/{alias}': {
    ruta: {
      alias: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Foto de perfil (si es visible) · C21 · listo */
  'GET /perfiles/{codigo}/foto': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Mi privacidad (C23) · C23 · listo */
  'GET /cuenta/privacidad': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Guardar mi privacidad (C23) · C23 · listo */
  'PUT /cuenta/privacidad': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPrivacidad;
    salida: Record<string, unknown>;
  };
  /** Personas que bloqueé (C23), por cursor · C23 · listo */
  'GET /cuenta/bloqueos': {
    ruta: never;
    consulta: {
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Bloquear a alguien (idempotente; corta los seguimientos; no se le avisa) · C23 · listo */
  'PUT /bloqueos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Desbloquear (inmediato, idempotente) · C23 · listo */
  'DELETE /bloqueos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Seguir a un rifador o a un comprador (idempotente) · C19 · listo */
  'PUT /seguimientos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Dejar de seguir (idempotente) · C19 · listo */
  'DELETE /seguimientos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Quién me sigue (solo el dueño ve la lista), por cursor · C21 · listo */
  'GET /usuarios/{codigo}/seguidores': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** A quién sigue (si lo muestra), por cursor · C21 · listo */
  'GET /usuarios/{codigo}/seguidos': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Preguntas públicas de la rifa (C20), por cursor · C20 · listo */
  'GET /rifas/{codigo}/preguntas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      filtro?: 'recientes' | 'respondidas' | 'sin_responder';
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Preguntar en una rifa en venta (C20) · C20 · listo */
  'POST /rifas/{codigo}/preguntas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPregunta;
    salida: Record<string, unknown>;
  };
  /** Reglas de contenido, límites y mis rifas en venta (R20) · R20 · listo */
  'GET /rifador/videos/reglas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Revisión previa automática, sin guardar (R20) · R20 · listo */
  'POST /rifador/videos/revision-previa': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoMedidas;
    salida: Record<string, unknown>;
  };
  /** Mis videos con estado, motivo y cifras (R21), por cursor · R21 · listo */
  'GET /rifador/videos': {
    ruta: never;
    consulta: {
      estado?: ('en_revision' | 'publicado' | 'rechazado' | 'retirado') | null;
      /** Código de una de mis rifas. */
      rifa?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Enviar un video a revisión (R20) · R20 · listo */
  'POST /rifador/videos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoVideo;
    salida: Record<string, unknown>;
  };
  /** Detalle de mi video (R21) · R21 · listo */
  'GET /rifador/videos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Retirar mi video o cancelar el envío (R21) · R21 · listo */
  'POST /rifador/videos/{codigo}/retiro': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Preguntas de mis rifas: pendientes o respondidas (R26), por cursor · R26 · listo */
  'GET /rifador/preguntas': {
    ruta: never;
    consulta: {
      estado?: 'pendientes' | 'respondidas';
      /** Código de una de mis rifas. */
      rifa?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Publicar o editar mi respuesta (R26) · R26 · listo */
  'PUT /rifador/preguntas/{codigo}/respuesta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoRespuesta;
    salida: Record<string, unknown>;
  };
  /** Ocultar una pregunta de mi rifa (R26; queda registrado) · R26 · listo */
  'POST /rifador/preguntas/{codigo}/ocultamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoOcultar | null;
    salida: Record<string, unknown>;
  };
  /** Cola de moderación de videos (A13): riesgo alto primero, por cursor · A13 · listo */
  'GET /admin/videos': {
    ruta: never;
    consulta: {
      pestana?: 'por_revisar' | 'aprobados' | 'rechazados' | 'todos';
      riesgo?: ('alto' | 'medio' | 'bajo') | null;
      /** autorizacion | rifa_en_venta | sin_promesas | sin_escasez_falsa | fecha_y_precio. */
      chequeo?: string | null;
      /** Código del rifador (US-…) */
      rifador?: string | null;
      /** Buscar video, rifa o rifador. */
      q?: string | null;
      /** Cursor opaco que devolvió la página anterior. */
      cursor?: string | null;
      /** Elementos por página (máximo 50) */
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle de un video para moderar (A13) · A13 · listo */
  'GET /admin/videos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Tomar el video para revisarlo (A13) · A13 · listo */
  'POST /admin/videos/{codigo}/toma': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Soltar el video (A13) · A13 · listo */
  'DELETE /admin/videos/{codigo}/toma': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aprobar y publicar (A13) · A13 · listo */
  'POST /admin/videos/{codigo}/aprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoAprobar | null;
    salida: Record<string, unknown>;
  };
  /** Deshacer la aprobación (A13, 10 segundos) · A13 · listo */
  'POST /admin/videos/{codigo}/aprobacion/deshacer': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Rechazar con motivo y nota para el rifador (A13) · A13 · listo */
  'POST /admin/videos/{codigo}/rechazo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoRechazo;
    salida: Record<string, unknown>;
  };
  /** Retirar un video publicado por moderación · A13 · listo */
  'POST /admin/videos/{codigo}/retiro': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoMotivo;
    salida: Record<string, unknown>;
  };
  /** Territorio autorizado de una rifa · A13 · listo */
  'GET /admin/rifas/{codigo}/territorio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Registrar el territorio autorizado de una rifa · A13 · listo */
  'PUT /admin/rifas/{codigo}/territorio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoTerritorio;
    salida: Record<string, unknown>;
  };
  /** Ocultar una pregunta por moderación · A14 · listo */
  'POST /admin/preguntas/{codigo}/ocultamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoMotivo;
    salida: Record<string, unknown>;
  };
  /** Volver a mostrar una pregunta · A14 · listo */
  'DELETE /admin/preguntas/{codigo}/ocultamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
}

export type ClaveOperacion = keyof Operaciones;

export interface InfoOperacion {
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  ruta: string;
  operacion: string;
  estado: EstadoOperacion;
  /** Códigos HTTP de éxito. */
  exitos: readonly number[];
  /** Si el cuerpo es obligatorio. */
  cuerpoRequerido: boolean;
}

/** Tabla de operaciones en tiempo de ejecución. */
export const OPERACIONES: { readonly [K in ClaveOperacion]: InfoOperacion } = {
  'GET /salud': { metodo: 'GET', ruta: '/salud', operacion: 'salud_salud_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /entorno': { metodo: 'GET', ruta: '/entorno', operacion: 'entorno_entorno_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /parametros': { metodo: 'GET', ruta: '/parametros', operacion: 'parametros_parametros_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /tamanos-rifa': { metodo: 'GET', ruta: '/tamanos-rifa', operacion: 'tamanos_rifa_tamanos_rifa_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /loterias': { metodo: 'GET', ruta: '/loterias', operacion: 'loterias_loterias_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /loterias/{codigo}/fechas': { metodo: 'GET', ruta: '/loterias/{codigo}/fechas', operacion: 'fechas_loterias__codigo__fechas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /categorias': { metodo: 'GET', ruta: '/categorias', operacion: 'categorias_categorias_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /categorias/catalogo': { metodo: 'GET', ruta: '/categorias/catalogo', operacion: 'catalogo_categorias_categorias_catalogo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /calendario/festivos': { metodo: 'GET', ruta: '/calendario/festivos', operacion: 'festivos_calendario_festivos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /ensayo/reloj': { metodo: 'GET', ruta: '/ensayo/reloj', operacion: 'ver_reloj_ensayo_reloj_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /ensayo/reloj': { metodo: 'PUT', ruta: '/ensayo/reloj', operacion: 'ajustar_reloj_ensayo_reloj_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /ensayo/buzon': { metodo: 'GET', ruta: '/ensayo/buzon', operacion: 'buzon_ensayo_buzon_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/permisos': { metodo: 'GET', ruta: '/admin/permisos', operacion: 'matriz_permisos_admin_permisos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/equipo': { metodo: 'GET', ruta: '/admin/equipo', operacion: 'equipo_admin_equipo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/pendientes': { metodo: 'GET', ruta: '/admin/pendientes', operacion: 'pendientes_admin_pendientes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /acceso/codigos': { metodo: 'POST', ruta: '/acceso/codigos', operacion: 'enviar_codigo_acceso_codigos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /acceso/sesiones': { metodo: 'POST', ruta: '/acceso/sesiones', operacion: 'ingresar_acceso_sesiones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'DELETE /acceso/sesiones/actual': { metodo: 'DELETE', ruta: '/acceso/sesiones/actual', operacion: 'cerrar_acceso_sesiones_actual_delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /usuarios/yo': { metodo: 'GET', ruta: '/usuarios/yo', operacion: 'yo_usuarios_yo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /usuarios/yo': { metodo: 'PATCH', ruta: '/usuarios/yo', operacion: 'actualizar_cuenta_usuarios_yo_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /usuarios/yo': { metodo: 'DELETE', ruta: '/usuarios/yo', operacion: 'eliminar_cuenta_usuarios_yo_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /usuarios/yo/datos': { metodo: 'PUT', ruta: '/usuarios/yo/datos', operacion: 'completar_datos_usuarios_yo_datos_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /acceso/panel/ingreso': { metodo: 'POST', ruta: '/acceso/panel/ingreso', operacion: 'ingreso_panel_acceso_panel_ingreso_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /acceso/panel/segundo-factor': { metodo: 'POST', ruta: '/acceso/panel/segundo-factor', operacion: 'segundo_factor_acceso_panel_segundo_factor_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /usuarios/yo/cuenta': { metodo: 'GET', ruta: '/usuarios/yo/cuenta', operacion: 'ver_cuenta_usuarios_yo_cuenta_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /usuarios/yo/contacto': { metodo: 'POST', ruta: '/usuarios/yo/contacto', operacion: 'pedir_cambio_contacto_usuarios_yo_contacto_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /usuarios/yo/contacto/confirmacion': { metodo: 'POST', ruta: '/usuarios/yo/contacto/confirmacion', operacion: 'confirmar_cambio_contacto_usuarios_yo_contacto_confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /usuarios/yo/notificaciones': { metodo: 'GET', ruta: '/usuarios/yo/notificaciones', operacion: 'ver_notificaciones_usuarios_yo_notificaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /usuarios/yo/notificaciones': { metodo: 'PUT', ruta: '/usuarios/yo/notificaciones', operacion: 'guardar_notificaciones_usuarios_yo_notificaciones_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /usuarios/yo/dispositivos': { metodo: 'POST', ruta: '/usuarios/yo/dispositivos', operacion: 'registrar_dispositivo_usuarios_yo_dispositivos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'DELETE /usuarios/yo/dispositivos/{token}': { metodo: 'DELETE', ruta: '/usuarios/yo/dispositivos/{token}', operacion: 'quitar_dispositivo_usuarios_yo_dispositivos__token__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /rifador/registro': { metodo: 'POST', ruta: '/rifador/registro', operacion: 'registrar_rifador_registro_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/perfil': { metodo: 'GET', ruta: '/rifador/perfil', operacion: 'mi_perfil_rifador_perfil_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/verificacion': { metodo: 'GET', ruta: '/rifador/verificacion', operacion: 'estado_verificacion_rifador_verificacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/verificacion': { metodo: 'POST', ruta: '/rifador/verificacion', operacion: 'enviar_verificacion_rifador_verificacion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/cuenta-bancaria': { metodo: 'GET', ruta: '/rifador/cuenta-bancaria', operacion: 'ver_cuenta_rifador_cuenta_bancaria_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/cuenta-bancaria': { metodo: 'PUT', ruta: '/rifador/cuenta-bancaria', operacion: 'guardar_cuenta_rifador_cuenta_bancaria_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/inicio': { metodo: 'GET', ruta: '/rifador/inicio', operacion: 'inicio_rifador_inicio_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/ventas': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/ventas', operacion: 'ventas_rifa_rifador_rifas__codigo__ventas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/ventas/recientes': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/ventas/recientes', operacion: 'ventas_recientes_rifador_rifas__codigo__ventas_recientes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/historial': { metodo: 'GET', ruta: '/rifador/historial', operacion: 'ver_historial_rifador_historial_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/documentos': { metodo: 'GET', ruta: '/rifador/documentos', operacion: 'ver_documentos_rifador_documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/perfil-publico': { metodo: 'GET', ruta: '/rifador/perfil-publico', operacion: 'ver_perfil_publico_rifador_perfil_publico_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /rifador/perfil-publico': { metodo: 'PATCH', ruta: '/rifador/perfil-publico', operacion: 'editar_perfil_publico_rifador_perfil_publico_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/verificaciones': { metodo: 'GET', ruta: '/admin/verificaciones', operacion: 'cola_verificaciones_admin_verificaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/verificaciones/{verificacion_id}/decision': { metodo: 'POST', ruta: '/admin/verificaciones/{verificacion_id}/decision', operacion: 'decidir_admin_verificaciones__verificacion_id__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas': { metodo: 'GET', ruta: '/rifador/rifas', operacion: 'mis_rifas_rifador_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas': { metodo: 'POST', ruta: '/rifador/rifas', operacion: 'crear_rifador_rifas_post', estado: 'listo', exitos: [201], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}', operacion: 'ver_rifador_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifador/rifas/{codigo}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}', operacion: 'descartar_rifador_rifas__codigo__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/premio': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/premio', operacion: 'premio_rifador_rifas__codigo__premio_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/numeros': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/numeros', operacion: 'numeros_rifador_rifas__codigo__numeros_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/sorteo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/sorteo', operacion: 'sorteo_rifador_rifador_rifas__codigo__sorteo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/sorteo': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/sorteo', operacion: 'sorteo_rifador_rifas__codigo__sorteo_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/evidencias': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/evidencias', operacion: 'agregar_evidencia_rifador_rifas__codigo__evidencias_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'DELETE /rifador/rifas/{codigo}/evidencias/{evidencia_id}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}/evidencias/{evidencia_id}', operacion: 'quitar_evidencia_rifador_rifas__codigo__evidencias__evidencia_id__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/poliza': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/poliza', operacion: 'poliza_rifador_rifas__codigo__poliza_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/resumen': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/resumen', operacion: 'resumen_rifador_rifas__codigo__resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/pago-previo': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/pago-previo', operacion: 'pago_previo_rifador_rifas__codigo__pago_previo_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/reenvio': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/reenvio', operacion: 'reenvio_rifador_rifas__codigo__reenvio_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/publicacion': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/publicacion', operacion: 'publicacion_rifador_rifas__codigo__publicacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /simulaciones': { metodo: 'POST', ruta: '/simulaciones', operacion: 'simulacion_simulaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas': { metodo: 'GET', ruta: '/admin/rifas', operacion: 'cola_panel_admin_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/tramites': { metodo: 'GET', ruta: '/admin/tramites', operacion: 'cola_tramites_admin_tramites_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}': { metodo: 'GET', ruta: '/admin/rifas/{codigo}', operacion: 'detalle_panel_admin_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/decision': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/decision', operacion: 'decision_admin_rifas__codigo__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/reapertura': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura', operacion: 'reapertura_admin_rifas__codigo__reapertura_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/reapertura/aprobacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura/aprobacion', operacion: 'reapertura_aprobacion_admin_rifas__codigo__reapertura_aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/reapertura/rechazo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura/rechazo', operacion: 'reapertura_rechazo_admin_rifas__codigo__reapertura_rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/radicacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/radicacion', operacion: 'radicacion_admin_rifas__codigo__radicacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/respuesta-operador': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/respuesta-operador', operacion: 'respuesta_operador_admin_rifas__codigo__respuesta_operador_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/desistimiento': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/desistimiento', operacion: 'desistimiento_admin_rifas__codigo__desistimiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/operador/{codigo}/respuesta': { metodo: 'POST', ruta: '/ensayo/operador/{codigo}/respuesta', operacion: 'respuesta_simulada_ensayo_operador__codigo__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifas': { metodo: 'GET', ruta: '/rifas', operacion: 'catalogo_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}': { metodo: 'GET', ruta: '/rifas/{codigo}', operacion: 'ficha_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/garantias': { metodo: 'GET', ruta: '/rifas/{codigo}/garantias', operacion: 'garantias_rifas__codigo__garantias_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/operador/modo': { metodo: 'GET', ruta: '/admin/operador/modo', operacion: 'modo_admin_operador_modo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/operador/tramites': { metodo: 'GET', ruta: '/admin/operador/tramites', operacion: 'tramites_admin_operador_tramites_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/numeros': { metodo: 'GET', ruta: '/rifas/{codigo}/numeros', operacion: 'numeros_de_rifa_rifas__codigo__numeros_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/numeros/azar': { metodo: 'GET', ruta: '/rifas/{codigo}/numeros/azar', operacion: 'numeros_al_azar_rifas__codigo__numeros_azar_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/conteos': { metodo: 'GET', ruta: '/rifas/{codigo}/conteos', operacion: 'conteos_en_vivo_rifas__codigo__conteos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/numeros/eventos': { metodo: 'GET', ruta: '/rifas/{codigo}/numeros/eventos', operacion: 'eventos_numeros_rifas__codigo__numeros_eventos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/numeros/rango': { metodo: 'GET', ruta: '/rifas/{codigo}/numeros/rango', operacion: 'numeros_en_rango_rifas__codigo__numeros_rango_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/numeros/{numero}': { metodo: 'GET', ruta: '/rifas/{codigo}/numeros/{numero}', operacion: 'buscar_numero_rifas__codigo__numeros__numero__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/reservas': { metodo: 'POST', ruta: '/rifas/{codigo}/reservas', operacion: 'reservar_rifas__codigo__reservas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /reservas/{reserva_id}': { metodo: 'GET', ruta: '/reservas/{reserva_id}', operacion: 'detalle_reserva_reservas__reserva_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /reservas/{reserva_id}': { metodo: 'DELETE', ruta: '/reservas/{reserva_id}', operacion: 'cancelar_reserva_reservas__reserva_id__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /reservas/{reserva_id}/asociacion': { metodo: 'POST', ruta: '/reservas/{reserva_id}/asociacion', operacion: 'asociar_reserva_reservas__reserva_id__asociacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /reservas/{reserva_id}/pagos': { metodo: 'POST', ruta: '/reservas/{reserva_id}/pagos', operacion: 'pagar_reservas__reserva_id__pagos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /reservas/{reserva_id}/resultado': { metodo: 'GET', ruta: '/reservas/{reserva_id}/resultado', operacion: 'resultado_reservas__reserva_id__resultado_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos': { metodo: 'GET', ruta: '/boletos', operacion: 'mis_boletos_boletos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}': { metodo: 'GET', ruta: '/boletos/{boleto_id}', operacion: 'detalle_boleto_boletos__boleto_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /verificador/{codigo}': { metodo: 'GET', ruta: '/verificador/{codigo}', operacion: 'verificar_verificador__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /pasarela/notificaciones': { metodo: 'POST', ruta: '/pasarela/notificaciones', operacion: 'notificacion_pasarela_notificaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}': { metodo: 'GET', ruta: '/pagos/{referencia}', operacion: 'estado_pago_pagos__referencia__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /ensayo/pasarela/{referencia}/resultado': { metodo: 'POST', ruta: '/ensayo/pasarela/{referencia}/resultado', operacion: 'simular_ensayo_pasarela__referencia__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/cierre-ventas': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/cierre-ventas', operacion: 'cerrar_ventas_admin_rifas__codigo__cierre_ventas_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/reporte-previo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reporte-previo', operacion: 'reenviar_reporte_admin_rifas__codigo__reporte_previo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos': { metodo: 'GET', ruta: '/admin/sorteos', operacion: 'listar_sorteos_admin_sorteos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/calendario': { metodo: 'GET', ruta: '/admin/sorteos/calendario', operacion: 'calendario_admin_sorteos_calendario_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/{sorteo_id}': { metodo: 'GET', ruta: '/admin/sorteos/{sorteo_id}', operacion: 'detalle_sorteo_admin_sorteos__sorteo_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/capturas': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/capturas', operacion: 'capturar_admin_sorteos__sorteo_id__capturas_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/confirmacion': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/confirmacion', operacion: 'confirmar_admin_sorteos__sorteo_id__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/pedidos-captura': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/pedidos-captura', operacion: 'pedir_nueva_captura_admin_sorteos__sorteo_id__pedidos_captura_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/correccion': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/correccion', operacion: 'pedir_correccion_admin_sorteos__sorteo_id__correccion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/correccion/aprobacion': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/correccion/aprobacion', operacion: 'aprobar_correccion_admin_sorteos__sorteo_id__correccion_aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/correccion/rechazo': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/correccion/rechazo', operacion: 'rechazar_correccion_admin_sorteos__sorteo_id__correccion_rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas/{codigo}/liquidacion': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/liquidacion', operacion: 'ver_liquidacion_panel_admin_rifas__codigo__liquidacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/liquidacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/liquidacion', operacion: 'liquidar_admin_rifas__codigo__liquidacion_post', estado: 'listo', exitos: [201], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/liquidacion': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/liquidacion', operacion: 'liquidacion_rifador_rifador_rifas__codigo__liquidacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/resultado': { metodo: 'GET', ruta: '/rifas/{codigo}/resultado', operacion: 'resultado_rifas__codigo__resultado_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/bitacora': { metodo: 'GET', ruta: '/admin/bitacora', operacion: 'listar_admin_bitacora_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/bitacora/integridad': { metodo: 'GET', ruta: '/admin/bitacora/integridad', operacion: 'integridad_admin_bitacora_integridad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/bitacora/eventos': { metodo: 'GET', ruta: '/admin/bitacora/eventos', operacion: 'eventos_admin_bitacora_eventos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/bitacora/eventos/{evento_id}': { metodo: 'GET', ruta: '/admin/bitacora/eventos/{evento_id}', operacion: 'evento_admin_bitacora_eventos__evento_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/bitacora/exportaciones': { metodo: 'POST', ruta: '/admin/bitacora/exportaciones', operacion: 'exportar_admin_bitacora_exportaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/motivos': { metodo: 'GET', ruta: '/admin/motivos', operacion: 'listar_motivos_admin_motivos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/aprobaciones/acciones': { metodo: 'GET', ruta: '/admin/aprobaciones/acciones', operacion: 'listar_acciones_admin_aprobaciones_acciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/aprobaciones': { metodo: 'GET', ruta: '/admin/aprobaciones', operacion: 'listar_admin_aprobaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/aprobaciones': { metodo: 'POST', ruta: '/admin/aprobaciones', operacion: 'pedir_admin_aprobaciones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/aprobaciones/{ident}': { metodo: 'GET', ruta: '/admin/aprobaciones/{ident}', operacion: 'detalle_admin_aprobaciones__ident__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/aprobaciones/{ident}/aprobacion': { metodo: 'POST', ruta: '/admin/aprobaciones/{ident}/aprobacion', operacion: 'aprobar_admin_aprobaciones__ident__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/aprobaciones/{ident}/rechazo': { metodo: 'POST', ruta: '/admin/aprobaciones/{ident}/rechazo', operacion: 'rechazar_admin_aprobaciones__ident__rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/aprobaciones/{ident}/cancelacion': { metodo: 'POST', ruta: '/admin/aprobaciones/{ident}/cancelacion', operacion: 'cancelar_admin_aprobaciones__ident__cancelacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /archivos': { metodo: 'POST', ruta: '/archivos', operacion: 'subir_archivos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /archivos/{referencia}': { metodo: 'GET', ruta: '/archivos/{referencia}', operacion: 'ver_archivos__referencia__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /archivos/{referencia}': { metodo: 'DELETE', ruta: '/archivos/{referencia}', operacion: 'borrar_archivos__referencia__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /archivos/{referencia}/contenido': { metodo: 'GET', ruta: '/archivos/{referencia}/contenido', operacion: 'contenido_archivos__referencia__contenido_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /municipios': { metodo: 'GET', ruta: '/municipios', operacion: 'buscar_municipios_municipios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /municipios/departamentos': { metodo: 'GET', ruta: '/municipios/departamentos', operacion: 'listar_departamentos_municipios_departamentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /municipios/ubicacion': { metodo: 'GET', ruta: '/municipios/ubicacion', operacion: 'ubicar_municipios_ubicacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /municipios/{codigo}': { metodo: 'GET', ruta: '/municipios/{codigo}', operacion: 'municipio_municipios__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/jugador': { metodo: 'GET', ruta: '/cuenta/jugador', operacion: 'ver_cuenta_jugador_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /cuenta/jugador': { metodo: 'PUT', ruta: '/cuenta/jugador', operacion: 'guardar_cuenta_jugador_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /cuenta/jugador/lecturas': { metodo: 'POST', ruta: '/cuenta/jugador/lecturas', operacion: 'leer_cuenta_jugador_lecturas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /cuenta/jugador/confirmacion': { metodo: 'POST', ruta: '/cuenta/jugador/confirmacion', operacion: 'confirmar_cuenta_jugador_confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios': { metodo: 'GET', ruta: '/premios', operacion: 'mis_premios_premios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios/{boleto_id}': { metodo: 'GET', ruta: '/premios/{boleto_id}', operacion: 'premio_premios__boleto_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /premios/{boleto_id}/verificacion': { metodo: 'POST', ruta: '/premios/{boleto_id}/verificacion', operacion: 'verificar_premios__boleto_id__verificacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/entrega/aceptacion': { metodo: 'POST', ruta: '/premios/{boleto_id}/entrega/aceptacion', operacion: 'aceptar_propuesta_premios__boleto_id__entrega_aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/entrega/contrapropuesta': { metodo: 'POST', ruta: '/premios/{boleto_id}/entrega/contrapropuesta', operacion: 'contraproponer_premios__boleto_id__entrega_contrapropuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/codigo': { metodo: 'POST', ruta: '/premios/{boleto_id}/codigo', operacion: 'codigo_nuevo_premios__boleto_id__codigo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /premios/{boleto_id}/declaracion': { metodo: 'PUT', ruta: '/premios/{boleto_id}/declaracion', operacion: 'declaracion_premios__boleto_id__declaracion_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/recibido': { metodo: 'POST', ruta: '/premios/{boleto_id}/recibido', operacion: 'recibido_premios__boleto_id__recibido_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/entrega': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/entrega', operacion: 'entrega_rifador_rifador_rifas__codigo__entrega_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/entrega/propuesta': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/entrega/propuesta', operacion: 'proponer_rifador_rifas__codigo__entrega_propuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/entrega/aceptacion': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/entrega/aceptacion', operacion: 'aceptar_contrapropuesta_rifador_rifas__codigo__entrega_aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/entrega/acta': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/entrega/acta', operacion: 'acta_rifador_rifas__codigo__entrega_acta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/entrega/declaracion-ganador': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/entrega/declaracion-ganador', operacion: 'declaracion_ganador_rifador_rifas__codigo__entrega_declaracion_ganador_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/desembolso': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/desembolso', operacion: 'desembolso_rifador_rifador_rifas__codigo__desembolso_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas': { metodo: 'GET', ruta: '/admin/entregas', operacion: 'listar_entregas_admin_entregas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas/reporte-premios': { metodo: 'GET', ruta: '/admin/entregas/reporte-premios', operacion: 'reporte_premios_admin_entregas_reporte_premios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas/{codigo}': { metodo: 'GET', ruta: '/admin/entregas/{codigo}', operacion: 'detalle_entrega_admin_entregas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/entregas/{codigo}/cierre': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/cierre', operacion: 'cerrar_entrega_admin_entregas__codigo__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/correccion': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/correccion', operacion: 'corregir_entrega_admin_entregas__codigo__correccion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/incumplimiento': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/incumplimiento', operacion: 'incumplimiento_admin_entregas__codigo__incumplimiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/pausa': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/pausa', operacion: 'pausar_admin_entregas__codigo__pausa_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/reanudacion': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/reanudacion', operacion: 'reanudar_admin_entregas__codigo__reanudacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/verificacion/decision': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/verificacion/decision', operacion: 'decidir_verificacion_admin_entregas__codigo__verificacion_decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas/{codigo}/ganador-no-vendido': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/ganador-no-vendido', operacion: 'ver_no_vendido_admin_rifas__codigo__ganador_no_vendido_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/ganador-no-vendido/resolucion', operacion: 'resolver_no_vendido_admin_rifas__codigo__ganador_no_vendido_resolucion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/resumen': { metodo: 'GET', ruta: '/admin/finanzas/resumen', operacion: 'resumen_admin_finanzas_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/desembolsos': { metodo: 'GET', ruta: '/admin/finanzas/desembolsos', operacion: 'listar_desembolsos_admin_finanzas_desembolsos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/desembolsos/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/desembolsos/{codigo}', operacion: 'detalle_desembolso_admin_finanzas_desembolsos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/desembolsos/{codigo}/solicitud': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/solicitud', operacion: 'pedir_desembolso_admin_finanzas_desembolsos__codigo__solicitud_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/desembolsos/{codigo}/aprobacion': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/aprobacion', operacion: 'aprobar_desembolso_admin_finanzas_desembolsos__codigo__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/desembolsos/{codigo}/retencion': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/retencion', operacion: 'retener_desembolso_admin_finanzas_desembolsos__codigo__retencion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/finanzas/desembolsos/{codigo}/retencion': { metodo: 'DELETE', ruta: '/admin/finanzas/desembolsos/{codigo}/retencion', operacion: 'liberar_desembolso_admin_finanzas_desembolsos__codigo__retencion_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/cortes': { metodo: 'POST', ruta: '/admin/finanzas/cortes', operacion: 'leer_corte_admin_finanzas_cortes_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/conciliacion': { metodo: 'GET', ruta: '/admin/finanzas/conciliacion', operacion: 'listar_conciliacion_admin_finanzas_conciliacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/conciliacion/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/conciliacion/{codigo}', operacion: 'detalle_conciliacion_admin_finanzas_conciliacion__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}': { metodo: 'POST', ruta: '/admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}', operacion: 'accion_partida_admin_finanzas_conciliacion__codigo__partidas__partida___accion__post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/conciliacion/{codigo}/cierre': { metodo: 'POST', ruta: '/admin/finanzas/conciliacion/{codigo}/cierre', operacion: 'conciliar_admin_finanzas_conciliacion__codigo__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/devoluciones': { metodo: 'GET', ruta: '/admin/finanzas/devoluciones', operacion: 'listar_devoluciones_admin_finanzas_devoluciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/devoluciones': { metodo: 'POST', ruta: '/admin/finanzas/devoluciones', operacion: 'pedir_devolucion_admin_finanzas_devoluciones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/finanzas/devoluciones/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/devoluciones/{codigo}', operacion: 'detalle_devolucion_admin_finanzas_devoluciones__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/devoluciones/{codigo}/aprobacion': { metodo: 'POST', ruta: '/admin/finanzas/devoluciones/{codigo}/aprobacion', operacion: 'aprobar_devolucion_admin_finanzas_devoluciones__codigo__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/devoluciones/{codigo}/retencion': { metodo: 'POST', ruta: '/admin/finanzas/devoluciones/{codigo}/retencion', operacion: 'retener_devolucion_admin_finanzas_devoluciones__codigo__retencion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/finanzas/devoluciones/{codigo}/retencion': { metodo: 'DELETE', ruta: '/admin/finanzas/devoluciones/{codigo}/retencion', operacion: 'liberar_devolucion_admin_finanzas_devoluciones__codigo__retencion_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/devoluciones/{codigo}/reintento': { metodo: 'POST', ruta: '/admin/finanzas/devoluciones/{codigo}/reintento', operacion: 'reintentar_devolucion_admin_finanzas_devoluciones__codigo__reintento_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/contracargos': { metodo: 'GET', ruta: '/admin/finanzas/contracargos', operacion: 'listar_contracargos_admin_finanzas_contracargos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/contracargos/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/contracargos/{codigo}', operacion: 'detalle_contracargo_admin_finanzas_contracargos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/contracargos/{codigo}/respuesta': { metodo: 'POST', ruta: '/admin/finanzas/contracargos/{codigo}/respuesta', operacion: 'responder_contracargo_admin_finanzas_contracargos__codigo__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/contracargos/{codigo}/aceptacion': { metodo: 'POST', ruta: '/admin/finanzas/contracargos/{codigo}/aceptacion', operacion: 'aceptar_contracargo_admin_finanzas_contracargos__codigo__aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/libro': { metodo: 'GET', ruta: '/admin/finanzas/libro', operacion: 'ver_libro_admin_finanzas_libro_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /dinero/avisos/banco': { metodo: 'POST', ruta: '/dinero/avisos/banco', operacion: 'aviso_banco_dinero_avisos_banco_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /dinero/avisos/pasarela': { metodo: 'POST', ruta: '/dinero/avisos/pasarela', operacion: 'aviso_pasarela_dinero_avisos_pasarela_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /ensayo/banco/{codigo}/resultado': { metodo: 'POST', ruta: '/ensayo/banco/{codigo}/resultado', operacion: 'banco_simulado_ensayo_banco__codigo__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/pasarela/devoluciones/{codigo}/resultado': { metodo: 'POST', ruta: '/ensayo/pasarela/devoluciones/{codigo}/resultado', operacion: 'devolucion_simulada_ensayo_pasarela_devoluciones__codigo__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/pasarela/contracargos': { metodo: 'POST', ruta: '/ensayo/pasarela/contracargos', operacion: 'contracargo_simulado_ensayo_pasarela_contracargos_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/pasarela/contracargos/{codigo}/resultado': { metodo: 'POST', ruta: '/ensayo/pasarela/contracargos/{codigo}/resultado', operacion: 'contracargo_resuelto_ensayo_pasarela_contracargos__codigo__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/pasarela/corte': { metodo: 'POST', ruta: '/ensayo/pasarela/corte', operacion: 'corte_simulado_ensayo_pasarela_corte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /piloto/consentimiento': { metodo: 'GET', ruta: '/piloto/consentimiento', operacion: 'ver_consentimiento_piloto_consentimiento_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /piloto/consentimientos': { metodo: 'POST', ruta: '/piloto/consentimientos', operacion: 'aceptar_consentimiento_piloto_consentimientos_post', estado: 'listo', exitos: [202], cuerpoRequerido: true },
  'GET /cuenta/consentimientos': { metodo: 'GET', ruta: '/cuenta/consentimientos', operacion: 'mis_consentimientos_cuenta_consentimientos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/consentimientos/retiro': { metodo: 'POST', ruta: '/cuenta/consentimientos/retiro', operacion: 'retirar_mi_consentimiento_cuenta_consentimientos_retiro_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/piloto/invitados': { metodo: 'GET', ruta: '/admin/piloto/invitados', operacion: 'listar_invitados_admin_piloto_invitados_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/piloto/invitados': { metodo: 'POST', ruta: '/admin/piloto/invitados', operacion: 'invitar_admin_piloto_invitados_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/piloto/invitados/retiro': { metodo: 'POST', ruta: '/admin/piloto/invitados/retiro', operacion: 'retirar_admin_piloto_invitados_retiro_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/piloto/envios': { metodo: 'GET', ruta: '/admin/piloto/envios', operacion: 'resumen_envios_admin_piloto_envios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/piloto/consentimientos/consulta': { metodo: 'POST', ruta: '/admin/piloto/consentimientos/consulta', operacion: 'consentimientos_de_admin_piloto_consentimientos_consulta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/reclamos/tipos': { metodo: 'GET', ruta: '/cuenta/reclamos/tipos', operacion: 'tipos_cuenta_reclamos_tipos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/reclamos': { metodo: 'GET', ruta: '/cuenta/reclamos', operacion: 'listar_cuenta_reclamos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/reclamos': { metodo: 'POST', ruta: '/cuenta/reclamos', operacion: 'abrir_cuenta_reclamos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /cuenta/reclamos/{numero}': { metodo: 'GET', ruta: '/cuenta/reclamos/{numero}', operacion: 'detalle_cuenta_reclamos__numero__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/reclamos/{numero}/mensajes': { metodo: 'POST', ruta: '/cuenta/reclamos/{numero}/mensajes', operacion: 'mensaje_cuenta_reclamos__numero__mensajes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /cuenta/reclamos/{numero}/cierre': { metodo: 'POST', ruta: '/cuenta/reclamos/{numero}/cierre', operacion: 'cierre_cuenta_reclamos__numero__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/soporte/tipos': { metodo: 'GET', ruta: '/rifador/soporte/tipos', operacion: 'tipos_rifador_soporte_tipos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/soporte': { metodo: 'GET', ruta: '/rifador/soporte', operacion: 'listar_rifador_soporte_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/soporte': { metodo: 'POST', ruta: '/rifador/soporte', operacion: 'abrir_rifador_soporte_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/soporte/{numero}': { metodo: 'GET', ruta: '/rifador/soporte/{numero}', operacion: 'detalle_rifador_soporte__numero__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/soporte/{numero}/mensajes': { metodo: 'POST', ruta: '/rifador/soporte/{numero}/mensajes', operacion: 'mensaje_rifador_soporte__numero__mensajes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/soporte/{numero}/cierre': { metodo: 'POST', ruta: '/rifador/soporte/{numero}/cierre', operacion: 'cierre_rifador_soporte__numero__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/casos/resumen': { metodo: 'GET', ruta: '/admin/casos/resumen', operacion: 'resumen_admin_casos_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/casos': { metodo: 'GET', ruta: '/admin/casos', operacion: 'listar_admin_casos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/casos': { metodo: 'POST', ruta: '/admin/casos', operacion: 'abrir_admin_casos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/casos/{codigo}': { metodo: 'GET', ruta: '/admin/casos/{codigo}', operacion: 'detalle_admin_casos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/casos/{codigo}/asignacion': { metodo: 'POST', ruta: '/admin/casos/{codigo}/asignacion', operacion: 'asignar_admin_casos__codigo__asignacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/casos/{codigo}/mensajes': { metodo: 'POST', ruta: '/admin/casos/{codigo}/mensajes', operacion: 'responder_admin_casos__codigo__mensajes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/casos/{codigo}/escalamiento': { metodo: 'POST', ruta: '/admin/casos/{codigo}/escalamiento', operacion: 'escalar_admin_casos__codigo__escalamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/casos/{codigo}/resolucion': { metodo: 'POST', ruta: '/admin/casos/{codigo}/resolucion', operacion: 'resolver_admin_casos__codigo__resolucion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/casos/{codigo}/decision': { metodo: 'POST', ruta: '/admin/casos/{codigo}/decision', operacion: 'decidir_admin_casos__codigo__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/fraude/evaluaciones': { metodo: 'POST', ruta: '/admin/fraude/evaluaciones', operacion: 'evaluar_admin_fraude_evaluaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/bloqueos': { metodo: 'GET', ruta: '/admin/bloqueos', operacion: 'bloqueos_admin_bloqueos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/usuarios/{codigo}/bloqueo': { metodo: 'POST', ruta: '/admin/usuarios/{codigo}/bloqueo', operacion: 'bloquear_admin_usuarios__codigo__bloqueo_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/usuarios/{codigo}/bloqueo/levantamiento': { metodo: 'POST', ruta: '/admin/usuarios/{codigo}/bloqueo/levantamiento', operacion: 'levantar_admin_usuarios__codigo__bloqueo_levantamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/configuracion': { metodo: 'GET', ruta: '/admin/configuracion', operacion: 'ver_configuracion_admin_configuracion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/configuracion/cambios': { metodo: 'POST', ruta: '/admin/configuracion/cambios', operacion: 'pedir_cambio_admin_configuracion_cambios_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/configuracion/historial': { metodo: 'GET', ruta: '/admin/configuracion/historial', operacion: 'historial_admin_configuracion_historial_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/resumen': { metodo: 'GET', ruta: '/fiscalizacion/resumen', operacion: 'resumen_fiscalizacion_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/rifas': { metodo: 'GET', ruta: '/fiscalizacion/rifas', operacion: 'listar_fiscalizacion_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/ventas': { metodo: 'GET', ruta: '/fiscalizacion/ventas', operacion: 'listar_fiscalizacion_ventas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/resultados': { metodo: 'GET', ruta: '/fiscalizacion/resultados', operacion: 'listar_fiscalizacion_resultados_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/derechos': { metodo: 'GET', ruta: '/fiscalizacion/derechos', operacion: 'listar_fiscalizacion_derechos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/rifas/{codigo}': { metodo: 'GET', ruta: '/fiscalizacion/rifas/{codigo}', operacion: 'ficha_fiscalizacion_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/rifas/{codigo}/acta.pdf': { metodo: 'GET', ruta: '/fiscalizacion/rifas/{codigo}/acta.pdf', operacion: 'acta_fiscalizacion_rifas__codigo__acta_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /fiscalizacion/exportaciones': { metodo: 'GET', ruta: '/fiscalizacion/exportaciones', operacion: 'exportaciones_fiscalizacion_exportaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /fiscalizacion/exportaciones': { metodo: 'POST', ruta: '/fiscalizacion/exportaciones', operacion: 'exportacion_fiscalizacion_exportaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /descubrir': { metodo: 'GET', ruta: '/descubrir', operacion: 'feed_descubrir_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /descubrir/intereses': { metodo: 'GET', ruta: '/descubrir/intereses', operacion: 'intereses_descubrir_intereses_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /videos/{codigo}': { metodo: 'GET', ruta: '/videos/{codigo}', operacion: 'video_videos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /videos/{codigo}/contenido': { metodo: 'GET', ruta: '/videos/{codigo}/contenido', operacion: 'contenido_videos__codigo__contenido_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /videos/{codigo}/portada': { metodo: 'GET', ruta: '/videos/{codigo}/portada', operacion: 'portada_videos__codigo__portada_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /videos/{codigo}/vistas': { metodo: 'POST', ruta: '/videos/{codigo}/vistas', operacion: 'vista_videos__codigo__vistas_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /videos/{codigo}/guardado': { metodo: 'PUT', ruta: '/videos/{codigo}/guardado', operacion: 'guardar_videos__codigo__guardado_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /videos/{codigo}/guardado': { metodo: 'DELETE', ruta: '/videos/{codigo}/guardado', operacion: 'quitar_guardado_videos__codigo__guardado_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /videos/{codigo}/compartidos': { metodo: 'POST', ruta: '/videos/{codigo}/compartidos', operacion: 'compartir_videos__codigo__compartidos_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /videos/{codigo}/no-me-interesa': { metodo: 'PUT', ruta: '/videos/{codigo}/no-me-interesa', operacion: 'no_me_interesa_videos__codigo__no_me_interesa_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/guardados': { metodo: 'GET', ruta: '/cuenta/guardados', operacion: 'guardados_cuenta_guardados_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/perfil': { metodo: 'GET', ruta: '/rifadores/{codigo}/perfil', operacion: 'perfil_rifador_rifadores__codigo__perfil_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/rifas': { metodo: 'GET', ruta: '/rifadores/{codigo}/rifas', operacion: 'rifas_rifador_rifadores__codigo__rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/videos': { metodo: 'GET', ruta: '/rifadores/{codigo}/videos', operacion: 'videos_rifador_rifadores__codigo__videos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/entregas': { metodo: 'GET', ruta: '/rifadores/{codigo}/entregas', operacion: 'entregas_rifador_rifadores__codigo__entregas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/perfil-social': { metodo: 'GET', ruta: '/cuenta/perfil-social', operacion: 'mi_perfil_cuenta_perfil_social_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /cuenta/perfil-social': { metodo: 'PATCH', ruta: '/cuenta/perfil-social', operacion: 'editar_perfil_cuenta_perfil_social_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/perfil-social/vista-publica': { metodo: 'GET', ruta: '/cuenta/perfil-social/vista-publica', operacion: 'vista_publica_cuenta_perfil_social_vista_publica_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /compradores/{alias}': { metodo: 'GET', ruta: '/compradores/{alias}', operacion: 'perfil_comprador_compradores__alias__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /perfiles/{codigo}/foto': { metodo: 'GET', ruta: '/perfiles/{codigo}/foto', operacion: 'foto_perfiles__codigo__foto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/privacidad': { metodo: 'GET', ruta: '/cuenta/privacidad', operacion: 'ver_privacidad_cuenta_privacidad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /cuenta/privacidad': { metodo: 'PUT', ruta: '/cuenta/privacidad', operacion: 'guardar_privacidad_cuenta_privacidad_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/bloqueos': { metodo: 'GET', ruta: '/cuenta/bloqueos', operacion: 'mis_bloqueos_cuenta_bloqueos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /bloqueos/{codigo}': { metodo: 'PUT', ruta: '/bloqueos/{codigo}', operacion: 'bloquear_bloqueos__codigo__put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /bloqueos/{codigo}': { metodo: 'DELETE', ruta: '/bloqueos/{codigo}', operacion: 'desbloquear_bloqueos__codigo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /seguimientos/{codigo}': { metodo: 'PUT', ruta: '/seguimientos/{codigo}', operacion: 'seguir_seguimientos__codigo__put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /seguimientos/{codigo}': { metodo: 'DELETE', ruta: '/seguimientos/{codigo}', operacion: 'dejar_de_seguir_seguimientos__codigo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /usuarios/{codigo}/seguidores': { metodo: 'GET', ruta: '/usuarios/{codigo}/seguidores', operacion: 'seguidores_usuarios__codigo__seguidores_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /usuarios/{codigo}/seguidos': { metodo: 'GET', ruta: '/usuarios/{codigo}/seguidos', operacion: 'seguidos_usuarios__codigo__seguidos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/preguntas': { metodo: 'GET', ruta: '/rifas/{codigo}/preguntas', operacion: 'listar_preguntas_rifas__codigo__preguntas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/preguntas': { metodo: 'POST', ruta: '/rifas/{codigo}/preguntas', operacion: 'preguntar_rifas__codigo__preguntas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/videos/reglas': { metodo: 'GET', ruta: '/rifador/videos/reglas', operacion: 'reglas_rifador_videos_reglas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos/revision-previa': { metodo: 'POST', ruta: '/rifador/videos/revision-previa', operacion: 'revision_previa_rifador_videos_revision_previa_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/videos': { metodo: 'GET', ruta: '/rifador/videos', operacion: 'mis_videos_rifador_videos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos': { metodo: 'POST', ruta: '/rifador/videos', operacion: 'subir_rifador_videos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/videos/{codigo}': { metodo: 'GET', ruta: '/rifador/videos/{codigo}', operacion: 'detalle_rifador_videos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos/{codigo}/retiro': { metodo: 'POST', ruta: '/rifador/videos/{codigo}/retiro', operacion: 'retirar_rifador_videos__codigo__retiro_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/preguntas': { metodo: 'GET', ruta: '/rifador/preguntas', operacion: 'mis_preguntas_rifador_preguntas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/preguntas/{codigo}/respuesta': { metodo: 'PUT', ruta: '/rifador/preguntas/{codigo}/respuesta', operacion: 'responder_rifador_preguntas__codigo__respuesta_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/preguntas/{codigo}/ocultamiento': { metodo: 'POST', ruta: '/rifador/preguntas/{codigo}/ocultamiento', operacion: 'ocultar_rifador_preguntas__codigo__ocultamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/videos': { metodo: 'GET', ruta: '/admin/videos', operacion: 'cola_admin_videos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/videos/{codigo}': { metodo: 'GET', ruta: '/admin/videos/{codigo}', operacion: 'detalle_admin_videos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/videos/{codigo}/toma': { metodo: 'POST', ruta: '/admin/videos/{codigo}/toma', operacion: 'tomar_admin_videos__codigo__toma_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /admin/videos/{codigo}/toma': { metodo: 'DELETE', ruta: '/admin/videos/{codigo}/toma', operacion: 'soltar_admin_videos__codigo__toma_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/videos/{codigo}/aprobacion': { metodo: 'POST', ruta: '/admin/videos/{codigo}/aprobacion', operacion: 'aprobar_admin_videos__codigo__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/videos/{codigo}/aprobacion/deshacer': { metodo: 'POST', ruta: '/admin/videos/{codigo}/aprobacion/deshacer', operacion: 'deshacer_admin_videos__codigo__aprobacion_deshacer_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/videos/{codigo}/rechazo': { metodo: 'POST', ruta: '/admin/videos/{codigo}/rechazo', operacion: 'rechazar_admin_videos__codigo__rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/videos/{codigo}/retiro': { metodo: 'POST', ruta: '/admin/videos/{codigo}/retiro', operacion: 'retirar_admin_videos__codigo__retiro_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas/{codigo}/territorio': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/territorio', operacion: 'ver_territorio_admin_rifas__codigo__territorio_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/rifas/{codigo}/territorio': { metodo: 'PUT', ruta: '/admin/rifas/{codigo}/territorio', operacion: 'fijar_territorio_admin_rifas__codigo__territorio_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/preguntas/{codigo}/ocultamiento': { metodo: 'POST', ruta: '/admin/preguntas/{codigo}/ocultamiento', operacion: 'ocultar_pregunta_admin_preguntas__codigo__ocultamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/preguntas/{codigo}/ocultamiento': { metodo: 'DELETE', ruta: '/admin/preguntas/{codigo}/ocultamiento', operacion: 'mostrar_pregunta_admin_preguntas__codigo__ocultamiento_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
};

/** Rutas que ESTADO.md anuncia como pendientes y que todavía no están en el contrato. */
export const RUTAS_PENDIENTES: readonly { id: string; pantalla: string; que: string }[] = [
];
