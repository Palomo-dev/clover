/**
 * GENERADO, no editar. Sale de docs/api/openapi.json con herramientas/generar-tipos-api.mjs.
 * Para regenerar (desde apps/panel): npm run api:tipos
 *
 * Contrato: Clover API 0.1.0 · OpenAPI 3.1.0
 * Esquemas: 268 · Rutas: 180
 */

export interface AccionesSalida {
  puede_editar: boolean;
  puede_pagar: boolean;
  puede_reenviar: boolean;
  puede_publicar: boolean;
}

export interface AccionPanelSalida {
  codigo: string;
  estado: string;
  mensaje: string;
  radicado?: string | null;
  numero_autorizacion?: string | null;
  /** Monto marcado por devolver, si hubo */
  devolucion?: number | null;
  /** Códigos de motivo de la decisión */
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
  /** Monto marcado por devolver, si hubo */
  devolucion?: number | null;
  /** Códigos de motivo de la decisión */
  motivo_codigos?: string[] | null;
  tramite?: FilaTramite | null;
}

export interface Aceptacion {
  /** Solo la ve el rifador, para esta entrega */
  direccion?: string | null;
}

export interface AceptarConsentimiento {
  correo: string;
  version: string;
  canal: "web_compradores" | "web_rifadores" | "movil_compradores" | "movil_rifadores" | "panel";
}

export interface ActaEntrada {
  /** ISO con zona; por omisión, ahora */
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
  /** Instante al que se lleva el reloj */
  adelantar_hasta?: string | null;
  /** true: vuelve a la hora real */
  reiniciar?: boolean;
}

/** LoteriaSalida */
export interface app__modulos__catalogo__rutas__LoteriaSalida {
  codigo: string;
  nombre: string;
  dia_semana: number;
  dia: string;
  hora_sorteo: string;
  primera_fecha_posible: string;
}

/** DecisionVerificacion */
export interface app__modulos__dinero_entrega__rutas__DecisionVerificacion {
  decision: "aprobar" | "rechazar";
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
  decision: "aprobar" | "rechazar";
  motivo_codigo?: string | null;
  /** Primera ronda: nota del panel */
  motivo?: string | null;
  /** Nota interna: el rifador no la ve */
  motivo_detalle?: string | null;
  /** Por defecto true */
  permitir_nuevo_intento?: boolean | null;
  /** Al aprobar: por qué apruebas */
  nota?: string | null;
  /** Casilla «Revisé la cédula y la selfie, y confirmo que son de la misma persona» */
  confirma_revision?: boolean | null;
}

/** LoteriaSalida */
export interface app__modulos__rifas__esquemas__LoteriaSalida {
  codigo: string;
  nombre: string;
  /** «Juega los viernes · 23:00» */
  juega: string;
}

export interface AprobacionCorreccion {
  nota?: string | null;
  /** Si llega en false, no se aprueba */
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
  creado_en: string;
  url_contenido: string;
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

export interface BoletoCompacto {
  id: string;
  numero: number;
  numero_texto: string;
  ganador: boolean;
  codigo_verificacion?: string | null;
  codigo_corto?: string | null;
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
  fuente: "codigo_barras" | "zona_lectura_mecanica" | "texto_impreso" | "no_leido";
}

/** Captura reemplazada (por una nueva captura o por una corrección), tomada de la bitácora. */
export interface CapturaAnterior {
  fuente: number;
  nombre_fuente: string | null;
  numero_premio_mayor: string | null;
  serie: string | null;
  evidencia_ref: string | null;
  numero_sorteo_loteria?: string | null;
  fecha_sorteo_loteria?: string | null;
  capturado_por: PersonaPanel | null;
  capturado_en: string | null;
  reemplazada_en: string;
  reemplazada_por: PersonaPanel | null;
  motivo: "nueva_captura" | "correccion";
}

export interface CapturaSalida {
  fuente: number;
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string | null;
  evidencia_ref: string;
  capturado_por: PersonaPanel;
  capturado_en: string;
  numero_sorteo_loteria?: string | null;
  fecha_sorteo_loteria?: string | null;
  /** Si se pidió capturarla de nuevo: no cuenta para confirmar hasta reemplazarla */
  nueva_captura?: NuevaCapturaPedida | null;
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
  /** Nombre que elige el rifador en R7 */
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
  /** Casillas de la lista de revisión */
  revision?: Record<string, boolean>;
}

export interface CierreRifador {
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
  ventas_cerradas_en: string;
  reservas_cerradas: number;
  reporte: ReporteSalida;
  sorteo_id: string;
  fecha_sorteo: string;
  cifras: number;
  mensaje: string;
}

export interface CodigoEnviado {
  canal: string;
  destino: string;
  expira_en: string;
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
  canal: "correo" | "celular";
  destino: string;
  codigo: string;
}

export interface Consentimiento {
  version: string;
  titulo: string;
  texto: string;
  /** true mientras el texto sea el borrador provisional */
  pendiente_de_abogado: boolean;
}

export interface ConsentimientoDeCuenta {
  version: string;
  canal: string;
  aceptado_en: string;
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
  pedida_en: string;
  motivo_codigo: string;
  motivo_detalle: string;
}

export interface CorreoPedido {
  correo: string;
}

export interface CorteSimulado {
  fecha?: string | null;
  /** Referencias de pago que la pasarela cobró dos veces */
  duplicados?: string[];
}

export interface CuentaBancariaRespuesta {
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
  eliminado_en: string;
  texto: string;
  /** Los boletos emitidos conservan la copia nominativa */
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
  /** Códigos de categoría o de grupo de /categorias/catalogo */
  intereses: string[];
  preferencias: Preferencias;
  mayor_de_edad_declarado_en: string | null;
  mayor_de_edad: boolean;
  /** false si ya tiene boletos emitidos (el boleto es nominativo) */
  puede_cambiar_nombre: boolean;
  documento_texto: string | null;
  creado_en: string | null;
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
  tipo_documento: "cc" | "ce" | "ppt" | "pasaporte";
  numero_documento: string;
  alias?: string | null;
  mayor_de_edad: boolean;
  acepta_terminos: boolean;
  autoriza_datos: boolean;
}

/** Lo que la persona confirma. Todo lo que no venga se conserva como estaba. */
export interface DatosJugadorEntrada {
  tipo_documento?: "cc" | "ce" | "ppt" | "pasaporte" | null;
  numero_documento?: string | null;
  primer_nombre?: string | null;
  segundo_nombre?: string | null;
  primer_apellido?: string | null;
  segundo_apellido?: string | null;
  genero?: "femenino" | "masculino" | "otro" | null;
  fecha_nacimiento?: string | null;
  /** Código DANE */
  nacimiento_municipio?: string | null;
  /** Solo si nació fuera de Colombia */
  nacimiento_pais?: string | null;
  expedicion_fecha?: string | null;
  expedicion_municipio?: string | null;
  expedicion_pais?: string | null;
  /** Cédula de extranjería y PPT */
  vencimiento_documento?: string | null;
  /** Por omisión, el de la cuenta */
  correo?: string | null;
  celular?: string | null;
  /** Donde vive (código DANE) */
  municipio?: string | null;
  /** La de POST /cuenta/jugador/lecturas, si escaneó */
  lectura_id?: string | null;
  /** Campos que Clover propuso y la persona aceptó (p. ej. «municipio») */
  confirmados?: string[];
}

export interface DatosJugadorSalida {
  tipo_documento?: string | null;
  /** Solo los últimos 4 dígitos */
  numero_documento?: string | null;
  primer_nombre?: string | null;
  segundo_nombre?: string | null;
  primer_apellido?: string | null;
  segundo_apellido?: string | null;
  genero?: string | null;
  fecha_nacimiento?: string | null;
  nacimiento_municipio?: string | null;
  nacimiento_municipio_nombre?: string | null;
  nacimiento_pais?: string | null;
  expedicion_fecha?: string | null;
  expedicion_municipio?: string | null;
  expedicion_municipio_nombre?: string | null;
  expedicion_pais?: string | null;
  vencimiento_documento?: string | null;
  correo?: string | null;
  celular?: string | null;
  municipio?: string | null;
  municipio_nombre?: string | null;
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
  decision: "aprobar" | "devolver" | "rechazar";
  motivo?: string | null;
  /** Lo que ve el rifador en R13 «Qué corregir» */
  observaciones?: string | null;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** Al devolver */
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
  expira_en: string;
  segundos_restantes: number;
  temporizador_texto: string;
  con_dueno: boolean;
  compra: ResumenCompra;
  medios_pago: MedioPago[];
  pago: PagoResumido | null;
  creada_en?: string | null;
}

/** A6 · Un día del calendario con sorteos (incluye rifas en venta cuyo sorteo cae ese día). */
export interface DiaCalendario {
  fecha: string;
  sorteos: number;
  /** Programados con las dos fuentes capturadas */
  por_confirmar: number;
  /** Ya jugados y con alguna fuente sin capturar (o con nueva captura pedida) */
  por_capturar: number;
  /** Rifas en venta, todavía sin sorteo creado */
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
  plataforma: "ios" | "android" | "web";
}

export interface DispositivoSalida {
  token: string;
  plataforma: string;
  registrado_en: string | null;
  ultimo_uso: string | null;
}

export interface DobleAprobacion {
  requerida: boolean;
  /** Parámetro umbral_doble_aprobacion, en pesos */
  umbral: number;
  texto: string;
}

export interface DocumentoRifador {
  tipo: "certificado_camara" | "verificacion_identidad" | "certificacion_bancaria" | "poliza";
  nombre: string;
  grupo: "empresa" | "rifas";
  estado: "verificado" | "en_revision" | "rechazado" | "pendiente" | "vigente" | "vencida";
  estado_visible: string;
  fecha: string | null;
  /** null si no se conoce el vencimiento */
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
  /** Sin autorización: verificación en persona el día de la entrega */
  biometria_autorizada: boolean;
  /** Solo ensayo: respuesta del proveedor simulado */
  escenario?: "aprobada" | "en_revision" | "rechazada" | "no_coincide" | null;
  /** Solo ensayo: motivo del rechazo simulado */
  motivo_codigo?: string | null;
}

/** Formato único de error. `codigo` es estable; ver docs/api/ERRORES.md. */
export interface ErrorRespuesta {
  error: DetalleError;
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
  creado_en: string;
  resuelto_en: string | null;
  url_pasarela: string | null;
}

export type EstadoRifa = "borrador" | "en_revision" | "devuelta" | "rechazada" | "aprobada" | "radicada" | "autorizada" | "en_venta" | "ventas_cerradas" | "ganador_no_vendido" | "sorteada" | "premio_entregado" | "liquidada" | "cancelada";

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
  enviada_en: string | null;
  resuelta_en: string | null;
}

export interface EventoDetalle {
  id: number;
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
  /** null cuando actuó el sistema */
  actor: ActorEvento | null;
  rifa_codigo: string | null;
  huella_anterior: string;
}

export interface EventoPanel {
  id: number;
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
  /** null cuando actuó el sistema */
  actor: ActorEvento | null;
  rifa_codigo: string | null;
}

export interface EventoSalida {
  id: number;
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
  tipo: "factura" | "serial" | "propiedad";
  archivo_ref: string;
  datos?: Record<string, unknown>;
}

export interface EvidenciaSalida {
  id: string;
  tipo: string;
  archivo_ref: string;
  datos: Record<string, unknown>;
  orden: number;
  creada_en: string;
}

export interface Faltante {
  paso: string;
  campo: string;
  codigo: string;
  mensaje: string;
}

export interface FechaSalida {
  fecha: string;
  sorteo_en: string;
  cierre_ventas_en: string;
}

export interface FestivoSalida {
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
  /** Cifras con que se muestra un número: 0427 → 4 */
  ancho_numero?: number | null;
  /** La regla del tamaño usa la serie del premio mayor */
  usa_serie?: boolean;
  /** Cifras del resultado que cuentan para ganar */
  cifras_ganadoras?: number | null;
  /** Preguntas de la rifa (C20; la capa social llega después) */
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
  paso: "por_radicar" | "esperando" | "por_registrar" | "autorizada" | "negada";
  modo: string;
  loteria: string | null;
  loteria_codigo: string | null;
  fecha_sorteo: string | null;
  radicado: string | null;
  radicado_en: string | null;
  /** Cuándo llegó al paso actual (aprobación, radicado, respuesta…) */
  recibido: string | null;
  vence: string | null;
  vencido: boolean;
  dias_habiles: DiasHabiles | null;
  /** Respuesta del operador recibida y aún sin registrar */
  respuesta: Record<string, unknown> | null;
  numero_autorizacion: string | null;
  responsable?: Record<string, unknown> | null;
}

export interface FiltrosExportacion {
  entidad?: string | null;
  entidad_id?: string | null;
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
  /** Titular nominativo del boleto */
  nombre_completo: string | null;
  ciudad: string | null;
  /** La verificación del ganador llega en otra ronda: hoy siempre «pendiente» */
  verificacion_identidad: "pendiente" | "verificada" | "rechazada";
  verificacion_identidad_texto: string;
  resultado_publicado_en: string | null;
  /** null hasta que exista el aviso al ganador */
  notificado_en: string | null;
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
  seccion: "requiere_accion" | "proximos" | "realizados";
  rifa: ResumenRifa;
  estado: "en_venta" | "sorteo_pendiente" | "ganador" | "no_ganador" | "otro";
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
  /** Códigos de las categorías del grupo */
  categorias: string[];
}

export interface HistorialFila {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
  fecha_sorteo: string | null;
  loteria: string | null;
  cantidad_boletos: number | null;
  precio_boleto: number | null;
  vendidos: number;
  /** «0427»; null si no hubo ganador vendido */
  ganador_numero: string | null;
  /** Cuando se registró la entrega del premio; null si aún no */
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
  ocurrido_en: string;
}

export interface Hito {
  hito: string;
  estado: "hecho" | "actual" | "pendiente";
  fecha: string | null;
  texto: string;
}

export interface HitoSalida {
  clave: string;
  titulo: string;
  estado: "hecho" | "actual" | "pendiente" | "desvio";
  fecha: string | null;
  detalle: string | null;
}

/** Un paso de una línea de tiempo (R15, R17). `paso` es estable; `titulo` es el texto de la pantalla. */
export interface HitoSorteo {
  paso: string;
  titulo: string;
  estado: "hecho" | "actual" | "pendiente";
  fecha: string | null;
}

export interface InfoEntorno {
  entorno: string;
  es_ensayo: boolean;
  banda: Banda;
  modo_operador: string;
  hora_servidor: string;
  reloj_desplazado: boolean;
  version: string;
  /** false cuando no hay SMS (piloto con correo real): esconder el ingreso por celular */
  ingreso_celular?: boolean;
}

export interface IngresoPanel {
  /** Usuario del panel («agomez») o correo */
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
  invitado_en: string;
  retirado_en: string | null;
  tiene_cuenta: boolean;
  consentimiento_vigente: boolean;
}

export interface LecturaCorte {
  fecha?: string | null;
}

export interface LecturaSalida {
  /** Mándalo como lectura_id al guardar: así quedan marcados los datos leídos */
  id: string;
  lector: string;
  campos: CampoLeidoSalida[];
  /** Las fotos y lo leído se borran a esta hora o al confirmar */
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

export interface MensajeBuzon {
  canal: string;
  destino: string;
  asunto: string;
  cuerpo: string;
  creado_en: string;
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
  /** Municipio, Área no municipalizada o Isla */
  tipo: string;
  /** Cabecera municipal */
  latitud: number;
  longitud: number;
}

export interface NuevaCapturaPedida {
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
  /** Siempre false: elegir al azar no aparta los números */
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
  /** Precio del boleto en pesos */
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
  /** Inicio del rango de los bloques */
  desde?: number | null;
  /** Fin del rango de los bloques */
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
  origen: "documento" | "confirmado" | "manual";
  /** codigo_barras | zona_lectura_mecanica | texto_impreso | cuenta | propuesta */
  fuente: string | null;
}

/** Pagina[AprobacionSalida] */
export interface Pagina_AprobacionSalida_ {
  items: AprobacionSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[EventoPanel] */
export interface Pagina_EventoPanel_ {
  items: EventoPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[FilaTramite] */
export interface Pagina_FilaTramite_ {
  items: FilaTramite[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[HistorialFila] */
export interface Pagina_HistorialFila_ {
  items: HistorialFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[MunicipioSalida] */
export interface Pagina_MunicipioSalida_ {
  items: MunicipioSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[RifaFila] */
export interface Pagina_RifaFila_ {
  items: RifaFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[RifaPanelFila] */
export interface Pagina_RifaPanelFila_ {
  items: RifaPanelFila[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[SorteoResumen] */
export interface Pagina_SorteoResumen_ {
  items: SorteoResumen[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[VentaReciente] */
export interface Pagina_VentaReciente_ {
  items: VentaReciente[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[VerificacionPanel] */
export interface Pagina_VerificacionPanel_ {
  items: VerificacionPanel[];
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
  creado_en: string;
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
  creado_en: string;
}

export interface ParametroSalida {
  clave: string;
  valor: unknown;
  unidad: string;
  /** El valor como se muestra («14 %»), cuando aplica */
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
  cuando: string | null;
}

export interface PasoLineaTiempo {
  clave: string;
  titulo: string;
  texto: string;
  estado: "hecho" | "actual" | "pendiente";
  progreso?: Record<string, unknown> | null;
  /** Fecha del paso (ISO), cuando la hay */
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
  tipo: "boleto" | "compradores_rifa" | "pago_sin_boleto" | "pago_previo_rifador";
  rifa_codigo?: string | null;
  boletos?: string[];
  pago_referencia?: string | null;
  motivo_codigo: string;
  motivo_detalle?: string | null;
  caso?: string | null;
}

export interface PedidoExportacion {
  formato?: string;
  desde?: string | null;
  hasta?: string | null;
  filtros?: FiltrosExportacion;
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
  en_clover_desde_en: string;
  /** «Cali · En Clover desde 03/2025» */
  linea: string;
  cifras_pie: string;
  /** null: la capa social llega en otra ronda */
  seguidores: number | null;
  editables: string[];
  mensaje?: string | null;
}

export interface PerfilRifadorRespuesta {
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
  verificado_en: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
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
  ultimo_ingreso: string | null;
  segundo_factor: "activo" | "inactivo";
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
  modo: "aliada" | "propia";
  aseguradora?: string | null;
  numero?: string | null;
  valor_asegurado?: number | null;
  vigente_hasta?: string | null;
  documento_ref?: string | null;
}

export interface PolizaSalida {
  modo: string | null;
  aseguradora: string | null;
  numero: string | null;
  valor_asegurado: number | null;
  vigente_hasta: string | null;
  documento_ref: string | null;
  tipo: string | null;
  prima: number | null;
  prima_texto: string | null;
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
  /** Recordatorio el día del sorteo */
  sorteos: boolean;
  /** Resultados de mis sorteos (fija: siempre activa) */
  resultados: boolean;
  /** Rifas nuevas según tus intereses */
  novedades_rifas: boolean;
  /** Mensajes nuevos */
  mensajes: boolean;
  /** Las que no se pueden apagar */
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
  /** Valor del premio en pesos */
  valor?: number | null;
  /** Referencias de 3 a 8 fotos; la primera es la portada */
  fotos?: string[] | null;
  /** Referencia del video (opcional) */
  video?: string | null;
}

export interface PremioSalida {
  nombre: string | null;
  /** Nombre de la categoría (lista única de GET /categorias/catalogo) */
  categoria: string | null;
  /** Código estable de la categoría */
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
  /** Fecha y hora de radicación (por omisión, ahora) */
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
  cuando: string | null;
  motivo_codigo: string | null;
  motivo_texto: string | null;
  motivo_detalle: string | null;
}

export interface Recibido {
  /** «Recibí el premio nuevo, en su empaque y en buen estado.» */
  confirmo: boolean;
}

export interface RegistroJugador {
  /** Todos los datos obligatorios están */
  registrado: boolean;
  datos: DatosJugadorSalida | null;
  /** Por campo: de dónde salió el valor */
  origenes: Record<string, OrigenCampo>;
  faltan: string[];
  /** Última confirmación de la persona */
  confirmado_en: string | null;
  /** Hasta cuándo vale (jugador_actualizacion_meses) */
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
  hora_real: string;
  hora_sistema: string;
  desplazamiento_segundos: number;
}

export interface ReportePrevioRifador {
  radicado: string | null;
  enviado_al_operador: boolean;
  generado_en: string;
  texto: string;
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
  expira_en: string;
  segundos_restantes: number;
  /** Solo en reservas sin sesión. Se entrega una sola vez: guárdalo. */
  token_reserva?: string | null;
  siguiente_paso: string;
  creada_en?: string | null;
}

export interface ResolucionContracargo {
  resultado: "ganado" | "perdido";
}

export interface ResolucionNoVendido {
  opcion: "sortear_de_nuevo" | "devolver_a_compradores";
  nota?: string | null;
}

export interface RespuestaContracargo {
  evidencias: string[];
}

export interface RespuestaEstimada {
  etiqueta: string;
  en: string;
  texto: string;
  pie: string;
}

/**
 * A5 · Registrar la respuesta del operador. Autorizada pide `numero`; con observaciones pide `observacion`
 * y motivo de la lista `observaciones`; negada pide motivo de la lista `negacion`.
 */
export interface RespuestaOperadorEntrada {
  tipo: "autorizada" | "con_observaciones" | "negada";
  numero?: string | null;
  fecha_resolucion?: string | null;
  vigente_hasta?: string | null;
  observacion?: string | null;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  documento_ref?: string | null;
}

/** Ensayo · El operador simulado responde a una rifa radicada que espera respuesta. */
export interface RespuestaSimuladaEntrada {
  tipo: "autorizada" | "con_observaciones" | "negada" | "sin_respuesta";
  /** Días hábiles desde el radicado (0, 5, 15, 16…) */
  demora_dias?: number;
  /** true: además la registra (como «respuesta-operador») */
  registrar?: boolean;
}

export interface ResultadoBanco {
  resultado?: "pagada" | "devuelta";
  motivo?: string | null;
  evento_id?: string | null;
}

/** C7 (pagada), C8 (pago fallido o reserva vencida) o «Estamos confirmando tu pago». */
export interface ResultadoCompra {
  tipo: "boletos_emitidos" | "confirmando_pago" | "reserva_activa" | "pago_fallido" | "reserva_vencida" | "reserva_cancelada";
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
  resultado?: "hecha" | "fallida";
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
  fecha_sorteo: string;
  intento: number;
  estado: "esperando_sorteo" | "confirmando" | "confirmado";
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
  confirmado_en: string | null;
  confirmado_por: string | null;
  mensaje: string | null;
  nuevo_sorteo: SorteoProgramado | null;
  tus_numeros?: NumeroPropio[] | null;
  ganaste?: boolean | null;
}

export interface ResultadoSimulado {
  resultado: "aprobado" | "rechazado";
}

export interface ResultadoSorteoPublico {
  numero_premio_mayor: string | null;
  serie: string | null;
  numero_ganador: number | null;
  numero_ganador_texto: string | null;
  confirmado_en: string | null;
}

export interface ResumenCola {
  pendientes: number;
  /** null si la cola no tiene plazo definido en los parámetros */
  vencen_hoy: number | null;
  vencidos?: number | null;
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
  fecha_sorteo: string | null;
  sorteo_texto: string | null;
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
  creada_en: string;
  actualizada_en: string;
  enviada_en: string | null;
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
  autorizada_en: string | null;
  linea_tiempo: HitoSalida[];
  sello: SelloSalida;
  cupo: CupoSalida;
  acciones: AccionesSalida;
  /** «https://…/r/RF-00200» */
  enlace?: string | null;
  /** DELETE /rifador/rifas/{codigo} está permitido */
  puede_descartar?: boolean;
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

/** Una fila de «Mis rifas». */
export interface RifaFila {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
  fecha_sorteo: string | null;
  cantidad_boletos: number | null;
  vendidos: number;
  actualizada_en: string;
}

export interface RifaInicio {
  codigo: string;
  nombre: string | null;
  estado: string;
  estado_visible: string;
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
  fecha_sorteo: string | null;
  enviada_en: string | null;
  /** «4 de 6 cumplen» */
  reglas: string;
  rifador_codigo?: string | null;
  loteria_codigo?: string | null;
  /** Claves del chequeo que no cumplen */
  reglas_que_fallan?: string[];
  vendidos?: number;
  /** Supuesto: alto con 2 o más reglas que fallan, medio con 1, bajo con 0 */
  riesgo?: "alto" | "medio" | "bajo" | null;
  /** En revisión: llegada a revisión + 72 h. Aprobada: 2 días hábiles desde la aprobación, 18:00 */
  vence?: string | null;
  responsable?: Record<string, unknown> | null;
  modo_operador?: string | null;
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
  expira_en: string;
  /** Intentos para escribir el código */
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
  expira_inactividad: string;
  usuario: UsuarioPublico;
}

/** R8 · Simulador público. */
export interface SimulacionEntrada {
  cantidad: number;
  precio: number;
  valor_premio: number;
  poliza?: "aliada" | "propia";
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
  /** Texto cuando no cumple el 40 % y se ocultan las cuentas */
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
  fecha_sorteo_loteria?: string | null;
}

export interface SolicitudCodigo {
  canal: "correo" | "celular";
  destino: string;
}

export interface SolicitudContacto {
  canal: "correo" | "celular";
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
  canal: "correo" | "celular";
  destino: string;
  codigo: string;
  app?: "compradores" | "rifadores" | "panel";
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
  escenario?: "aprobada" | "revision_manual" | "rechazada" | null;
  motivo_codigo?: string | null;
}

export interface SorteoDetalle {
  id: string;
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria: string;
  fecha_sorteo: string;
  intento: number;
  cifras: number;
  estado: string;
  resultado: string | null;
  fuentes_capturadas: number;
  coinciden: boolean | null;
  /** Del reporte previo; antes del reporte, los de hoy */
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
  confirmado_en: string | null;
  siguiente_intento: SorteoProgramado | null;
  mensaje: string | null;
  anteriores?: CapturaAnterior[];
  correccion?: CorreccionResumen | null;
}

/** R9 · Sorteo. */
export interface SorteoEntrada {
  loteria?: string | null;
  fecha?: string | null;
}

export interface SorteoFicha {
  fecha_sorteo: string | null;
  fecha_texto: string | null;
  /** «Faltan 46 días» */
  faltan: string | null;
  loteria: app__modulos__rifas__esquemas__LoteriaSalida | null;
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
  fecha_sorteo: string;
}

export interface SorteoResumen {
  id: string;
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria: string;
  fecha_sorteo: string;
  intento: number;
  cifras: number;
  estado: string;
  resultado: string | null;
  fuentes_capturadas: number;
  coinciden: boolean | null;
  /** Del reporte previo; antes del reporte, los de hoy */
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
  fecha_sorteo: string | null;
  cierre_ventas_en: string | null;
  cierre: CierreRifador | null;
  reporte_previo: ReportePrevioRifador | null;
  regla: string | null;
  regla_no_vendido: string | null;
  resultado: ResultadoPublico | null;
  ganador: GanadorRifador | null;
  ganador_entrega?: GanadorEntrega | null;
  ventas_cerradas_en?: string | null;
  resultado_publicado_en?: string | null;
}

export interface SorteoSalida {
  loteria: app__modulos__rifas__esquemas__LoteriaSalida | null;
  fecha_sorteo: string | null;
  /** «Viernes 15/01/2027 · 23:00» */
  fecha_texto: string | null;
  cierre_ventas_en: string | null;
  cierre_texto: string | null;
  /** «Últimas tres cifras del premio mayor» */
  ganador: string | null;
  como_se_elige: string | null;
  ejemplo: string | null;
  rango: string | null;
  regla_no_vendido: string | null;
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
  comprado_en?: string | null;
  /** Valor pagado por el boleto, en pesos */
  valor?: number | null;
  /** «Laura R.» */
  titular?: string | null;
}

export interface TamanoSalida {
  /** Boletos de la rifa (potencia de 10) */
  cantidad: number;
  /** Cifras del número de boleto y del número ganador */
  cifras: number;
  /** Ancho con que se muestran los números (ceros a la izquierda) */
  ancho_numero: number;
  primer_numero: string;
  ultimo_numero: string;
  /** Partes del resultado que forman el ganador, de la más significativa */
  regla: Record<string, unknown>;
  regla_texto: string;
  /** «habilitado» o «por_validar» */
  estado: string;
  /** Si en este entorno se pueden crear rifas de este tamaño */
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
  /** Cierre de ventas (ISO) */
  cierre_ventas_en?: string | null;
  reservados?: number;
  estado?: string;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
  /** Código de la lista única de categorías */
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
  creado_en: string;
  respondido_en: string | null;
}

/** Dónde está la persona al comprar (Coljuegos 2025 §3.3.2.1). La da el dispositivo (GPS o red). */
export interface UbicacionCompra {
  latitud: number;
  longitud: number;
  /** Radio de precisión en metros */
  precision_m?: number | null;
  /** Hora del dispositivo al tomarla, con zona */
  capturada_en?: string | null;
}

export interface UbicacionSalida {
  municipio: MunicipioSalida | null;
  /** limite_oficial | cabecera_mas_cercana | fuera_de_cobertura */
  metodo: string;
  /** null = no se puede asegurar con el método aproximado */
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
  /** Alias del comprador, o «Comprador» si no tiene */
  alias: string;
  /** «Laura R.» */
  nombre_publico: string;
  /** «0427, 0428» con el ancho del tamaño */
  numeros: string;
  cantidad: number;
  total: number;
  /** pse | tarjeta | nequi | daviplata (null si no hubo pago en línea) */
  medio: string | null;
  medio_visible: string | null;
  hora: string;
}

export interface VentasDia {
  /** Día en hora de Bogotá */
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
  actualizado_en: string;
  emitidos: number;
  hoy: VentasRifaHoy;
  total: VentasRifaTotal;
  compradores_distintos: number;
  /** Los últimos 7 días, del más antiguo a hoy (con ceros) */
  por_dia: VentasDia[];
  reservados_ahora: number;
  proxima_reserva_vence: string | null;
}

export interface VentasRifaTotal {
  boletos: number;
  recaudo: number;
  /** Vendidos sobre emitidos, en % entero (64) */
  porcentaje: number;
}

export interface Verificacion {
  resultado: "valido" | "anulado";
  titulo: string;
  codigo: string;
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
  anulado_en?: string | null;
  anulado_texto?: string | null;
  motivo_anulacion?: string | null;
  texto?: string | null;
  /** El código sin el prefijo «ENSAYO-» */
  codigo_corto?: string | null;
  rifa_codigo?: string | null;
  cantidad_boletos?: number | null;
  vendidos?: number | null;
  cierre_ventas_en?: string | null;
  fecha_sorteo?: string | null;
  loteria?: string | null;
  /** «las 3 últimas cifras del número del premio mayor» */
  regla?: string | null;
  /** Cifras que cuentan para ganar */
  cifras?: number | null;
  /** Cifras con que se muestra el número (0427 → 4) */
  ancho_numero?: number | null;
  usa_serie?: boolean | null;
  /** Resultado confirmado (`resultado` ya es «valido» o «anulado») */
  resultado_sorteo?: ResultadoSorteoPublico | null;
  comprado_en?: string | null;
  rifador_id?: string | null;
}

export interface VerificacionPanel {
  id: string;
  rifador_id: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  representante_nombre: string | null;
  tipo_persona: string;
  tipo_persona_visible: string;
  documento: string;
  ciudad: string | null;
  enviada_en: string;
  vence_en: string | null;
  resultado_proveedor: string;
  resultado_proveedor_visible: string;
  modalidad: string;
  biometria_autorizada: boolean;
  estado: string;
  estado_visible: string;
  motivo_codigo: string | null;
  motivo: string | null;
  resuelta_en: string | null;
  /** Derivado del resultado del proveedor (supuesto): rechazada → alto, revisión manual → medio, aprobada → bajo */
  riesgo?: string | null;
  /** Solo en rechazadas: si el rifador puede corregir y enviar de nuevo */
  permitir_nuevo_intento?: boolean | null;
}

/** Todos los esquemas del contrato, por nombre. */
export interface Esquemas {
  AccionesSalida: AccionesSalida;
  AccionPanelSalida: AccionPanelSalida;
  AccionSalida: AccionSalida;
  AccionTramiteSalida: AccionTramiteSalida;
  Aceptacion: Aceptacion;
  AceptarConsentimiento: AceptarConsentimiento;
  ActaEntrada: ActaEntrada;
  ActorEvento: ActorEvento;
  AjusteReloj: AjusteReloj;
  app__modulos__catalogo__rutas__LoteriaSalida: app__modulos__catalogo__rutas__LoteriaSalida;
  app__modulos__dinero_entrega__rutas__DecisionVerificacion: app__modulos__dinero_entrega__rutas__DecisionVerificacion;
  app__modulos__rifadores__esquemas__DecisionVerificacion: app__modulos__rifadores__esquemas__DecisionVerificacion;
  app__modulos__rifas__esquemas__LoteriaSalida: app__modulos__rifas__esquemas__LoteriaSalida;
  AprobacionCorreccion: AprobacionCorreccion;
  AprobacionDinero: AprobacionDinero;
  AprobacionSalida: AprobacionSalida;
  ArchivoSalida: ArchivoSalida;
  AvisoInicio: AvisoInicio;
  Banda: Banda;
  Bloque: Bloque;
  BoletoCompacto: BoletoCompacto;
  BoletoGanadorPanel: BoletoGanadorPanel;
  BusquedaNumero: BusquedaNumero;
  CambiosCuenta: CambiosCuenta;
  CampoLeidoSalida: CampoLeidoSalida;
  CapturaAnterior: CapturaAnterior;
  CapturaSalida: CapturaSalida;
  CatalogoCategorias: CatalogoCategorias;
  CatalogoSalida: CatalogoSalida;
  CategoriaSalida: CategoriaSalida;
  Cierre: Cierre;
  CierreRifador: CierreRifador;
  CierreSalida: CierreSalida;
  CodigoEnviado: CodigoEnviado;
  CompradorPanel: CompradorPanel;
  ConceptoSimulacion: ConceptoSimulacion;
  ConfirmacionCompra: ConfirmacionCompra;
  ConfirmacionContacto: ConfirmacionContacto;
  Consentimiento: Consentimiento;
  ConsentimientoDeCuenta: ConsentimientoDeCuenta;
  ConsentimientoRegistrado: ConsentimientoRegistrado;
  Conteos: Conteos;
  ConteosEnVivo: ConteosEnVivo;
  ConteosSalida: ConteosSalida;
  ContracargoSimulado: ContracargoSimulado;
  Contrapropuesta: Contrapropuesta;
  CorreccionResumen: CorreccionResumen;
  CorreoPedido: CorreoPedido;
  CorteSimulado: CorteSimulado;
  CuentaBancariaRespuesta: CuentaBancariaRespuesta;
  CuentaDestino: CuentaDestino;
  CuentaEliminada: CuentaEliminada;
  CuentaSalida: CuentaSalida;
  CupoInicio: CupoInicio;
  CupoSalida: CupoSalida;
  DatoComprobante: DatoComprobante;
  DatosComprador: DatosComprador;
  DatosJugadorEntrada: DatosJugadorEntrada;
  DatosJugadorSalida: DatosJugadorSalida;
  DecisionEntrada: DecisionEntrada;
  DecisionRespuesta: DecisionRespuesta;
  Declaracion: Declaracion;
  DepartamentoSalida: DepartamentoSalida;
  DesistimientoEntrada: DesistimientoEntrada;
  DetalleBoleto: DetalleBoleto;
  DetalleError: DetalleError;
  DetalleReserva: DetalleReserva;
  DiaCalendario: DiaCalendario;
  DiasHabiles: DiasHabiles;
  Diferencia: Diferencia;
  DispositivoEntrada: DispositivoEntrada;
  DispositivoSalida: DispositivoSalida;
  DobleAprobacion: DobleAprobacion;
  DocumentoRifador: DocumentoRifador;
  DocumentosRespuesta: DocumentosRespuesta;
  EnvioVerificacion: EnvioVerificacion;
  ErrorRespuesta: ErrorRespuesta;
  EscenarioSalida: EscenarioSalida;
  EstadoBoleto: EstadoBoleto;
  EstadoDePago: EstadoDePago;
  EstadoRifa: EstadoRifa;
  EstadoVacio: EstadoVacio;
  EstadoVerificacionRespuesta: EstadoVerificacionRespuesta;
  EventoDetalle: EventoDetalle;
  EventoPanel: EventoPanel;
  EventoSalida: EventoSalida;
  EvidenciaEntrada: EvidenciaEntrada;
  EvidenciaSalida: EvidenciaSalida;
  Faltante: Faltante;
  FechaSalida: FechaSalida;
  FestivoSalida: FestivoSalida;
  FichaSalida: FichaSalida;
  FilaDato: FilaDato;
  FilaPago: FilaPago;
  FilaTramite: FilaTramite;
  FiltrosExportacion: FiltrosExportacion;
  FotosDocumento: FotosDocumento;
  FuentePublica: FuentePublica;
  GanadorEntrega: GanadorEntrega;
  GanadorRifador: GanadorRifador;
  GarantiaFila: GarantiaFila;
  GarantiasSalida: GarantiasSalida;
  GrupoBoletos: GrupoBoletos;
  GrupoSalida: GrupoSalida;
  HistorialFila: HistorialFila;
  HistorialPanel: HistorialPanel;
  Hito: Hito;
  HitoSalida: HitoSalida;
  HitoSorteo: HitoSorteo;
  InfoEntorno: InfoEntorno;
  IngresoPanel: IngresoPanel;
  InicioRespuesta: InicioRespuesta;
  Insignia: Insignia;
  InsigniaPublica: InsigniaPublica;
  Invitado: Invitado;
  LecturaCorte: LecturaCorte;
  LecturaSalida: LecturaSalida;
  LiquidacionSalida: LiquidacionSalida;
  MatrizPermisos: MatrizPermisos;
  MedioPago: MedioPago;
  MensajeBuzon: MensajeBuzon;
  MisBoletos: MisBoletos;
  Motivo: Motivo;
  MotivoAprobacion: MotivoAprobacion;
  MotivoRechazoRespuesta: MotivoRechazoRespuesta;
  MotivoSalida: MotivoSalida;
  MunicipioSalida: MunicipioSalida;
  NuevaCapturaPedida: NuevaCapturaPedida;
  NuevoInvitado: NuevoInvitado;
  NumeroConEstado: NumeroConEstado;
  NumeroPropio: NumeroPropio;
  NumerosAlAzar: NumerosAlAzar;
  NumerosEnRango: NumerosEnRango;
  NumerosEntrada: NumerosEntrada;
  NumerosRifa: NumerosRifa;
  NumerosSalida: NumerosSalida;
  OrigenCampo: OrigenCampo;
  Pagina_AprobacionSalida_: Pagina_AprobacionSalida_;
  Pagina_EventoPanel_: Pagina_EventoPanel_;
  Pagina_FilaTramite_: Pagina_FilaTramite_;
  Pagina_HistorialFila_: Pagina_HistorialFila_;
  Pagina_MunicipioSalida_: Pagina_MunicipioSalida_;
  Pagina_RifaFila_: Pagina_RifaFila_;
  Pagina_RifaPanelFila_: Pagina_RifaPanelFila_;
  Pagina_SorteoResumen_: Pagina_SorteoResumen_;
  Pagina_VentaReciente_: Pagina_VentaReciente_;
  Pagina_VerificacionPanel_: Pagina_VerificacionPanel_;
  PagoIniciado: PagoIniciado;
  PagoPanel: PagoPanel;
  PagoPrevioCreado: PagoPrevioCreado;
  PagoPrevioEntrada: PagoPrevioEntrada;
  PagoPrevioInfo: PagoPrevioInfo;
  PagoPrevioResumen: PagoPrevioResumen;
  PagoPrevioSimulado: PagoPrevioSimulado;
  PagoResumido: PagoResumido;
  ParametroSalida: ParametroSalida;
  ParametrosSalida: ParametrosSalida;
  Paso: Paso;
  PasoLineaTiempo: PasoLineaTiempo;
  PasoSalida: PasoSalida;
  PasoSegunda: PasoSegunda;
  Pausa: Pausa;
  PedidoAprobacion: PedidoAprobacion;
  PedidoCorreccion: PedidoCorreccion;
  PedidoDevolucion: PedidoDevolucion;
  PedidoExportacion: PedidoExportacion;
  PedidoNuevaCaptura: PedidoNuevaCaptura;
  Pendientes: Pendientes;
  PerfilPublicoRespuesta: PerfilPublicoRespuesta;
  PerfilRifadorRespuesta: PerfilRifadorRespuesta;
  PersonaEquipo: PersonaEquipo;
  PersonaPanel: PersonaPanel;
  PersonaRef: PersonaRef;
  PolizaEntrada: PolizaEntrada;
  PolizaSalida: PolizaSalida;
  PorcentajeUsado: PorcentajeUsado;
  Preferencias: Preferencias;
  PreferenciasEntrada: PreferenciasEntrada;
  PremioEntrada: PremioEntrada;
  PremioSalida: PremioSalida;
  Progreso: Progreso;
  Propuesta: Propuesta;
  QueCorregir: QueCorregir;
  RadicacionEntrada: RadicacionEntrada;
  ReaperturaEntrada: ReaperturaEntrada;
  RechazoAprobacion: RechazoAprobacion;
  RechazoCorreccion: RechazoCorreccion;
  RechazoSalida: RechazoSalida;
  Recibido: Recibido;
  RegistroJugador: RegistroJugador;
  Regla: Regla;
  Regla40Salida: Regla40Salida;
  ReglaChequeo: ReglaChequeo;
  Reloj: Reloj;
  ReportePrevioRifador: ReportePrevioRifador;
  ReporteSalida: ReporteSalida;
  ReservaCreada: ReservaCreada;
  ResolucionContracargo: ResolucionContracargo;
  ResolucionNoVendido: ResolucionNoVendido;
  RespuestaContracargo: RespuestaContracargo;
  RespuestaEstimada: RespuestaEstimada;
  RespuestaOperadorEntrada: RespuestaOperadorEntrada;
  RespuestaSimuladaEntrada: RespuestaSimuladaEntrada;
  ResultadoBanco: ResultadoBanco;
  ResultadoCompra: ResultadoCompra;
  ResultadoDevolucion: ResultadoDevolucion;
  ResultadoNotificacion: ResultadoNotificacion;
  ResultadoPublico: ResultadoPublico;
  ResultadoSimulado: ResultadoSimulado;
  ResultadoSorteoPublico: ResultadoSorteoPublico;
  ResumenCola: ResumenCola;
  ResumenCompra: ResumenCompra;
  ResumenEnvios: ResumenEnvios;
  ResumenRifa: ResumenRifa;
  ResumenSalida: ResumenSalida;
  Retiro: Retiro;
  RifaDetalle: RifaDetalle;
  RifadorFicha: RifadorFicha;
  RifadorPanel: RifadorPanel;
  RifadorTarjeta: RifadorTarjeta;
  RifaFila: RifaFila;
  RifaInicio: RifaInicio;
  RifaPanelDetalle: RifaPanelDetalle;
  RifaPanelFila: RifaPanelFila;
  SegundaAprobacion: SegundaAprobacion;
  SegundoFactor: SegundoFactor;
  SegundoFactorEnviado: SegundoFactorEnviado;
  SelloFila: SelloFila;
  SelloSalida: SelloSalida;
  SeparacionFunciones: SeparacionFunciones;
  SesionAbierta: SesionAbierta;
  SesionPanel: SesionPanel;
  SimulacionEntrada: SimulacionEntrada;
  SimulacionSalida: SimulacionSalida;
  SolicitudCaptura: SolicitudCaptura;
  SolicitudCodigo: SolicitudCodigo;
  SolicitudContacto: SolicitudContacto;
  SolicitudCuentaBancaria: SolicitudCuentaBancaria;
  SolicitudIngreso: SolicitudIngreso;
  SolicitudPago: SolicitudPago;
  SolicitudPerfilPublico: SolicitudPerfilPublico;
  SolicitudRegistro: SolicitudRegistro;
  SolicitudReserva: SolicitudReserva;
  SolicitudVerificacion: SolicitudVerificacion;
  SorteoDetalle: SorteoDetalle;
  SorteoEntrada: SorteoEntrada;
  SorteoFicha: SorteoFicha;
  SorteoProgramado: SorteoProgramado;
  SorteoResumen: SorteoResumen;
  SorteoRifador: SorteoRifador;
  SorteoSalida: SorteoSalida;
  Talon: Talon;
  TamanoSalida: TamanoSalida;
  TareaInicio: TareaInicio;
  TarjetaRifa: TarjetaRifa;
  TramitePanel: TramitePanel;
  TramiteSalida: TramiteSalida;
  UbicacionCompra: UbicacionCompra;
  UbicacionSalida: UbicacionSalida;
  UsuarioPublico: UsuarioPublico;
  VentaReciente: VentaReciente;
  VentasDia: VentasDia;
  VentasHoy: VentasHoy;
  VentasRifaHoy: VentasRifaHoy;
  VentasRifaRespuesta: VentasRifaRespuesta;
  VentasRifaTotal: VentasRifaTotal;
  Verificacion: Verificacion;
  VerificacionPanel: VerificacionPanel;
}

/** Método y ruta de cada operación del contrato («GET /admin/rifas/{codigo}»). */
export const RUTAS_CONTRATO: readonly string[] = [
  "DELETE /acceso/sesiones/actual",
  "DELETE /admin/finanzas/desembolsos/{codigo}/retencion",
  "DELETE /admin/finanzas/devoluciones/{codigo}/retencion",
  "DELETE /archivos/{referencia}",
  "DELETE /reservas/{reserva_id}",
  "DELETE /rifador/rifas/{codigo}",
  "DELETE /rifador/rifas/{codigo}/evidencias/{evidencia_id}",
  "DELETE /usuarios/yo",
  "DELETE /usuarios/yo/dispositivos/{token}",
  "GET /admin/aprobaciones",
  "GET /admin/aprobaciones/acciones",
  "GET /admin/aprobaciones/{ident}",
  "GET /admin/bitacora",
  "GET /admin/bitacora/eventos",
  "GET /admin/bitacora/eventos/{evento_id}",
  "GET /admin/bitacora/integridad",
  "GET /admin/entregas",
  "GET /admin/entregas/{codigo}",
  "GET /admin/equipo",
  "GET /admin/finanzas/conciliacion",
  "GET /admin/finanzas/conciliacion/{codigo}",
  "GET /admin/finanzas/contracargos",
  "GET /admin/finanzas/contracargos/{codigo}",
  "GET /admin/finanzas/desembolsos",
  "GET /admin/finanzas/desembolsos/{codigo}",
  "GET /admin/finanzas/devoluciones",
  "GET /admin/finanzas/devoluciones/{codigo}",
  "GET /admin/finanzas/libro",
  "GET /admin/finanzas/resumen",
  "GET /admin/motivos",
  "GET /admin/operador/modo",
  "GET /admin/operador/tramites",
  "GET /admin/pendientes",
  "GET /admin/permisos",
  "GET /admin/piloto/envios",
  "GET /admin/piloto/invitados",
  "GET /admin/rifas",
  "GET /admin/rifas/{codigo}",
  "GET /admin/rifas/{codigo}/ganador-no-vendido",
  "GET /admin/rifas/{codigo}/liquidacion",
  "GET /admin/sorteos",
  "GET /admin/sorteos/calendario",
  "GET /admin/sorteos/{sorteo_id}",
  "GET /admin/tramites",
  "GET /admin/verificaciones",
  "GET /archivos/{referencia}",
  "GET /archivos/{referencia}/contenido",
  "GET /boletos",
  "GET /boletos/{boleto_id}",
  "GET /calendario/festivos",
  "GET /categorias",
  "GET /categorias/catalogo",
  "GET /cuenta/consentimientos",
  "GET /cuenta/jugador",
  "GET /ensayo/buzon",
  "GET /ensayo/reloj",
  "GET /entorno",
  "GET /loterias",
  "GET /loterias/{codigo}/fechas",
  "GET /municipios",
  "GET /municipios/departamentos",
  "GET /municipios/ubicacion",
  "GET /municipios/{codigo}",
  "GET /pagos/{referencia}",
  "GET /parametros",
  "GET /piloto/consentimiento",
  "GET /premios",
  "GET /premios/{boleto_id}",
  "GET /reservas/{reserva_id}",
  "GET /reservas/{reserva_id}/resultado",
  "GET /rifador/cuenta-bancaria",
  "GET /rifador/documentos",
  "GET /rifador/historial",
  "GET /rifador/inicio",
  "GET /rifador/perfil",
  "GET /rifador/perfil-publico",
  "GET /rifador/rifas",
  "GET /rifador/rifas/{codigo}",
  "GET /rifador/rifas/{codigo}/desembolso",
  "GET /rifador/rifas/{codigo}/entrega",
  "GET /rifador/rifas/{codigo}/liquidacion",
  "GET /rifador/rifas/{codigo}/resumen",
  "GET /rifador/rifas/{codigo}/sorteo",
  "GET /rifador/rifas/{codigo}/ventas",
  "GET /rifador/rifas/{codigo}/ventas/recientes",
  "GET /rifador/verificacion",
  "GET /rifas",
  "GET /rifas/{codigo}",
  "GET /rifas/{codigo}/conteos",
  "GET /rifas/{codigo}/garantias",
  "GET /rifas/{codigo}/numeros",
  "GET /rifas/{codigo}/numeros/azar",
  "GET /rifas/{codigo}/numeros/eventos",
  "GET /rifas/{codigo}/numeros/rango",
  "GET /rifas/{codigo}/numeros/{numero}",
  "GET /rifas/{codigo}/resultado",
  "GET /salud",
  "GET /tamanos-rifa",
  "GET /usuarios/yo",
  "GET /usuarios/yo/cuenta",
  "GET /usuarios/yo/notificaciones",
  "GET /verificador/{codigo}",
  "PATCH /rifador/perfil-publico",
  "PATCH /usuarios/yo",
  "POST /acceso/codigos",
  "POST /acceso/panel/ingreso",
  "POST /acceso/panel/segundo-factor",
  "POST /acceso/sesiones",
  "POST /admin/aprobaciones",
  "POST /admin/aprobaciones/{ident}/aprobacion",
  "POST /admin/aprobaciones/{ident}/cancelacion",
  "POST /admin/aprobaciones/{ident}/rechazo",
  "POST /admin/bitacora/exportaciones",
  "POST /admin/entregas/{codigo}/cierre",
  "POST /admin/entregas/{codigo}/correccion",
  "POST /admin/entregas/{codigo}/incumplimiento",
  "POST /admin/entregas/{codigo}/pausa",
  "POST /admin/entregas/{codigo}/reanudacion",
  "POST /admin/entregas/{codigo}/verificacion/decision",
  "POST /admin/finanzas/conciliacion/{codigo}/cierre",
  "POST /admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}",
  "POST /admin/finanzas/contracargos/{codigo}/aceptacion",
  "POST /admin/finanzas/contracargos/{codigo}/respuesta",
  "POST /admin/finanzas/cortes",
  "POST /admin/finanzas/desembolsos/{codigo}/aprobacion",
  "POST /admin/finanzas/desembolsos/{codigo}/retencion",
  "POST /admin/finanzas/desembolsos/{codigo}/solicitud",
  "POST /admin/finanzas/devoluciones",
  "POST /admin/finanzas/devoluciones/{codigo}/aprobacion",
  "POST /admin/finanzas/devoluciones/{codigo}/reintento",
  "POST /admin/finanzas/devoluciones/{codigo}/retencion",
  "POST /admin/piloto/consentimientos/consulta",
  "POST /admin/piloto/invitados",
  "POST /admin/piloto/invitados/retiro",
  "POST /admin/rifas/{codigo}/cierre-ventas",
  "POST /admin/rifas/{codigo}/decision",
  "POST /admin/rifas/{codigo}/desistimiento",
  "POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion",
  "POST /admin/rifas/{codigo}/liquidacion",
  "POST /admin/rifas/{codigo}/radicacion",
  "POST /admin/rifas/{codigo}/reapertura",
  "POST /admin/rifas/{codigo}/reapertura/aprobacion",
  "POST /admin/rifas/{codigo}/reapertura/rechazo",
  "POST /admin/rifas/{codigo}/reporte-previo",
  "POST /admin/rifas/{codigo}/respuesta-operador",
  "POST /admin/sorteos/{sorteo_id}/capturas",
  "POST /admin/sorteos/{sorteo_id}/confirmacion",
  "POST /admin/sorteos/{sorteo_id}/correccion",
  "POST /admin/sorteos/{sorteo_id}/correccion/aprobacion",
  "POST /admin/sorteos/{sorteo_id}/correccion/rechazo",
  "POST /admin/sorteos/{sorteo_id}/pedidos-captura",
  "POST /admin/verificaciones/{verificacion_id}/decision",
  "POST /archivos",
  "POST /cuenta/consentimientos/retiro",
  "POST /cuenta/jugador/confirmacion",
  "POST /cuenta/jugador/lecturas",
  "POST /dinero/avisos/banco",
  "POST /dinero/avisos/pasarela",
  "POST /ensayo/banco/{codigo}/resultado",
  "POST /ensayo/operador/{codigo}/respuesta",
  "POST /ensayo/pasarela/contracargos",
  "POST /ensayo/pasarela/contracargos/{codigo}/resultado",
  "POST /ensayo/pasarela/corte",
  "POST /ensayo/pasarela/devoluciones/{codigo}/resultado",
  "POST /ensayo/pasarela/{referencia}/resultado",
  "POST /pasarela/notificaciones",
  "POST /piloto/consentimientos",
  "POST /premios/{boleto_id}/entrega/aceptacion",
  "POST /premios/{boleto_id}/entrega/contrapropuesta",
  "POST /premios/{boleto_id}/recibido",
  "POST /premios/{boleto_id}/verificacion",
  "POST /reservas/{reserva_id}/asociacion",
  "POST /reservas/{reserva_id}/pagos",
  "POST /rifador/registro",
  "POST /rifador/rifas",
  "POST /rifador/rifas/{codigo}/entrega/aceptacion",
  "POST /rifador/rifas/{codigo}/entrega/acta",
  "POST /rifador/rifas/{codigo}/entrega/propuesta",
  "POST /rifador/rifas/{codigo}/evidencias",
  "POST /rifador/rifas/{codigo}/pago-previo",
  "POST /rifador/rifas/{codigo}/publicacion",
  "POST /rifador/rifas/{codigo}/reenvio",
  "POST /rifador/verificacion",
  "POST /rifas/{codigo}/reservas",
  "POST /simulaciones",
  "POST /usuarios/yo/contacto",
  "POST /usuarios/yo/contacto/confirmacion",
  "POST /usuarios/yo/dispositivos",
  "PUT /cuenta/jugador",
  "PUT /ensayo/reloj",
  "PUT /premios/{boleto_id}/declaracion",
  "PUT /rifador/cuenta-bancaria",
  "PUT /rifador/rifas/{codigo}/entrega/declaracion-ganador",
  "PUT /rifador/rifas/{codigo}/numeros",
  "PUT /rifador/rifas/{codigo}/poliza",
  "PUT /rifador/rifas/{codigo}/premio",
  "PUT /rifador/rifas/{codigo}/sorteo",
  "PUT /usuarios/yo/datos",
  "PUT /usuarios/yo/notificaciones",
];
