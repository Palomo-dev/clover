/**
 * GENERADO, no editar. Sale de `../../docs/api/openapi.json` y `../../docs/api/ESTADO.md` con
 * `npm run contrato` (herramientas/generar-contrato.mjs). Para cambiarlo, regenera el contrato del backend.
 *
 * Clover API 0.1.0 · OpenAPI 3.1.0
 * 612 esquemas · 775 operaciones (716 «listo») · 0 rutas pendientes
 */

// ---- Esquemas (components.schemas) ----

export interface AbrirConversacion {
  /** uuid o código «US-100214» de la otra persona. */
  usuario_id?: string | null;
  /** Rifa de la que hablan; sin usuario_id, la contraparte es su rifador. */
  rifa_codigo?: string | null;
}

export type Accion = 'pendiente' | 'solo_anotada' | 'aprobada_sola' | 'lista_para_aprobar' | 'a_una_persona' | 'frenada' | 'descartada';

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
  /** «Enviar a revisión» sin pago (nivel verificada) */
  puede_enviar: boolean;
  puede_reenviar: boolean;
  puede_publicar: boolean;
}

export interface Aceptacion {
  /** Solo la ve el rifador, para esta entrega. */
  direccion?: string | null;
}

/** Hace falta cuando quien ganó propuso primero: el rifador no ha dicho quién entrega ni dónde. */
export interface AceptacionRifador {
  lugar?: string | null;
  quien_entrega?: string | null;
  telefono?: string | null;
}

export interface AceptacionSalida {
  clave: string;
  version: string;
  idioma: string;
  pais: string;
  huella: string;
  /** Fecha y hora ISO 8601. */
  aceptado_en: string;
}

export interface AceptarConsentimiento {
  correo: string;
  version: string;
  canal: 'web_compradores' | 'web_rifadores' | 'movil_compradores' | 'movil_rifadores' | 'panel';
}

/**
 * A4 · Aceptar un papel que no cumple su regla. Queda a nombre de quien lo pide y otra persona lo confirma.
 * Motivos de la lista `aceptar_papel_premio`.
 */
export interface AceptarPapelEntrada {
  regla: string;
  motivo_codigo?: string | null;
  /** «Explica por qué» */
  motivo_detalle?: string | null;
}

export interface AceptarTexto {
  clave: 'terminos' | 'terminos-rifadores' | 'politica-datos';
  /** La que leyó: si ya hay otra, responde 409. */
  version: string;
  /** En el que la leyó. Sin él, el de la petición. */
  idioma?: ('es' | 'en' | 'pt') | null;
}

export interface ActaDeClover {
  /** Acta firmada por los dos (PDF, propósito «acta_entrega») */
  acta_ref: string;
  /** Foto del premio entregado (propósito «foto_entrega») */
  foto_ref: string;
  serial?: string | null;
  lugar?: string | null;
  /** Si quien ganó la firmó en papel. */
  declaracion_ref?: string | null;
  /** Factura (propósito «cotizacion_respaldo») */
  factura_ref?: string | null;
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

export interface ActividadSalida {
  mes: string;
  moneda: string;
  gastado: number;
  meses: MesGastado[];
  compras: CompraSalida[];
  siempre: SiempreSalida;
}

export interface ActorEvento {
  id: string;
  codigo: string | null;
  nombre: string;
  clave: string | null;
  roles: string[];
}

export interface AgendaVideollamada {
  /** Con zona horaria; sin ella se toma la hora de Colombia. Fecha y hora ISO 8601. */
  cuando: string;
  /** Enlace https de la sala. */
  enlace: string;
}

export interface AjusteReloj {
  /** Instante al que se lleva el reloj. Fecha y hora ISO 8601. */
  adelantar_hasta?: string | null;
  /** true: vuelve a la hora real. */
  reiniciar?: boolean;
}

export interface Ajustes {
  silenciada?: boolean | null;
  archivada?: boolean | null;
  no_leida?: boolean | null;
  /** Solo grupos: que salga en mi perfil, si muestro mis grupos. */
  en_perfil?: boolean | null;
}

/** Solo lo que cambia. */
export interface AjustesPagos {
  /** Por medio, cuántos de cada 100 a cada pasarela. `null` en un medio: vuelve a la configuración. */
  reparto?: (Record<string, Record<string, number> | null>) | null;
  llave_activa?: boolean | null;
  bancolombia_activo?: boolean | null;
  espera_minutos?: number | null;
  gracia_minutos?: number | null;
}

export type Ancho = 320 | 800 | 1600;

export interface Apelar {
  texto: string;
}

export interface Aporte {
  valor: number;
  referencia: string;
  motivo_codigo: string;
  motivo_detalle: string;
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

export interface AprobarPremioEntrada {
  /** Obligatorias en una rifa «verificada»: las de ese premio. */
  comprobaciones?: ComprobacionPremioEntrada[] | null;
  /** Obligatoria (20 caracteres) si la revisión automática lo frenó. */
  explicacion?: string | null;
}

export interface ArchivoDePrueba {
  /** Foto, video o comprobante (propósito «prueba_regalo») */
  archivo_ref: string;
  /** Al recibirse, Clover lo cuenta en el canal: alias y qué fue, sin el comprobante. */
  mostrar_en_canal?: boolean;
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

export type Area = 'identidad' | 'papeles' | 'videos' | 'rifas' | 'fotos';

export interface ArregloSalida {
  clave: 'bajar_precio' | 'agregar_premio' | 'menos_boletos';
  texto: string;
  valor: number;
}

export interface Asignacion {
  /** Código US-… o usuario del panel; vacío = tomarlo tú. */
  responsable?: string | null;
}

export interface AutoexclusionNueva {
  plazo: '6_meses' | '1_ano' | 'sin_fecha';
  /** El que llegó al correo. */
  codigo: string;
  origen?: 'app' | 'web' | 'asistente';
}

export interface AutoexclusionSalida {
  codigo: string;
  plazo: '6_meses' | '1_ano' | 'sin_fecha';
  plazo_texto: string;
  desde: string;
  /** Vacío: sin fecha. */
  hasta: string | null;
  hasta_texto: string | null;
  dias_restantes: number | null;
  /** Se cumplió el plazo. Sigue activa hasta que la persona pida volver. */
  cumplida: boolean;
  puede_pedir_volver: boolean;
  volver_desde: string;
  regreso: RegresoSalida | null;
  constancia: string;
}

export interface Autor {
  tipo: 'inteligencia_artificial' | 'persona' | 'equipo';
  nombre: string;
  etiqueta: string | null;
}

/** A quién le corresponde autorizar la rifa según dónde se vende. */
export interface AutoridadSalida {
  clave: 'alcaldia' | 'loteria_bogota' | 'sociedad_departamental' | 'coljuegos';
  /** «Alcaldía de Medellín» */
  nombre: string;
  /** Para una frase: «la Alcaldía de Medellín» */
  texto: string;
}

/** Referencias de lo que ya sirvió y falta enviar; null en lo que hay que tomar. */
export interface AvanceSalida {
  frente: string | null;
  respaldo: string | null;
  /** Solo mientras se pueda usar: una hora desde que se terminó la prueba. */
  selfie: string | null;
}

export interface AvisoInicio {
  codigo: string;
  texto: string;
  enlace: string;
  pantalla: string;
}

export interface AvisoSalida {
  /** UUID. */
  id: string;
  /** compra_aprobada, ganaste, resultado, mensaje, venta, revision_rifa…. */
  tipo: string;
  /** boleto, regalo, corona, reloj, cadena, persona, campana, chat, video, plata, escudo o alerta. */
  icono: string;
  titulo: string;
  detalle: string;
  enlace: EnlaceAviso | null;
  leido: boolean;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface AvisosDePaises {
  /** Los países que pidió, por código ISO. */
  paises: string[];
}

export interface AvisosEnviados {
  avisados: number;
  terminado: boolean;
}

export interface AvisosNoLeidos {
  no_leidos: number;
}

export interface BancoPse {
  codigo: string;
  nombre: string;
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

export interface Body_leer_qr_admin_finanzas_breb_llave_qr_post {
  /** JPG o PNG. */
  archivo: string;
}

export interface Body_subir_extracto_admin_finanzas_breb_extracto_post {
  /** Como lo entrega el banco. No se guarda. */
  archivo: string;
  /** Primer día que trae. Fecha ISO (AAAA-MM-DD). */
  desde: string;
  /** Último día completo que trae. Fecha ISO (AAAA-MM-DD). */
  hasta: string;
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

export interface BotonesSalida {
  dia: number[];
  semana: number[];
  mes: number[];
}

/** C4 · buscador: «0427 · Disponible» o «0427 ya se vendió. Cercanos disponibles:». */
export interface BusquedaNumero {
  numero: number;
  texto: string;
  estado: string;
  estado_texto: string;
  tuyo: boolean;
  /** Mi reserva sin pagar que lo tiene apartado. */
  reserva_id?: string | null;
  mensaje: string;
  cercanos_disponibles: number[];
  cercanos_texto: string[];
  bloque_desde: number;
}

/** Los totales de las dos listas van siempre, también con `solo`. */
export interface BusquedaSalida {
  /** Lo que se resalta en cada resultado, sin tildes y en minúsculas. */
  palabras: string[];
  /** Lo que de verdad se buscó: «labadora» → «lavadora» */
  corregido: string | null;
  rifadores: Pagina_RifadorHallado_;
  rifas: Pagina_RifaHallada_;
  /** Solo cuando no hay rifas con lo buscado. */
  parecidas: Parecidas | null;
  tu_lugar: LugarPersonaSalida;
  oculto: OcultoSalida | null;
}

export interface BusquedaTransferencias {
  pestana?: 'recibidas' | 'por_identificar' | 'valor_distinto' | 'sospechosas';
  /** Valor, nombre, comprobante o referencia del pago. */
  texto?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  desde?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  hasta?: string | null;
}

export interface Cambio {
  nueva_sancion: 'advertencia' | 'suspension';
  dias?: number | null;
  motivo_codigo: string;
  respuesta: string;
}

export interface CambioConfiguracion {
  /** parametro | loteria | tamano | categoria | permiso | rol_persona | pais. */
  seccion: string;
  /** Clave, código de lotería, categoría o país, cantidad, rol o código US-…. */
  objeto: string;
  /** parametro {valor} · loteria {habilitada?, dia_semana?, hora_sorteo?, nombre?} · tamano {estado} · categoria {estado?, nombre?, grupo?, grupo_nombre?} · permiso {permiso, dar} · rol_persona {rol} · pais {autoridad?, idioma_legal?, activo?}. */
  cambio: Record<string, unknown>;
  /** Si es futura, el cambio rige desde ese día. Fecha ISO (AAAA-MM-DD). */
  vigente_desde?: string | null;
  /** Lista «configuracion»; parámetros de ley: «norma_autoridad» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

export interface CambioFecha {
  /** Fecha y hora ISO 8601. */
  antes: string;
  /** Fecha y hora ISO 8601. */
  despues: string | null;
  motivo: string | null;
  enlace: string | null;
  acto: string | null;
  pedido_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  hecho_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  hecho_en: string;
  avisos: AvisosEnviados | null;
}

/** El sorteo pasó a otro día: la fecha que decía y por qué cambió. */
export interface CambioFechaPublico {
  /** Fecha y hora ISO 8601. */
  antes: string;
  motivo: string;
  /** El aviso de la lotería, si lo hay. */
  enlace: string | null;
}

export interface CambioLimite {
  /** Pesos al mes. */
  limite: number;
  motivo_codigo: string;
  detalle?: string | null;
}

export interface CambioRol {
  rol: 'administrador' | 'miembro';
}

export interface CambioSalida {
  quitar: boolean;
  valor: number | null;
  pedido_en: string;
  confirmar_desde: string;
  confirmar_hasta: string;
  se_puede_confirmar: boolean;
}

/** PATCH: solo cambia lo que llega. `alias` o `ciudad` en null los borran. */
export interface CambiosCuenta {
  alias?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  ciudad?: string | null;
  intereses?: string[] | null;
  /** es, en o pt; null quita la preferencia. */
  idioma?: string | null;
  /** Uno activo de `GET /paises`. */
  pais?: string | null;
}

export interface CambiosGrupo {
  nombre?: string | null;
  descripcion?: string | null;
  foto_ref?: string | null;
  enlace_activo?: boolean | null;
  entrada?: ('invitacion' | 'seguidores') | null;
  publico?: boolean | null;
  categoria?: string | null;
}

export interface CampoLeidoSalida {
  campo: string;
  valor: string | null;
  confianza: number;
  fuente: 'codigo_barras' | 'zona_lectura_mecanica' | 'texto_impreso' | 'no_leido';
}

export interface CampoPorCorregir {
  /** «nit», «cedula» o «destino» */
  campo: string;
  codigo: string;
  mensaje: string;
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
  capturado_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  capturado_en: string | null;
  /** Fecha y hora ISO 8601. */
  reemplazada_en: string;
  reemplazada_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  motivo: 'nueva_captura' | 'nueva_lectura' | 'correccion';
}

export interface CapturaSalida {
  fuente: number;
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string | null;
  evidencia_ref: string;
  /** «clover»: la leyó Clover en la página. */
  origen?: 'persona' | 'clover';
  /** Para ver la copia guardada de la página. */
  lectura_id?: string | null;
  /** Vacío si la leyó Clover. */
  capturado_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  capturado_en: string;
  numero_sorteo_loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo_loteria?: string | null;
  /** Si se pidió capturarla de nuevo: no cuenta para confirmar hasta reemplazarla. */
  nueva_captura?: NuevaCapturaPedida | null;
}

export interface CargarTexto {
  clave: 'terminos' | 'terminos-rifadores' | 'politica-datos';
  idioma: 'es' | 'en' | 'pt';
  titulo: string;
  /** «Lo importante, en corto» */
  corto: PuntoCarga[];
  puntos: PuntoCarga[];
  /** Sin ella, hoy. Una traducción lleva la del texto que vale. Fecha ISO (AAAA-MM-DD). */
  vigente_desde?: string | null;
}

export interface CasoAnterior {
  /** Fecha ISO (AAAA-MM-DD). */
  tocaba: string;
  /** Fecha ISO (AAAA-MM-DD). */
  jugo: string;
  festivo: string;
  numero_sorteo: string | null;
  lectura_id: string;
}

export interface CasoAsignado {
  tipo: string;
  objeto: string;
  responsable: app__modulos__acceso__esquemas__PersonaPanel;
  por: app__modulos__acceso__esquemas__PersonaPanel;
  motivo: Record<string, string>;
  /** Fecha y hora ISO 8601. */
  cuando: string;
  mensaje: string;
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
  /** El lugar con que se armó la lista. */
  tu_lugar: LugarPersonaSalida;
  /** La persona está en pausa o con autoexclusión: la lista sale vacía a propósito. */
  oculto?: OcultoSalida | null;
  /** Rifas con estos filtros que no se venden ahí (se ven con todas=true) */
  fuera_de_tu_lugar: number;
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

/** El certificado nuevo de una empresa, junto al vigente, para quien lo revisa. */
export interface CertificadoPanel {
  /** UUID. */
  id: string;
  estado: 'en_revision' | 'aprobada' | 'devuelta';
  estado_visible: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  nit: string | null;
  representante_nombre: string | null;
  /** null si no es un archivo subido. */
  certificado_url: string | null;
  /** El vigente del perfil; null si es este o no hay archivo. */
  certificado_actual_url: string | null;
  /** null: este certificado no se leyó. */
  lectura?: LecturaPapel[] | null;
  /** Fecha y hora ISO 8601. */
  enviada_en: string;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
  revisada_por: string | null;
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

export interface Cita {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  franja: string;
}

/** R19 · Para proponer la ciudad: la persona la deja o la cambia. */
export interface CiudadSugerida {
  /** Donde se expidió la cédula. null: no se leyó. */
  ciudad: string | null;
}

export interface ClaveSenal {
  servidor: string;
  clave: string;
}

export interface ClavesSenales {
  principal: ClaveSenal;
  alterna: ClaveSenal;
}

export interface Cobro {
  valor: number;
  /** La de la transferencia: repetirla no cobra dos veces. */
  referencia: string;
}

export interface CodigoCuentaEnviado {
  canal: string;
  /** Tapado: «la***@ejemplo.com» o «*** 4567» */
  destino: string;
  /** Por dónde más se puede pedir. */
  otros_canales: string[];
  cifras: number;
  /** Fecha y hora ISO 8601. */
  vence_en: string;
  reenviar_en_segundos: number;
  /** «terminada en 4321» */
  cuenta: string;
}

export interface CodigoDeControl {
  canal: string;
  /** Tapado: la***@ejemplo.com. */
  destino: string;
  otros_canales: string[];
  cifras: number;
  vence_en: unknown;
  reenviar_en_segundos: number;
}

export interface CodigoEnviado {
  canal: string;
  destino: string;
  /** Fecha y hora ISO 8601. */
  expira_en: string;
  /** Fecha y hora ISO 8601. */
  reenviar_desde: string;
}

export interface CodigoPago {
  /** El que llegó por mensaje de texto. */
  codigo: string;
}

export type Color = 'verde' | 'amarillo' | 'rojo';

export interface CompartirRifa {
  rifa_codigo: string;
  id_cliente?: string | null;
}

export interface Compra {
  /** «Es el mismo premio o uno equivalente» */
  mismo_o_equivalente: boolean;
  /** «Llamamos al rifador y no entregó» */
  rifador_no_entrego: boolean;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  nota?: string | null;
}

export interface CompraAlRifador {
  rifa_codigo: string;
  rifa_titulo: string | null;
  rifa_estado: string;
  boletos: number;
  /** Hasta 100, con sus ceros («0427») */
  numeros: string[];
  /** Pesos por esos boletos. */
  pagado: number;
  /** Fecha y hora ISO 8601. */
  primera_compra_en: string;
}

/** Bajar la compra mínima con la rifa en venta. */
export interface CompraMinimaEntrada {
  /** El mínimo nuevo, menor que el de ahora. 1: se quita. */
  cantidad: number;
}

/** La compra mínima y sus topes, con el texto listo para mostrar. */
export interface CompraMinimaSalida {
  /** Boletos por compra como mínimo. 1: sin mínimo. */
  cantidad: number;
  /** Hasta cuántos boletos puede pedir con este precio. 1: no se puede poner mínimo. */
  maximo: number;
  /** Lo que cuesta la compra mínima, en pesos. */
  pago_minimo: number | null;
  /** «Desde 5 boletos: $ 10.000» o «Sin compra mínima» */
  texto: string;
  cumple: boolean;
  /** Por qué no cumple. */
  mensaje: string | null;
  tope_pesos: number;
  tope_boletos: number;
}

export interface CompraSalida {
  rifa_codigo: string;
  rifa: string;
  comprada_en: string;
  numeros: string[];
  boleto_id: string;
  valor: number;
  devuelto: number;
}

/** Una persona que compró en mi rifa. Sin nombre, documento ni contacto. */
export interface CompradorDeRifa {
  /** Para distinguir las filas (varias personas pueden no tener alias) */
  clave: string;
  /** Su alias, o «Comprador» si no tiene. */
  alias: string;
  /** Ruta de su foto; null si no tiene o no la muestra. */
  foto_url: string | null;
  /** Todos sus boletos vigentes en esta rifa. */
  boletos: number;
  /** Su número, solo si tiene un boleto. */
  numero: number | null;
  /** Fecha y hora ISO 8601. */
  ultima_compra: string;
}

/** Nunca lleva nombre, teléfono, documento ni correo: el rifador solo conoce el alias. */
export interface CompradorDelChat {
  conversacion_id: string;
  /** US-… para bloquear (`PUT /bloqueos/{codigo}`) o reportar. */
  codigo: string;
  alias: string;
  /** Solo si la persona la muestra. */
  foto_url: string | null;
  /** Año. */
  en_clover_desde: number;
  te_sigue: boolean;
  /** Fecha y hora ISO 8601. */
  te_sigue_desde: string | null;
  /** «Te sigue desde el 14/11/2026» */
  te_sigue_desde_texto: string | null;
  /** Solo de tus rifas, la más reciente primero. */
  compras: CompraAlRifador[];
  boletos: number;
  pagado: number;
  /** Fecha y hora ISO 8601. */
  primera_compra_en: string | null;
  /** «Te compró por primera vez el 02/12/2026» */
  primera_compra_texto: string | null;
  vacio: string | null;
  nota: string;
}

export interface CompradorPanel {
  codigo: string;
  alias: string | null;
}

export interface ComprasPersona {
  cantidad: number;
  boletos: number;
  valor: number;
}

export interface ComprobacionEntrada {
  clave: string;
  confirmado?: boolean;
  nota?: string | null;
}

export interface ComprobacionHecha {
  clave: string;
  grupo: string;
  texto: string;
  evidencias: string[];
  nota: string | null;
  premio_id?: string | null;
  premio?: string | null;
}

export interface ComprobacionPremioEntrada {
  clave: string;
  confirmado?: boolean;
  nota?: string | null;
}

export interface ComprobacionRequerida {
  clave: string;
  grupo: 'rifador' | 'premio';
  texto: string;
  /** Referencias de las evidencias de la rifa que la respaldan. */
  evidencias: string[];
  exige_nota: boolean;
  nota_minima: number;
  /** En un combo, de cuál premio es. */
  premio_id?: string | null;
  premio?: string | null;
  /** Ya se hizo al aprobar ese premio: no se vuelve a pedir. */
  hecha?: boolean;
}

export interface ConMotivo {
  motivo_codigo: string;
  motivo_detalle?: string | null;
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

export interface ConfigAutomaticas {
  activa: boolean;
  modo?: 'espera' | 'al_instante';
  temas?: ('fecha' | 'precio' | 'ganador' | 'autorizacion' | 'entrega')[];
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

export interface ConfirmacionPedida {
  responsable: app__modulos__sorteos__esquemas__PersonaPanel | null;
  pedido_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  pedido_en: string;
  nota: string | null;
}

export interface ConfirmacionSalida {
  accion: app__modulos__asistente__esquemas__AccionSalida;
  reserva?: Record<string, unknown> | null;
  mensaje?: MensajeSalida | null;
  aviso?: string | null;
  deshacer?: boolean | null;
  aplicado_en?: string | null;
  datos?: Record<string, unknown> | null;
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

export interface ContactoPedido {
  /** Correo o celular. */
  contacto: string;
}

export interface ContenidoEntrada {
  texto?: string;
  subtitulos?: string[];
  /** Rifa del video: revisa que no afirme garantías que no tiene. */
  rifa_codigo?: string | null;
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

export interface ContextoEntrada {
  rifa_codigo?: string | null;
  paso?: string | null;
  video?: string | null;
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
  /** Solo la ve el rifador, para esta entrega. */
  direccion?: string | null;
}

export interface ControlSalida {
  estado: 'libre' | 'pausa' | 'autoexclusion';
  /** La del país de la cuenta. Los límites, el gasto y los valores rápidos van en ella. */
  moneda: string;
  gastado: GastadoSalida;
  /** Lo de los últimos 30 días, para elegir un límite sabiendo cuánto gasta. */
  ultimo_mes: number;
  en_reserva: number;
  mes: MesSalida;
  /** Vacío: no tiene. Toda cuenta empieza sin límites. */
  limites: LimiteSalida[];
  /** Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta. */
  falta_en_esta_moneda: boolean;
  pausa: PausaSalida | null;
  autoexclusion: AutoexclusionSalida | null;
  opciones: OpcionesSalida;
  /** Gasta más de cierta cifra y no tiene límite. */
  preguntar_limite: PreguntaSalida | null;
  linea_ayuda: string;
  /** Boletos que siguen en juego. */
  por_sortear: number;
}

export interface ConversacionSalida {
  id: string;
  app: string;
  /** Lo primero que preguntó la persona, o «Conversación nueva» */
  titulo: string;
  contexto: Record<string, unknown>;
  /** Fecha y hora ISO 8601. */
  creada_en: string | null;
  /** Fecha y hora ISO 8601. */
  actividad_en: string | null;
  linea_fija: string;
  mensajes: MensajeSalida[];
  hay_mas: boolean;
  cursor_antes: number | null;
}

export interface CopiaGuardada {
  nombre_fuente: string;
  url: string;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo: string;
  /** Fecha y hora ISO 8601. */
  leida_en: string;
  /** El pedazo de la página con el resultado. */
  resultado: string;
  sha256: string;
  /** La página como texto, tal como estaba. No se abre como página. */
  pagina: string;
}

export interface Correccion {
  texto: string;
  fallas: string[];
  nota?: string | null;
  aviso_usuario?: string | null;
  pausar_tema?: boolean;
  avisar_rifador?: boolean;
}

/** Último pedido de corrección del sorteo (doble aprobación «sorteo.corregir»). */
export interface CorreccionResumen {
  id: string;
  codigo: string;
  estado: string;
  pedida_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  motivo_codigo: string;
  motivo_detalle: string;
}

export interface CorreoBloqueado {
  correo: string;
}

export interface CorreoNuevo {
  correo: string;
  proveedor: 'gmail' | 'outlook';
  /** De quién es ese correo. */
  dueno?: string | null;
  /** `clave` de uno de `bancos`. */
  banco: string;
  destino_tipo: 'llave' | 'cuenta';
  /** La llave, o los últimos 4 números de la cuenta. */
  destino: string;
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

export interface Cotizacion {
  proveedor: string;
  descripcion: string;
  /** Pesos enteros, hasta el valor declarado del premio. */
  valor: number;
  /** false: es un equivalente y quien ganó debe aceptarlo. */
  mismo_premio: boolean;
  por_que?: string | null;
  /** Lo que vale el equivalente en el mercado. Obligatorio si no es el mismo: nunca menos que el valor declarado, aunque Clover lo consiga más barato. */
  valor_comercial?: number | null;
  /** Cotización (propósito «cotizacion_respaldo») */
  archivo_ref: string;
}

/** La cuenta para quien la confirma: titular y últimos 4, nunca el número completo. */
export interface CuentaBancariaPanel {
  /** UUID. */
  id: string;
  estado: 'por_confirmar' | 'confirmada' | 'devuelta';
  estado_visible: string;
  activa: boolean;
  /** UUID. */
  rifador_id: string;
  usuario_codigo: string | null;
  /** Titular verificado del perfil. */
  nombre_titular: string;
  /** El titular de la cuenta es el del perfil. */
  titular_coincide: boolean;
  banco: string;
  tipo: string;
  tipo_visible: string;
  ultimos4: string;
  titular: string;
  certificacion_ref: string;
  /** null si no es un archivo subido (datos de ensayo) */
  certificacion_url: string | null;
  /** null: esta certificación no se leyó. */
  lectura?: LecturaPapel[] | null;
  /** Fecha y hora ISO 8601. */
  registrada_en: string;
  /** Fecha y hora ISO 8601. */
  verificada_en: string | null;
  /** Fecha y hora ISO 8601. */
  devuelta_en: string | null;
  motivo_codigo: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
  revisada_por: string | null;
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
  estado: 'por_confirmar' | 'confirmada' | 'devuelta';
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  devuelta_en?: string | null;
  /** Qué debe corregir; solo si se devolvió. */
  motivo_devolucion?: string | null;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  /** Fecha y hora ISO 8601. */
  verificada_en?: string | null;
  /** Los pagos automáticos esperan unos días a una cuenta nueva. null: sin confirmar. Fecha y hora ISO 8601. */
  pagos_automaticos_desde?: string | null;
  /** Para mostrar mientras dura la espera. */
  espera_texto?: string | null;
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

/** Una cuenta de la gente para el panel: desde que se crea, aunque no haya enviado nada. Sin datos completos. */
export interface CuentaRegistrada {
  usuario_codigo: string;
  /** null si todavía no lo ha escrito. */
  nombre: string | null;
  tipo: 'comprador' | 'rifador';
  estado: 'comprador' | 'sin_enviar' | 'en_revision_manual' | 'aprobada' | 'rechazada';
  estado_visible: string;
  /** Ya envió su identidad: tiene ficha en Perfiles. */
  con_documentos: boolean;
  /** Enmascarado. */
  correo: string | null;
  correo_confirmado: boolean;
  /** Enmascarado. */
  celular: string | null;
  celular_confirmado: boolean;
  ciudad: string | null;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  /** Fecha y hora ISO 8601. */
  ultimo_ingreso: string | null;
  boletos: number;
  /** Todas, también las que tiene en borrador. */
  rifas: number;
  rifas_en_borrador: number;
  bloqueada: boolean;
}

/** Otra cuenta con la que coincide. El documento va enmascarado, como en la cola. */
export interface CuentaRepetida {
  /** UUID. */
  rifador_id: string;
  usuario_codigo: string;
  nombre_titular: string | null;
  tipo: 'rifador' | 'empresa' | 'comprador';
  documento: string | null;
  ciudad: string | null;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  /** Su último envío, para abrirlo; null si no ha enviado. UUID. */
  verificacion_id: string | null;
  estado: string | null;
  estado_visible: string;
  rifas: number;
  bloqueada: boolean;
  sancionada: boolean;
  coincide: ('documento' | 'cara' | 'cuenta_bancaria')[];
  /** «otra» con el mismo documento: alguien usa la cédula de otra persona. */
  cara: 'misma' | 'otra' | 'sin_comparar';
  /** Quién dijo que se parecen y no son la misma persona. */
  distintas: PersonasDistintas | null;
  imagenes: ImagenVerificacion[];
}

/** Lo que el comprador ve de su cuenta en C16. El documento sale enmascarado, nunca completo. */
export interface CuentaSalida {
  id: string;
  codigo: string;
  correo: string | null;
  /** Confirmado con un código: el único con el que se ingresa. */
  celular: string | null;
  /** El que escribió en su registro y aún no confirma. Se confirma con el cambio de contacto (C16) */
  celular_por_confirmar?: string | null;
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
  /** es, en o pt. null: el del teléfono o navegador. */
  idioma: string | null;
  /** Donde compra o rifa. No depende del idioma. */
  pais: string;
}

export interface CuerpoAjuste {
  ajuste?: ('mas' | 'normal' | 'menos' | 'nunca') | null;
  /** Agregarla a mis intereses o quitarla. */
  elegida?: boolean | null;
}

export interface CuerpoApagar {
  /** Lista revision_apagar. */
  motivo_codigo: string;
  /** Mínimo 20 caracteres. */
  explicacion: string;
}

export interface CuerpoAprobar {
  /** Lista aprobar_con_falla (si un chequeo no cumple) */
  motivo_codigo?: string | null;
  /** «Explica por qué» */
  motivo_detalle?: string | null;
}

export interface CuerpoAviso {
  /** Clave de la lista fija de avisos (o null para quitarlo) */
  aviso?: string | null;
}

export interface CuerpoClover {
  texto: string;
}

export interface CuerpoComentario {
  texto: string;
  /** Solo lo usa el rifador. */
  responde_a?: number | null;
}

export interface CuerpoCorte {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface CuerpoDecision {
  accion: 'detener' | 'seguir_esperando' | 'reenviar' | 'suspender';
  motivo: string;
  /** Solo para «seguir_esperando» Fecha y hora ISO 8601. */
  hasta?: string | null;
}

export interface CuerpoEjemplo {
  /** Códigos de categoría que le gustan. */
  categorias?: string[];
  municipio?: string | null;
  departamento?: string | null;
}

export interface CuerpoEncender {
  modo?: 'encendida' | 'observacion';
  /** Lista revision_encender. */
  motivo_codigo: string;
  /** Qué se corrigió (mínimo 20 caracteres) */
  explicacion: string;
}

export interface CuerpoFijar {
  /** Vacío: ninguno. */
  comentario_id: number | null;
}

export interface CuerpoFirma {
  nota?: string | null;
}

export interface CuerpoGrabacion {
  visible: boolean;
}

export interface CuerpoMedidas {
  /** Rifa propia en venta (RF-…) */
  rifa_codigo: string;
  /** Opcional: hasta 80 caracteres, sin teléfonos ni enlaces. */
  titulo_video?: string | null;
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

export interface CuerpoMuestra {
  /** «¿Tú también lo habrías aprobado?» */
  de_acuerdo: boolean;
  /** En qué se equivocó: la clave de una condición, u «otra» */
  condicion?: string | null;
  explicacion?: string | null;
}

export interface CuerpoOcultar {
  /** Por qué la ocultas (queda registrado) */
  motivo?: string | null;
}

export interface CuerpoPerfil {
  /** 3 a 20 caracteres: letras, números, espacios, punto o guion; único. */
  alias?: string | null;
  /** Referencia ARC-… de POST /archivos (propósito foto_perfil); vacío quita. */
  foto_ref?: string | null;
}

export interface CuerpoPesos {
  gusto: number;
  cierra_pronto: number;
  interesa: number;
  nueva: number;
  /** Sigue al rifador. Si falta, queda el de hoy. */
  siguiendo?: number | null;
  variedad: number;
  /** Lista configuracion. */
  motivo_codigo: string;
  motivo_detalle?: string | null;
}

export interface CuerpoPreferencias {
  /** Aprender de lo que hago. */
  aprender?: boolean | null;
  cierran_pronto?: boolean | null;
  nuevas?: boolean | null;
  /** Uno de cada diez, de algo distinto a lo de siempre. */
  distinto?: boolean | null;
}

export interface CuerpoPregunta {
  /** 10 a 280 caracteres, sin teléfonos, correos ni enlaces. */
  texto: string;
}

export interface CuerpoPremios {
  /** Puede ir vacío si solo cambia el tipo de video. */
  premios?: PartePremio[];
  /** Tipo de video. Si no viene, no se toca. */
  formato?: string | null;
}

export interface CuerpoPrivacidad {
  mostrar_foto?: boolean | null;
  mostrar_intereses?: boolean | null;
  mostrar_siguiendo?: boolean | null;
  mostrar_premios?: boolean | null;
  /** La ciudad de tu cuenta, en tu perfil. */
  mostrar_ciudad?: boolean | null;
  /** Tus grupos; cuáles, con PATCH /conversaciones/{id}/ajustes. */
  mostrar_grupos?: boolean | null;
  /** Las rifas en las que vas, nunca tus números ni cuánto gastas. */
  mostrar_rifas?: boolean | null;
  quien_escribe?: ('todos' | 'seguidos' | 'nadie') | null;
}

export interface CuerpoPrograma {
  /** Con zona horaria. Fecha y hora ISO 8601. */
  para: string;
}

export interface CuerpoPropuesta {
  respuesta: 'si' | 'no' | 'ignorada';
}

export interface CuerpoPrueba {
  items: Record<string, boolean>;
  notas?: string | null;
}

export interface CuerpoRechazo {
  /** Uno o más códigos de la lista rechazo_video. */
  motivos: string[];
  /** La ve el rifador tal cual (mínimo 20 caracteres) */
  nota_rifador: string;
  /** Solo el equipo. */
  nota_interna?: string | null;
}

export interface CuerpoReprogramacion {
  /** Acto de la autoridad que autoriza la nueva fecha. Obligatorio en rifas autorizadas; no va en las «Verificada por Clover» */
  acto?: string | null;
  /** Dentro de la franja horaria del sorteo, hora de Colombia. Fecha y hora ISO 8601. */
  nueva_fecha: string;
  /** Obligatorio en las «Verificada por Clover» (mínimo 10 caracteres) */
  motivo?: string | null;
}

export interface CuerpoRespuesta {
  /** 1 a 500 caracteres, sin teléfonos ni enlaces. */
  texto: string;
}

export interface CuerpoSalir {
  /** Avisarles a los seguidores. */
  avisar?: boolean;
}

export interface CuerpoSenal {
  hacia: 'principal' | 'alterna';
}

export interface CuerpoSimular {
  pieza: 'sello' | 'gna' | 'senal';
  falla?: 'sin_respuesta' | 'caida' | 'vuelve';
  /** Sello: cuántos envíos fallan. */
  veces?: number;
  /** Señal: rifa del sorteo. */
  rifa?: string | null;
  senal?: 'principal' | 'alterna';
}

export interface CuerpoSolicitudReprogramacion {
  /** Nueva fecha y hora, dentro de la franja del sorteo. Fecha y hora ISO 8601. */
  fecha_propuesta?: string | null;
  motivo?: string | null;
}

export interface CuerpoTerritorio {
  alcance: 'nacional' | 'departamental' | 'municipal';
  /** Códigos DANE de 2 cifras. */
  departamentos?: string[];
  /** Códigos DANE de 5 cifras (alcance municipal) */
  municipios?: string[];
  /** De dónde sale (resolución, operador…) */
  fuente?: string | null;
}

export interface CuerpoTipo {
  tipo_sorteo: 'loteria' | 'gna';
}

export interface CuerpoVideo {
  /** Rifa propia en venta (RF-…) */
  rifa_codigo: string;
  /** Opcional: hasta 80 caracteres, sin teléfonos ni enlaces. */
  titulo_video?: string | null;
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
  /** En un combo, los premios que salen (`plan_premios.premios[].id`). Vacía: sale otra cosa de la rifa. Lo confirma quien revisa el video. */
  premios?: string[] | null;
}

export interface CuerpoVista {
  /** Hasta qué segundo del video llegó (se guarda el mayor) */
  segundos?: number;
  /** «deslizo»: pasó al siguiente video. Con menos de 3 segundos, baja un poco ese tema. */
  salida?: ('deslizo' | 'otra') | null;
  /** En un combo, el premio al que saltó: de los intereses, la vista cuenta solo para ese. UUID. */
  premio_id?: string | null;
}

export interface CuerpoVistas {
  /** En el orden en que los vio. */
  vistas: UnaVista[];
}

export interface Cumplimiento {
  cuantos: number;
  total: number;
  /** «5 de 6 a tiempo» */
  texto: string;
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

/**
 * Lo que la persona puso en la pantalla de pago de Clover. El número de la tarjeta NUNCA va aquí: la app se lo da
 * a la pasarela (`tarjetas_url`) y manda el código con que ella responde.
 */
export interface DatosCobro {
  /** La que dijo `GET /reservas/{reserva_id}/pagos/formulario`. */
  pasarela: string;
  /** Aceptó los términos de la pasarela y el uso de sus datos. */
  acepta: true;
  /** Tarjeta: el código. */
  token?: string | null;
  cuotas?: number;
  /** Nequi. */
  celular?: string | null;
  /** PSE: `codigo` del banco. */
  banco?: string | null;
  persona?: 'natural' | 'juridica';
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

/**
 * Bono: correo. Producto: dirección, ciudad y talla si aplica. Dinero: medio, titular y número, llave o cuenta.
 * Con cuenta de banco también va el documento del titular: el banco lo pide para la transferencia.
 */
export interface DatosDeEntrega {
  /** «Le doy estos datos al rifador solo para recibir el regalo» */
  autoriza: boolean;
  correo?: string | null;
  direccion?: string | null;
  ciudad?: string | null;
  talla?: string | null;
  medio?: ('nequi' | 'daviplata' | 'llave' | 'cuenta') | null;
  numero?: string | null;
  llave?: string | null;
  banco?: string | null;
  tipo_cuenta?: ('ahorros' | 'corriente') | null;
  titular?: string | null;
  /** Del titular; solo con cuenta de banco. */
  documento?: string | null;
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
  /** Dirección de residencia. */
  direccion?: string | null;
  /** La persona declara si es (o fue hace poco) expuesta políticamente. */
  expuesta_politicamente?: boolean | null;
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
  /** Dirección de residencia. Solo la ve la persona. */
  direccion?: string | null;
  /** null: no lo ha declarado. */
  expuesta_politicamente?: boolean | null;
}

/** Lo propio de cada tipo de premio. Lo que no aplica se deja vacío. */
export interface DatosPremioEntrada {
  area_m2?: number | null;
  habitaciones?: number | null;
  barrio?: string | null;
  ciudad?: string | null;
  /** No la ven los compradores. */
  matricula_inmobiliaria?: string | null;
  /** «No tiene hipoteca, embargos ni deudas» */
  sin_deudas?: boolean | null;
  /** No paga administración: solo pide el predial. */
  sin_administracion?: boolean | null;
  color?: string | null;
  /** Los premios son nuevos: false no se acepta. */
  nuevo?: boolean | null;
  incluye?: (('matricula' | 'soat' | 'impuesto_rodamiento')[]) | null;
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
  /** Queda en Sanciones hasta que la apruebe otra persona: `decision_datos.advertencia`. */
  proponer_advertencia?: boolean;
  /** Código US-… de la alerta. En un chat, sin él va a quien escribió el mensaje. */
  advertencia_para?: string | null;
  nota?: string | null;
}

/** Aprobar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_certificado`. */
export interface DecisionCertificado {
  decision: 'aprobar' | 'devolver';
  motivo_codigo?: string | null;
  /** Lo lee el rifador. */
  motivo_detalle?: string | null;
}

export interface DecisionCertificadoRespuesta {
  mensaje: string;
  certificado: CertificadoPanel;
}

/** Confirmar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_cuenta_bancaria`. */
export interface DecisionCuenta {
  decision: 'confirmar' | 'devolver';
  motivo_codigo?: string | null;
  /** Lo lee el rifador. */
  motivo_detalle?: string | null;
}

export interface DecisionCuentaRespuesta {
  mensaje: string;
  cuenta: CuentaBancariaPanel;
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
  /** Obligatorias al aprobar una rifa «verificada»: las de `comprobaciones` en el detalle. */
  comprobaciones?: ComprobacionEntrada[] | null;
}

/** Rechazar pide un motivo de `GET /admin/motivos?lista=rechazar_foto`. */
export interface DecisionFoto {
  decision: 'aprobar' | 'rechazar';
  motivo_codigo?: string | null;
  /** Solo lo lee el equipo. Obligatorio si la revisión automática frenó. */
  motivo_detalle?: string | null;
}

export interface DecisionIntento {
  nota: string;
  decision: 'otra_persona' | 'misma_persona';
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
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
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
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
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

export interface DevolucionTransferencia {
  estado: 'falta_llave' | 'en_tramite' | 'devuelta';
  valor: number;
  valor_texto: string;
  /** Tapada, como «300•••567»: a cuál se le devuelve. */
  llave?: string | null;
}

/** A4 · «Devolver un premio»: el rifador corrige solo esos. Motivos de la lista `devolver_rifa`. */
export interface DevolverPremiosEntrada {
  /** Los `id` de los premios que se devuelven. */
  premios: string[];
  motivos: string[];
  /** El mensaje para el rifador. */
  motivo_detalle: string;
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
  /** Con «web»: ver GET /avisos/navegador. */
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

export interface DocumentoCompleto {
  tipo: string;
  numero: string;
  terminado_en: string;
  /** Fecha y hora ISO 8601. */
  visto_en: string;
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
  /** Lo que subiste: se baja con GET /archivos/{archivo_ref}/contenido. null si no hay. */
  archivo_ref?: string | null;
  /** Lo último que mandaste para reemplazarlo. null si ya se aprobó o no has mandado. */
  renovacion?: RenovacionDocumento | null;
}

export interface DocumentoSalida {
  clave: string;
  titulo: string;
  /** Qué trae o, si todavía no se puede bajar, por qué. */
  detalle: string;
  formatos: string[];
  disponible: boolean;
  /** En el primer formato. Los otros: la misma ruta con otra extensión. */
  ruta: string;
}

export interface DocumentosRespuesta {
  items: DocumentoRifador[];
  total: number;
}

export interface EnlaceAviso {
  /** Nombre estable de la pantalla (para las apps del celular) */
  pantalla: string;
  /** Ruta de la web de esa app, lista para usar. */
  ruta: string;
  /** Códigos e ids que pide la pantalla: boleto, rifa, conversacion…. */
  datos: Record<string, string>;
}

/** R12 · «Enviar a revisión» en una rifa «Verificada por Clover»: sin pago. */
export interface EnvioEntrada {
  confirma_veracidad: boolean;
  acepta_reglamento: boolean;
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
  /** Comisión que sale de lo vendido (verificada) */
  comision_descontada?: number;
  /** Impuesto del premio, si lo paga el rifador. */
  impuesto_premio?: number;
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

export type EstadoMuestra = 'pendiente' | 'bien' | 'error';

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
  videollamada?: VideollamadaRifador | null;
  intento: number;
  /** Fecha y hora ISO 8601. */
  enviada_en: string | null;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
}

export type Evento = 'ingreso' | 'cierre' | 'bloqueo' | 'cambio_datos' | 'reserva' | 'compra' | 'anulacion' | 'premio';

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
  tipo: Tipo;
  /** Lo que hizo quien compra; null en lo demás. */
  evento: Evento | null;
  origen: Origen;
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
  tipo: Tipo;
  /** Lo que hizo quien compra; null en lo demás. */
  evento: Evento | null;
  origen: Origen;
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

export interface EvidenciaGarantia {
  texto: string | null;
  /** Fecha y hora ISO 8601. */
  fecha: string | null;
}

/**
 * Un papel de un premio. `datos` según el tipo: factura (a_nombre_de, valor, fecha, numero_factura), serial (vin
 * de 17 caracteres en carros y motos; serial o imei en lo demás), tradicion (fecha, a_nombre_de, sin_limitaciones),
 * avaluo (fecha, valor, registro_avaluador) y paz_y_salvo (cubre: administracion, predial; vigente_hasta).
 */
export interface EvidenciaPremioEntrada {
  tipo: 'factura' | 'serial' | 'propiedad' | 'tradicion' | 'avaluo' | 'paz_y_salvo';
  archivo_ref: string;
  datos?: Record<string, unknown>;
}

export interface EvidenciaSalida {
  id: string;
  /** De qué premio es. null en el video. */
  premio_id?: string | null;
  tipo: string;
  archivo_ref: string;
  datos: Record<string, unknown>;
  /** Solo en la factura. null: nadie la ha leído. */
  lectura?: LecturaFactura | null;
  orden: number;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
}

export interface Explicacion {
  texto: string;
}

export interface Faltante {
  paso: string;
  campo: string;
  codigo: string;
  mensaje: string;
  /** En un combo, de cuál premio es. */
  premio_id?: string | null;
}

export interface Fecha {
  /** Fecha y hora ISO 8601. */
  elegir_en: string;
}

/** La fecha de una rifa con lotería: lo que propone Clover, lo pedido y lo que ya cambió. */
export interface FechaDelSorteo {
  /** Fecha y hora ISO 8601. */
  vigente: string | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  /** Con autorización, el cambio lleva acto y dos firmas. */
  con_autorizacion: boolean;
  propuesta: PropuestaFecha | null;
  pendiente: AprobacionSalida | null;
  puedes_cambiar: boolean;
  razon: string | null;
  compradores: number;
  /** Los días en que juega la lotería, ya corridos por los festivos. Otro día se puede, con advertencia. */
  dias_de_juego: string[];
  cambios: CambioFecha[];
}

export interface FechaSalida {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  /** Fecha y hora ISO 8601. */
  sorteo_en: string;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string;
  /** El día de siempre, si un festivo lo movió: la lotería juega en `fecha`. Fecha ISO (AAAA-MM-DD). */
  en_vez_de?: string | null;
  /** El festivo que lo movió («Año Nuevo») */
  festivo?: string | null;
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
  /** Ruta de cada foto, en el orden de `fotos`. */
  fotos_url?: string[];
  /** Solo dice si subió video. Para verlo, `video_premio`. */
  video: string | null;
  /** null: no hay video, o se está preparando. */
  video_premio?: VideoPremio | null;
  precio: number | null;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  conteos: ConteosSalida;
  vendidos_texto: string;
  en_vivo: string | null;
  sorteo: SorteoFicha;
  sello: SelloSalida;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  /** null en «verificada» */
  numero_autorizacion: string | null;
  rifador: RifadorFicha;
  reglas: Regla[];
  juego_responsable: string;
  /** Varios premios para la misma persona. */
  es_combo?: boolean;
  /** Uno por uno; el primero es la portada. */
  premios?: PremioPublico[];
  /** En un combo: «3 premios por $ 220.000.000» */
  suma_texto?: string | null;
  /** En un combo: «Una persona gana los 3» */
  quien_gana_texto?: string | null;
  /** Si la rifa dice quién paga los gastos. */
  gastos?: GastosPublicos | null;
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
  /** Boletos por compra como mínimo. 1: sin mínimo. */
  compra_minima?: number;
  /** El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima`. */
  compra_minima_vigente?: number;
  /** Lo que cuesta la compra mínima, en pesos. */
  pago_minimo?: number | null;
  lugar: LugarSalida;
  /** Si se vende donde está la persona. null: no sabemos dónde está. */
  puede_comprar_aqui?: boolean | null;
  tu_lugar: LugarPersonaSalida;
  /** En pausa (o con autoexclusión y un boleto de esta rifa) se puede leer, pero no comprar. Con autoexclusión y sin boleto: 403 RIFAS_OCULTAS. */
  oculto?: OcultoSalida | null;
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
  /** «Regla legal», «Supuesto» o «Regla de Clover» */
  chip: string;
  /** al_liquidar: se descuenta de lo vendido, no se paga ahora. */
  momento?: 'por_adelantado' | 'al_liquidar';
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
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: 'loteria' | 'gna';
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
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades. */
  autoriza?: AutoridadSalida | null;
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
  tipo?: Tipo[];
  evento?: Evento[];
  origen?: Origen[];
}

export interface Firma {
  /** El código de 4 dígitos. */
  codigo: string;
  /** «Leí el compromiso y lo acepto» */
  acepta: boolean;
}

/** Si el pago se hace en las pantallas de la app, y lo que ellas necesitan. */
export interface FormularioPago {
  /** false: se paga en la página de la pasarela (`url_pasarela`) */
  dentro: boolean;
  pasarela?: string | null;
  terminos_url?: string | null;
  datos_url?: string | null;
  /** Tarjeta: con ella la app le pide el código. */
  llave_publica?: string | null;
  /** Tarjeta: a dónde la manda la app. */
  tarjetas_url?: string | null;
  bancos?: BancoPse[];
  /** Daviplata: «C.C. *4821», la cédula que paga. */
  documento?: string | null;
}

export interface FotosDocumento {
  /** Referencias ARC-… de POST /archivos con proposito=documento_registro (frente y, si hay, reverso) */
  archivos: string[];
}

export interface FuenteDeLectura {
  fuente: number;
  nombre: string;
  /** La dirección que abre una persona. */
  pagina: string | null;
  /** Falso: falta el permiso por escrito o no hay cómo leerla. */
  lee_sola: boolean;
  /** Fecha y hora ISO 8601. */
  ultimo_intento_en: string | null;
  falla: string | null;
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
  /** El alias, hasta que se verifica su identidad. */
  nombre_publico: string;
  /** Titular nominativo del boleto; null hasta que se verifica. */
  nombre_completo: string | null;
  ciudad: string | null;
  /** En qué va la identidad de quien ganó. «pendiente» también si está en revisión o si muestra su cédula el día de la entrega: lo dice `verificacion_identidad_texto`. */
  verificacion_identidad: 'pendiente' | 'verificada' | 'rechazada';
  verificacion_identidad_texto: string;
  /** Fecha y hora ISO 8601. */
  resultado_publicado_en: string | null;
  /** Cuándo le avisamos que ganó. Fecha y hora ISO 8601. */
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
  /** cumplida (con evidencia) · pendiente (llega cuando avance el trámite) · no_aplica (su nivel no la tiene) */
  estado: 'cumplida' | 'pendiente' | 'no_aplica';
}

/** C3 · Garantías: siempre las cinco, cada una con su estado real. */
export interface GarantiasSalida {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  nivel_nombre: string;
  titulo: string;
  subtitulo: string;
  texto: string;
  filas: GarantiaFila[];
}

export interface GastadoSalida {
  dia: number;
  semana: number;
  mes: number;
}

export interface GastoFila {
  clave: 'impuesto' | 'escritura' | 'traspasos';
  titulo: string;
  detalle: string;
  monto: number | null;
}

export interface GastosEntrada {
  quien_paga: 'rifador' | 'ganador';
}

/** «Gastos e impuestos»: quién los paga y cuánto es el impuesto. */
export interface GastosPublicos {
  quien_paga: 'rifador' | 'ganador';
  texto: string;
  impuesto: number;
}

export interface GastosSalida {
  quien_paga: ('rifador' | 'ganador') | null;
  impuesto_pb: number;
  impuesto: number;
  filas: GastoFila[];
  /** «Los paga el rifador: escritura, registro, traspasos e impuesto del premio.» */
  texto: string | null;
  nota: string;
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
  /** La foto del premio (ARC-…), por GET /archivos/{referencia}/contenido. */
  portada: string | null;
  estado: string;
  estado_visible: string;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias: string | null;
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

export interface IdiomaSalida {
  codigo: string;
  /** En su propio idioma: «Português» */
  nombre: string;
}

export interface ImagenVerificacion {
  codigo: 'cedula_frente' | 'cedula_reverso' | 'selfie';
  /** «borrada»: pasó el plazo para guardarla; «reservada»: existe, pero no te toca verla. */
  estado: 'disponible' | 'borrada' | 'sin_foto' | 'reservada';
  /** Solo si está disponible: se abre en `/archivos/{ref}/contenido`. */
  referencia: string | null;
  /** Fecha y hora ISO 8601. */
  tomada: string | null;
}

export interface ImpuestoSimulado {
  quien_paga: 'rifador' | 'ganador';
  porcentaje_pb: number;
  monto: number;
  nota: string;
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
  /** false cuando no hay quien mande SMS: esconder el ingreso por celular. */
  ingreso_celular?: boolean;
  /** Nivel con que se envían las rifas nuevas: «verificada» o «cinco_garantias» */
  nivel_garantias_defecto: string;
  /** false: la plataforma todavía no tiene operador que autorice. */
  hay_operador: boolean;
  /** El país donde se vende hoy. */
  pais?: string;
  /** La moneda de todos los montos (ISO) */
  moneda?: string;
  zona_horaria?: string;
  /** Idiomas que se pueden elegir. */
  idiomas?: string[];
  /** true: reservar y pagar responden VENTAS_SUSPENDIDAS. */
  ventas_suspendidas?: boolean;
  /** Texto para mostrar mientras estén suspendidas. */
  aviso_ventas?: string | null;
  /** true: se paga en la página de la pasarela (url_pasarela) */
  pago_externo?: boolean;
}

export interface IngresoPanel {
  /** Usuario del panel («agomez») o correo. */
  usuario: string;
  contrasena: string;
}

/** R6 · Inicio del rifador. */
export interface InicioRespuesta {
  /** La del país de la cuenta (ISO): en la que ve sus montos. */
  moneda?: string;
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
  /** Correo o celular con indicativo: +573000000000. */
  contacto: string;
  nota: string | null;
  /** Fecha y hora ISO 8601. */
  invitado_en: string;
  /** Fecha y hora ISO 8601. */
  retirado_en: string | null;
  tiene_cuenta: boolean;
  consentimiento_vigente: boolean;
}

export interface Invitar {
  usuarios: string[];
}

export interface LadoEntrada {
  /** Referencia ARC-… (documento_registro o identidad) */
  archivo: string;
  lado: 'frente' | 'respaldo';
}

export interface LadoSalida {
  archivo: string;
  lado: 'frente' | 'respaldo';
  /** Siempre true: si no sirve, responde 422 DOCUMENTO_NO_SIRVE y borra la foto. */
  sirve: boolean;
}

export interface Lectura {
  /** Secuencia hasta la que leyó; vacío = todo. */
  hasta?: number | null;
}

/** Lo que dice la certificación, para llenar el formulario. Lo que no se leyó con seguridad va en null. */
export interface LecturaCertificacion {
  /** Falso si el servidor no lee documentos (entorno de pruebas) */
  leida: boolean;
  /** Tal como está en la lista de bancos. */
  banco: string | null;
  tipo: ('ahorros' | 'corriente') | null;
  /** Completo: lo acaba de subir su dueño. No se guarda. */
  numero: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  expedida: string | null;
}

export interface LecturaCorte {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha?: string | null;
}

export interface LecturaDelSorteo {
  duda: ('no_coinciden' | 'una_fuente' | 'sin_lectura' | 'otro_dia' | 'por_confirmar') | null;
  titulo: string | null;
  /** Fecha y hora ISO 8601. */
  decidir_antes: string | null;
  /** El día en que jugó la lotería, si no es el de la rifa. Fecha ISO (AAAA-MM-DD). */
  jugo_el: string | null;
  fuentes: FuenteDeLectura[];
  opciones: OpcionDeResultado[];
}

/** Lo que dice la factura. `revisiones`: comprador, valor, producto y serial frente a lo que escribiste. */
export interface LecturaFactura {
  numero: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string | null;
  vendedor: string | null;
  vendedor_nit: string | null;
  total: number | null;
  /** El que trae la factura, para no copiarlo a mano. null si no es claro. */
  serial: string | null;
  motor: string | null;
  /** Para comprobarla en la página de la DIAN, con su CUFE. */
  enlace_dian: string | null;
  revisiones: LecturaPapel[];
  /** Por qué no se pudo leer; null si se leyó. */
  motivo?: string | null;
}

/** Una línea de lo que se leyó del certificado frente a lo que escribió el rifador. */
export interface LecturaPapel {
  clave: string;
  texto: string;
  estado: 'coincide' | 'no_coincide' | 'sin_leer';
  /** Lo que dice el papel, si hace falta mostrarlo. */
  dice?: string | null;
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

export interface LecturaSerial {
  /** IMEI, chasis o número de serie. null: no se alcanzó a leer. */
  serial: string | null;
  /** Solo en motos y carros, si sale en la foto. */
  motor: string | null;
  /** null: no hay factura, o no trae serial. */
  en_factura: ('coincide' | 'no_coincide' | 'sin_leer') | null;
}

export interface LeerFacturaEntrada {
  archivo_ref: string;
  /** En un combo, de qué premio es. */
  premio_id?: string | null;
  /** El que ya escribiste, si lo hay. */
  serial?: string | null;
}

export interface LeerFacturaSalida {
  /** null: no se leyó y la mira una persona. */
  lectura: LecturaFactura | null;
}

export interface LeerSerialEntrada {
  archivo_ref: string;
  /** En un combo, de qué premio es. */
  premio_id?: string | null;
  /** La factura ya subida, para comparar. */
  factura_ref?: string | null;
}

export interface LeerSerialSalida {
  /** null: nadie la leyó. */
  lectura: LecturaSerial | null;
}

export interface LimitePuesto {
  estado: 'libre' | 'pausa' | 'autoexclusion';
  /** La del país de la cuenta. Los límites, el gasto y los valores rápidos van en ella. */
  moneda: string;
  gastado: GastadoSalida;
  /** Lo de los últimos 30 días, para elegir un límite sabiendo cuánto gasta. */
  ultimo_mes: number;
  en_reserva: number;
  mes: MesSalida;
  /** Vacío: no tiene. Toda cuenta empieza sin límites. */
  limites: LimiteSalida[];
  /** Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta. */
  falta_en_esta_moneda: boolean;
  pausa: PausaSalida | null;
  autoexclusion: AutoexclusionSalida | null;
  opciones: OpcionesSalida;
  /** Gasta más de cierta cifra y no tiene límite. */
  preguntar_limite: PreguntaSalida | null;
  linea_ayuda: string;
  /** Boletos que siguen en juego. */
  por_sortear: number;
  resultado: 'puesto' | 'bajado' | 'en_espera';
  /** Los más cortos que quedaban por encima y bajaron con él. */
  tambien_bajaron: ('dia' | 'semana' | 'mes')[];
}

export interface LimiteSalida {
  periodo: 'dia' | 'semana' | 'mes';
  moneda: string;
  valor: number;
  /** Pagado más lo que está en reserva. */
  lleva: number;
  en_reserva: number;
  queda: number;
  porcentaje: number;
  renueva_en: string;
  renueva_texto: string;
  desde: string;
  /** Hasta entonces se puede bajar, pero no subir ni quitar. */
  obligatorio_hasta: string | null;
  /** Subirlo o quitarlo, en espera. */
  cambio: CambioSalida | null;
}

export interface LiquidacionSalida {
  rifa_codigo: string;
  rifa_nombre: string | null;
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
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
  /** Comisión descontada de lo vendido (nivel verificada) */
  comision_descontada?: number;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias: string;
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

export interface ListaDocumentos {
  documentos: DocumentoSalida[];
}

export interface Llamada {
  resultado: 'va_a_entregar' | 'no_va_a_entregar' | 'no_contesto';
  /** Qué dijo. Obligatoria si contestó. */
  nota?: string | null;
}

export interface LlaveDeLaPersona {
  /** A qué llave suya se le devuelve: celular, correo, documento o la que empieza por @. */
  llave?: string | null;
}

export interface LlaveNavegador {
  /** `applicationServerKey` para `pushManager.subscribe`. null: las webs no reciben notificaciones. */
  llave: string | null;
}

export interface LlaveNueva {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  llave: string;
  titular: string;
  banco: string;
  /** Últimos 4 de la cuenta, si el banco avisa con ella. */
  cuenta_final?: string | null;
  /** Lo que trae el QR del banco, tal cual. */
  qr?: string | null;
}

/** Dónde se vende la rifa. Queda fijo al publicar. */
export interface LugarEntrada {
  tipo: 'municipio' | 'departamento' | 'pais';
  /** Códigos DANE: 5 cifras por municipio o 2 por departamento. Vacío en todo el país. */
  codigos?: string[];
  /** Por ahora solo Colombia. */
  pais?: string;
}

export interface LugarNombre {
  /** Código DANE: 5 cifras el municipio, 2 el departamento. */
  codigo: string;
  nombre: string;
  departamento: string;
}

/** Dónde está quien mira o compra, con lo que se sabe. */
export interface LugarPersonaSalida {
  municipio: string | null;
  municipio_nombre: string | null;
  departamento: string | null;
  departamento_nombre: string | null;
  /** consulta, registro, dispositivo, reserva o desconocido. */
  origen: string;
}

/** Dónde se vende la rifa. */
export interface LugarSalida {
  tipo: 'municipio' | 'departamento' | 'pais';
  pais: string;
  codigos: string[];
  lugares: LugarNombre[];
  /** «Medellín y Envigado (Antioquia)», «Antioquia» o «Todo el país» */
  texto: string;
}

/** Texto, foto o los dos. */
export interface MasInformacion {
  texto?: string | null;
  /** Pantallazo (propósito «reclamo_regalo») */
  archivo_ref?: string | null;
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

export interface Mensaje {
  mensaje: string;
}

export interface MensajeAlRifador {
  /** Hasta 2.000 caracteres. */
  texto?: string | null;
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

export interface MensajeComprador {
  rifa_codigo: string;
  texto: string;
}

export interface MensajeHilo {
  autor: 'comprador' | 'rifador';
  texto: string;
}

export interface MensajePanel {
  texto: string;
  /** Nota del equipo: el usuario no la ve. */
  interno?: boolean;
  /** Deja el caso «esperando al usuario» */
  esperar_usuario?: boolean;
}

export interface MensajeSalida {
  id: string;
  orden: number;
  rol: 'usuario' | 'asistente' | 'equipo';
  autor: Autor;
  texto: string;
  /** Tarjetas armadas por el servidor; ver ENTREGA.md. */
  bloques: Record<string, unknown>[];
  sugerencias: string[];
  /** Fecha y hora ISO 8601. */
  creado_en: string | null;
  interrumpida: boolean;
  valoracion: string | null;
}

export interface MesGastado {
  mes: string;
  gastado: number;
}

export interface MesSalida {
  boletos: number;
  rifas: number;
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

export interface MisTextosLegales {
  aceptados: AceptacionSalida[];
  /** Versiones vigentes que esta persona no ha aceptado. */
  pendientes: PendienteSalida[];
}

/** Paso 1 · «Un solo premio» o «Un combo: de 2 a 5 premios para una sola persona». */
export interface ModoPremioEntrada {
  es_combo: boolean;
}

export interface MotivoAprobacion {
  codigo: string;
  texto: string | null;
  detalle: string;
}

export interface MotivoDePago {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface MotivoLibre {
  /** Por qué, con al menos 10 caracteres. */
  motivo: string;
}

export interface MotivoParaVer {
  motivo_codigo: string;
  /** Qué va a hacer con los datos: mínimo 20 caracteres. */
  motivo_detalle: string;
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

export interface MotivoVentas {
  /** Lista «suspender_ventas» o «reanudar_ventas» */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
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

export interface NoLlego {
  motivo: 'no_veo' | 'llego_menos' | 'datos_mal' | 'otra';
  detalle?: string | null;
  /** Pantallazo (propósito «reclamo_regalo») */
  archivo_ref?: string | null;
}

export interface Nota {
  nota?: string | null;
}

export interface NotaDeControl {
  nota: string;
}

export interface NotaDelCaso {
  nota?: string | null;
}

export interface NotaRevision {
  nota: string;
}

export interface NuevaCapturaPedida {
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  pedida_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  nota: string | null;
}

export interface NuevaConversacion {
  app: 'compradores' | 'rifadores';
  contexto?: ContextoEntrada | null;
}

export interface NuevaNovedad {
  texto: string;
  titulo?: string | null;
  foto_ref?: string | null;
  id_cliente?: string | null;
}

export interface NuevoEnlace {
  /** Cuántos días sirve; vacío = el valor de Clover (7) */
  dias?: (1 | 7 | 30) | null;
}

export interface NuevoGrupo {
  nombre: string;
  descripcion?: string | null;
  foto_ref?: string | null;
  /** uuid o código de las personas a invitar. */
  invitar?: string[];
  enlace_activo?: boolean;
  entrada?: 'invitacion' | 'seguidores';
  /** Sale en la búsqueda y cualquiera puede pedir entrar. */
  publico?: boolean;
  /** Grupo de interés del catálogo; obligatoria si es público. */
  categoria?: string | null;
}

export interface NuevoInvitado {
  /** Correo, o celular de 10 cifras. */
  contacto: string;
  nota?: string | null;
}

export interface NuevoReporte {
  /** mensaje · conversacion · grupo · canal · perfil · (video, pregunta… si su módulo está) */
  objeto_tipo: string;
  objeto_id: string;
  motivo_codigo: string;
  detalle?: string | null;
  /** Capturas «ARC-…» (propósito evidencia_reporte) */
  evidencias?: string[];
  bloquear?: boolean;
  salir_del_grupo?: boolean;
}

export interface NumeroConEstado {
  numero: number;
  texto: string;
  estado: string;
  estado_texto: string;
  tuyo: boolean;
  /** Mi reserva sin pagar que lo tiene apartado. */
  reserva_id?: string | null;
}

export interface NumeroPropio {
  numero: string;
  estado: string;
}

/** Un número de mi rifa. Sin nombre, documento ni contacto de quien lo compró. */
export interface NumeroVendido {
  numero: number;
  /** «0427», con el ancho del tamaño de la rifa. */
  texto: string;
  /** disponible | reservado | vendido. */
  estado: string;
  /** Alias de quien lo compró, o «Comprador» si no tiene. null si no se vendió. */
  alias: string | null;
  /** Fecha y hora ISO 8601. */
  comprado_en: string | null;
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
  /** Optativa: boletos que hay que llevar como mínimo en una compra. null o 1: sin mínimo. */
  compra_minima?: number | null;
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
  /** Dónde abrir: el primer bloque con números disponibles. null si no queda ninguno. */
  bloque_sugerido?: Bloque | null;
  mios: number[];
  max_numeros_por_compra: number;
  /** Boletos por compra como mínimo. 1: sin mínimo. */
  compra_minima?: number;
  /** El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima`. */
  compra_minima_vigente?: number;
  /** Lo que cuesta la compra mínima, en pesos. */
  pago_minimo?: number;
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
  /** Boletos por compra como mínimo. 1: sin mínimo. */
  compra_minima?: number;
  compra_minima_detalle: CompraMinimaSalida;
}

export interface OcultoSalida {
  motivo: 'pausa' | 'autoexclusion';
  /** Vacío: sin fecha. */
  hasta: string | null;
  titulo: string;
  texto: string;
}

/** Un número posible y quién ganaría con él. */
export interface OpcionDeResultado {
  fuente: number;
  numero_premio_mayor: string;
  serie: string | null;
  boleto: string;
  /** Vacío: ese número no se vendió. */
  titular: string | null;
}

export interface OpcionPausa {
  horas: number;
  nombre: string;
  hasta: string;
  texto: string;
}

export interface OpcionPlazo {
  plazo: '6_meses' | '1_ano' | 'sin_fecha';
  nombre: string;
  hasta: string | null;
  minimo_hasta: string;
  texto: string;
}

export interface OpcionesSalida {
  botones: BotonesSalida;
  botones_volver: number[];
  pausas: OpcionPausa[];
  autoexclusion: OpcionPlazo[];
  espera_subir_dias: number;
  confirmar_dias: number;
  espera_volver_dias: number;
  limite_volver_meses: number;
}

/** El orden de los premios. El primero es la portada. */
export interface OrdenPremiosEntrada {
  /** Los `id` de todos los premios, en orden. */
  premios: string[];
}

export type Origen = 'persona' | 'rifador' | 'comprador' | 'asistente' | 'regla' | 'sistema';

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

export interface Pagina_AvisoSalida_ {
  items: AvisoSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_CertificadoPanel_ {
  items: CertificadoPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_CompradorDeRifa_ {
  items: CompradorDeRifa[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_CuentaBancariaPanel_ {
  items: CuentaBancariaPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface Pagina_CuentaRegistrada_ {
  items: CuentaRegistrada[];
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

export interface Pagina_ProximoSorteo_ {
  items: ProximoSorteo[];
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

export interface Pagina_RifaHallada_ {
  items: RifaHallada[];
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

export interface Pagina_RifadorHallado_ {
  items: RifadorHallado[];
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

export interface Pagina_VideollamadaPanel_ {
  items: VideollamadaPanel[];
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
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  estado: string;
  medio: string;
  /** Vacía si se pagó con `cobro` (se espera el resultado) o con la llave Bre-B (ver `transferencia`) */
  url_pasarela: string;
  resumen: ResumenCompra;
  /** Solo con `medio: bre_b`. */
  transferencia?: Transferencia | null;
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

/** Solo para el panel: en público, nombrar a la autoridad sugiere que respalda las rifas «Verificada por Clover». */
export interface PaisPanel {
  /** ISO de 2 letras. */
  codigo: string;
  nombre: string;
  /** false: todavía no se puede elegir. */
  activo: boolean;
  /** ISO de 3 letras. */
  moneda: string;
  moneda_simbolo: string;
  moneda_decimales: number;
  zona_horaria: string;
  indicativo: string;
  /** El idioma en que valen los textos legales y el reglamento. */
  idioma_legal: string;
  /** Línea pública de salud mental de ese país. */
  linea_ayuda: string;
  /** Quien vigila las rifas en ese país. null: sin definir. */
  autoridad: string | null;
  /** Cuántas personas pidieron «Avísame cuando abran» */
  interesados: number;
}

export interface PaisSalida {
  /** ISO de 2 letras. */
  codigo: string;
  nombre: string;
  /** false: todavía no se puede elegir. */
  activo: boolean;
  /** ISO de 3 letras. */
  moneda: string;
  moneda_simbolo: string;
  moneda_decimales: number;
  zona_horaria: string;
  indicativo: string;
  /** El idioma en que valen los textos legales y el reglamento. */
  idioma_legal: string;
  /** Línea pública de salud mental de ese país. */
  linea_ayuda: string;
}

/** Un documento del premio. */
export interface PapelPremio {
  tipo: string;
  nombre: string;
  listo: boolean;
  id: string | null;
  archivo_ref: string | null;
  datos: Record<string, unknown>;
  /** Solo en la factura. null: nadie la ha leído. */
  lectura?: LecturaFactura | null;
  /** Fecha y hora ISO 8601. */
  subido_en: string | null;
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
  /** De los de `medios_pago`, los que hoy cobra alguna pasarela: los que se le ofrecen a quien compra. */
  medios_que_se_cobran: string[];
  tamanos_rifa: TamanoSalida[];
}

export interface Parecidas {
  /** otras: nada se parece; van las del sorteo más cercano y no se les dice parecidas. */
  son: 'parecidas' | 'otras';
  rifas: RifaHallada[];
  rifadores: RifadorHallado[];
}

export interface PartePremio {
  /** UUID. */
  premio_id: string;
  aparece?: boolean;
  desde?: number | null;
  hasta?: number | null;
  /** Código. Si no viene, no se toca; null: no se sabe. */
  producto?: string | null;
  /** Código. Si no viene, no se toca; null: no se sabe. */
  marca?: string | null;
}

export interface PasarCaso {
  /** Usuario del panel o código US-…. Sin él, queda a tu nombre. */
  responsable?: string | null;
  /** Lista «pasar_caso» */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface Paso {
  quien: PersonaRef | null;
  /** Fecha y hora ISO 8601. */
  cuando: string | null;
}

export interface PasoDeHistorial {
  /** Fecha y hora ISO 8601. */
  cuando: string;
  /** Vacío: lo hizo Clover. */
  quien: app__modulos__sorteos__esquemas__PersonaPanel | null;
  que: string;
}

export interface PasoEntrada {
  paso: 'frente' | 'izquierda' | 'derecha' | 'cerca';
  /** Referencia ARC-… con proposito=identidad, sin espejo. */
  archivo: string;
}

export interface PasoLineaTiempo {
  clave: string;
  titulo: string;
  texto: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  progreso?: Record<string, unknown> | null;
  /** Fecha del paso (ISO), cuando la hay. Fecha y hora ISO 8601. */
  fecha?: string | null;
  /** El paso ya empezó y sigue: «En venta» mientras se vende. */
  en_curso?: boolean;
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

export interface PasoVivienda {
  /** La del documento; en `cita`, la de la notaría. Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  /** ARC-… en PDF (propósito «acta_entrega»); no va en `cita`. */
  archivo_ref?: string | null;
  notaria?: string | null;
  /** Solo en `cita`. */
  hora?: string | null;
  /** Número de la escritura o del radicado. */
  numero?: string | null;
  /** Obligatorio en `certificado`. */
  a_nombre_de_quien_gano?: boolean;
}

export interface Pausa {
  motivo: string;
}

export interface PausaNueva {
  /** Una de `opciones.pausas`. Si ya está en pausa, se suman. */
  horas: number;
  origen?: 'app' | 'web' | 'asistente';
}

export interface PausaSalida {
  desde: string;
  hasta: string;
  texto: string;
}

export interface Pedido {
  motivo: 'no_entregado' | 'otra_cosa' | 'danado';
  detalle?: string | null;
  /** Solo la ve el equipo que entrega. */
  direccion: string;
}

export interface PedidoAplicar {
  plazo: '6_meses' | '1_ano' | 'sin_fecha';
  /** El que la persona le dicta a quien la atiende. */
  codigo: string;
  explicacion: string;
  /** «Comprobé que lo pidió la propia persona» */
  es_la_persona: boolean;
}

export interface PedidoAprobacion {
  accion: string;
  objeto_id: string;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  datos?: Record<string, unknown>;
}

export interface PedidoConMotivo {
  motivo_codigo: string;
  motivo_detalle: string;
}

export interface PedidoConfirmacion {
  /** Id, código o usuario del panel; de `pueden_confirmar`. */
  responsable: string;
  nota?: string | null;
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

export interface PedidoNuevo {
  /** Código del usuario (US-100214), correo, celular o cédula. */
  usuario: string;
  canal: 'correo' | 'telefono' | 'chat' | 'otro';
  /** Lo que dijo la persona, con sus palabras. */
  mensaje: string;
  /** Escribió o llamó desde el correo o el celular de la cuenta. */
  desde_la_cuenta: boolean;
}

export interface PedidoSugerencias {
  rifa_codigo: string;
  /** Id del módulo de mensajes. */
  conversacion_id?: string | null;
  /** Sustituto: últimos mensajes. */
  mensajes?: MensajeHilo[];
}

export interface PendienteSalida {
  clave: string;
  titulo: string;
  version: string;
}

export interface Pendientes {
  A3: ResumenCola;
  A4: ResumenCola;
  A5: ResumenCola;
  A6: ResumenCola;
  /** Finanzas: la misma cifra de `pendientes` de `/admin/finanzas/resumen`. */
  A7: ResumenCola;
  aprobaciones: ResumenCola;
  segunda_aprobacion: SegundaAprobacion_Output;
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
  /** Premios entregados dentro del plazo de su rifa. null: aún no ha entregado. */
  entregas_a_tiempo?: Cumplimiento | null;
  /** Reclamos de quienes compraron que ya tienen respuesta. null: no ha tenido. */
  reclamos_resueltos?: Cumplimiento | null;
  /** null: no ha hecho regalos. */
  regalos?: RegalosCumplidos | null;
  /** «03/2025» */
  en_clover_desde: string;
  /** Fecha y hora ISO 8601. */
  en_clover_desde_en: string;
  /** «Cali · En Clover desde 03/2025» */
  linea: string;
  cifras_pie: string;
  /** Cuántas personas con cuenta activa lo siguen. */
  seguidores: number | null;
  editables: string[];
  mensaje?: string | null;
}

export interface PerfilRifadorRespuesta {
  /** UUID. */
  usuario_id: string;
  /** La del país de la cuenta (ISO): en la que ve sus montos. */
  moneda?: string;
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

export interface PersonaConRoles {
  id: string;
  codigo: string;
  nombre: string;
  clave: string | null;
  roles: string[];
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

export interface PersonaRef {
  id: string;
  codigo: string;
  nombre: string;
  clave: string | null;
}

export interface PersonasAsignables {
  personas: PersonaConRoles[];
}

export interface PersonasDistintas {
  por: app__modulos__acceso__esquemas__PersonaPanel | null;
  /** Fecha y hora ISO 8601. */
  en: string;
}

/** Los premios de la rifa. En una de un solo premio, `premios` trae ese. */
export interface PlanPremios {
  es_combo: boolean;
  nombre: string | null;
  nombre_automatico: boolean;
  minimo: number;
  maximo: number;
  cuantos: number;
  suma: number;
  /** «3 premios por $ 220.000.000» */
  suma_texto: string | null;
  /** «2 de 3 premios con todo listo» */
  listos_texto: string;
  /** «2 de 3 cumplen» */
  cumplen_texto: string;
  premios: PremioPlan[];
  gastos: GastosSalida;
  /** Qué cambiar si los premios no llegan al mínimo. */
  arreglos: ArregloSalida[];
  entrega_texto: string | null;
}

export interface Plazo {
  /** Fecha y hora ISO 8601. */
  hasta: string;
  /** Qué te dijo el rifador. */
  que_dijo: string;
}

export interface PlazoElegido {
  plazo: '6_meses' | '1_ano' | 'sin_fecha';
}

export interface PolizaDeAseguradora {
  aseguradora: string;
  numero: string;
  valor_asegurado: number;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_hasta: string;
  /** Referencia ARC-… (propósito «poliza») */
  documento_ref: string;
}

/**
 * R11 · Entrega respaldada: póliza con la aseguradora aliada (se cotiza y se paga en R12), póliza propia o, sin
 * aseguradora, el respaldo de entrega Clover (hasta el tope; se firma en `/rifador/rifas/{codigo}/respaldo`).
 */
export interface PolizaEntrada {
  modo: 'aliada' | 'propia' | 'respaldo';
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
  /** false en «verificada»: el paso R11 no se pide. */
  aplica?: boolean;
}

export interface PorcentajeUsado {
  clave: string;
  pb: number;
  texto: string;
  fuente: string;
  referencia: string | null;
}

/**
 * C16 · Notificaciones. `resultados` y `premios` van siempre activas («Siempre te avisamos si ganas o no»).
 * Los avisos de pagos y de seguridad no salen aquí: siempre llegan.
 */
export interface Preferencias {
  /** Recordatorio el día del sorteo. */
  sorteos: boolean;
  /** Resultados de mis sorteos (fija: siempre activa) */
  resultados: boolean;
  /** Rifas nuevas según tus intereses. */
  novedades_rifas: boolean;
  /** Mensajes nuevos. */
  mensajes: boolean;
  /** Premios y entregas (fija: siempre activa) */
  premios?: boolean;
  /** Rifas nuevas de quienes sigo. */
  seguidos?: boolean;
  /** Recibir también por correo las rifas nuevas. */
  correo?: boolean;
  /** Quien rifa: preguntas en sus rifas. */
  preguntas?: boolean;
  /** Quien rifa: respuestas de las revisiones. */
  revisiones?: boolean;
  /** Quien rifa: sorteo y entrega. */
  sorteo_entrega?: boolean;
  /** Quien rifa: resumen de ventas, cada día a las 20:00. */
  resumen_ventas?: boolean;
  /** Las que no se pueden apagar. */
  fijas: string[];
}

/** Lo que no llega no cambia. */
export interface PreferenciasEntrada {
  sorteos?: boolean | null;
  resultados?: boolean | null;
  novedades_rifas?: boolean | null;
  mensajes?: boolean | null;
  premios?: boolean | null;
  seguidos?: boolean | null;
  correo?: boolean | null;
  preguntas?: boolean | null;
  revisiones?: boolean | null;
  sorteo_entrega?: boolean | null;
  resumen_ventas?: boolean | null;
}

export interface PreguntaFrecuente {
  clave: string;
  pregunta: string;
  respuesta: string;
}

export interface PreguntaSalida {
  gastado: number;
}

export interface PreguntasFrecuentes {
  secciones: SeccionAyuda[];
}

/** Un premio en una lista: ficha, tarjeta, boleto, pago y resultado. */
export interface PremioBreve {
  id: string;
  /** 1 es la portada. */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene. */
  portada_url?: string | null;
}

/**
 * R7 · Premio. La primera foto es la portada. En un combo, aquí solo van `nombre` (vacío: automático),
 * `descripcion` y `video`; lo de cada premio va en `/premios`.
 */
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

/** Un premio con todo lo suyo: datos, papeles, reglas y revisión. */
export interface PremioPlan {
  id: string;
  /** 1 es la portada. */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene. */
  portada_url?: string | null;
  tipo: 'vivienda' | 'vehiculo' | 'articulo';
  descripcion: string | null;
  datos: Record<string, unknown>;
  fotos: string[];
  portada: string | null;
  papeles: PapelPremio[];
  /** «Listo», «Falta el paz y salvo» o «2 de 3» */
  papeles_texto: string;
  /** Nada de este premio impide enviar la rifa. */
  listo: boolean;
  estado: 'por_revisar' | 'aprobado' | 'devuelto';
  estado_texto: string;
  /** Fecha y hora ISO 8601. */
  revisado_en: string | null;
  motivos: string[];
  /** Qué debe corregir el rifador en este premio. */
  observacion: string | null;
  puede_editar: boolean;
  chequeo: ReglaPremio[];
  /** Todas sus reglas cumplen o se aceptaron. */
  cumple: boolean;
  /** Días para entregarlo desde que se verifica a quien ganó. */
  plazo_dias: number;
}

/** Un premio del combo. Con `?parcial=true` se guarda lo que llegue. */
export interface PremioPlanEntrada {
  nombre?: string | null;
  categoria?: string | null;
  descripcion?: string | null;
  /** En pesos. */
  valor?: number | null;
  datos?: DatosPremioEntrada | null;
  /** Referencias de 3 a 8 fotos. */
  fotos?: string[] | null;
}

/** Un premio para quien compra. */
export interface PremioPublico {
  id: string;
  /** 1 es la portada. */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene. */
  portada_url?: string | null;
  tipo: 'vivienda' | 'vehiculo' | 'articulo';
  descripcion: string | null;
  /** Área, habitaciones, barrio, ciudad, color y qué incluye. */
  datos: Record<string, unknown>;
  fotos: string[];
  portada: string | null;
  /** Ruta de cada foto, en el orden de `fotos`. */
  fotos_url?: string[];
  revisado: boolean;
  papeles_revisados: string[];
  entrega_dias: number;
  entrega_texto: string;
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
  /** El archivo como lo subió el rifador. */
  video: string | null;
  /** El video listo para verse. null: no hay, o la rifa no se ha enviado a revisión. */
  video_revision?: VideoRevision | null;
}

export interface Presentacion {
  autor: Autor;
  texto: string;
  inicio: string[];
  sugerencias: string[];
  linea_fija: string;
  como_funciona: string;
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

export interface PropuestaFecha {
  /** Fecha y hora ISO 8601. */
  antes: string;
  /** Vacío: no se sabe qué hace esa lotería en festivo. Fecha y hora ISO 8601. */
  despues: string | null;
  festivo: string | null;
  loteria: string;
  numero_sorteo: string | null;
  /** La página oficial ya dice que su próximo sorteo es ese día. */
  lo_anuncia: boolean;
  pagina: string | null;
  caso_anterior: CasoAnterior | null;
  motivo: string | null;
}

export interface ProximoSorteo {
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria_codigo: string;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  vendidos: number;
  emitidos: number | null;
  verificada: boolean;
  cambia_de_dia: boolean;
  espera_firma: boolean;
  fecha_cambiada: boolean;
}

export interface ProximoSorteoDetalle {
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  loteria_codigo: string;
  loteria: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  vendidos: number;
  emitidos: number | null;
  verificada: boolean;
  cambia_de_dia: boolean;
  espera_firma: boolean;
  fecha_cambiada: boolean;
  rifador: string | null;
  como_se_gana: string;
  fecha: FechaDelSorteo | null;
  historial: PasoDeHistorial[];
}

export interface PruebaEntrada {
  /** La persona autorizó comparar su rostro con la cédula. */
  biometria_autorizada: boolean;
}

export interface PruebaSalida {
  /** UUID. */
  id: string;
  estado: 'abierta' | 'completa' | 'fallida' | 'vencida';
  /** En el orden en que hay que hacerlos; cambia cada vez. */
  pasos: ('frente' | 'izquierda' | 'derecha' | 'cerca')[];
  hechos: number;
  siguiente: ('frente' | 'izquierda' | 'derecha' | 'cerca') | null;
  /** Al completar: la que se manda como selfie en la verificación. */
  selfie_ref: string | null;
  /** Fecha y hora ISO 8601. */
  vence_en: string;
}

export interface Punto {
  titulo: string;
  texto: string;
}

export interface PuntoCarga {
  titulo: string;
  texto: string;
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

export interface Recordatorio {
  rifa_codigo: string;
  activo: boolean;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** Cuándo sale el aviso; null si no está activo o ya salió. Fecha y hora ISO 8601. */
  avisa_en: string | null;
  texto: string | null;
}

export interface RecordatorioBanco {
  /** Tapado. null: no tiene correo, el enlace queda en la app. */
  enviado_a: string | null;
  /** Cuándo le volvemos a recordar, si no la registra antes. Fecha y hora ISO 8601. */
  proximo_en: string | null;
  texto: string;
}

export interface RegaloNuevo {
  /** Si «dinero» se apaga en el panel: 409 REGALO_DINERO_APAGADO. */
  tipo: 'bono' | 'producto' | 'dinero';
  nombre?: string | null;
  /** La tienda del bono, o el producto. */
  descripcion?: string | null;
  /** Pesos enteros para cada persona. */
  valor: number;
  /** Ganadores, hasta 20. */
  cantidad: number;
  /** Foto (propósito «foto_regalo») */
  foto_ref?: string | null;
  /** Hasta cuándo sirve el bono. Fecha ISO (AAAA-MM-DD). */
  vence_bono?: string | null;
  /** Elegir al confirmar; entonces sobra `elegir_en`. */
  ahora_mismo?: boolean;
  /** Antes del cierre de ventas, hora de Colombia. Fecha y hora ISO 8601. */
  elegir_en?: string | null;
  /** «Me comprometo a entregarlo en 3 días y a subir la prueba» */
  acepta: boolean;
  /** Una por intento: repetir el envío no crea dos regalos. */
  clave_cliente?: string | null;
}

export interface RegalosCumplidos {
  cumplidos: number;
  total: number;
  /** «5 de 5 a tiempo» */
  texto: string;
}

export interface RegistroGiro {
  /** Pesos enteros: todo lo que falta por girar de esa rifa. */
  valor: number;
  /** Día en que salió del banco. Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  /** La que dio el banco. */
  referencia: string;
  /** Referencia ARC-… (propósito «soporte_giro»: PDF, JPG o PNG) */
  soporte_ref: string;
  nota?: string | null;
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
  /** No se alcanzó a leer: lo confirma una persona. */
  por_confirmar?: boolean;
}

export interface ReglaPremio {
  clave: string;
  /** Tipo de evidencia de la que sale. */
  papel: string | null;
  regla: string;
  dato: string;
  cumple: boolean;
  /** No cumplía y se aceptó con doble aprobación. */
  aceptada: boolean;
  /** Se puede pedir que se acepte aunque no cumpla. */
  aceptable: boolean;
  /** No se alcanzó a leer: lo confirma una persona. */
  por_confirmar?: boolean;
}

export interface Regreso {
  periodo?: 'dia' | 'semana' | 'mes';
  /** Con qué límite vuelve: es obligatorio los primeros meses. */
  limite: number;
  codigo: string;
}

export interface RegresoSalida {
  pedido_en: string;
  confirmar_desde: string;
  confirmar_hasta: string;
  se_puede_confirmar: boolean;
  periodo: 'dia' | 'semana' | 'mes';
  limite: number;
  moneda: string;
}

export interface Reloj {
  /** Fecha y hora ISO 8601. */
  hora_real: string;
  /** Fecha y hora ISO 8601. */
  hora_sistema: string;
  desplazamiento_segundos: number;
}

export interface RenovacionDocumento {
  estado: 'en_revision' | 'devuelta';
  /** Fecha y hora ISO 8601. */
  enviada_en: string;
  /** Por qué se devolvió y qué corregir. */
  motivo: string | null;
}

export interface Reporte {
  motivo_codigo: string;
  detalle?: string | null;
}

export interface ReporteAutomatica {
  /** Id en el registro (rifador) */
  registro_id?: string | null;
  /** Id del mensaje automático en el chat, si no tienes el del registro. */
  mensaje_id?: string | null;
  motivo_codigo: string;
  detalle?: string | null;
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

export interface ReportesPersona {
  abiertos: number;
  total: number;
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
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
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
  /** PSE y Bancolombia: la página del banco donde se aprueba el pago. */
  url_banco?: string | null;
  /** Si se está pagando con la llave Bre-B. */
  transferencia?: Transferencia | null;
  /** Daviplata: falta el código del mensaje (`POST /reservas/{id}/pagos/codigo`) */
  pide_codigo?: boolean;
  hubo_cobro?: boolean;
  cobro_texto?: string | null;
  reclamo?: string | null;
  accion?: string | null;
}

export interface ResultadoDevolucion {
  resultado?: 'hecha' | 'fallida';
  motivo?: string | null;
}

/** Lo que ve una persona en la página, el acta o el video del sorteo. */
export interface ResultadoEscrito {
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string;
  evidencia_ref: string;
  /** La página donde lo vio; queda en la bitácora. */
  enlace?: string | null;
  numero_sorteo_loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha_sorteo_loteria?: string | null;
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
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: 'loteria' | 'gna';
  /** Con número aleatorio: la transacción que trajo el número (GET /rifas/{codigo}/prueba-sorteo tiene la prueba completa) */
  transaccion?: string | null;
  loteria: string;
  /** Página de la lotería con sus resultados; null si no se conoce o no hay lotería. */
  resultados_url?: string | null;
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

/**
 * Aprobar o rechazar pide lo mismo que `POST /admin/verificaciones/{id}/decision`. «No asistió» la deja otra vez
 * por agendar.
 */
export interface ResultadoVideollamada {
  resultado: 'aprobada' | 'rechazada' | 'no_asistio';
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  permitir_nuevo_intento?: boolean | null;
  nota?: string | null;
  confirma_revision?: boolean | null;
  personas_distintas?: boolean | null;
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
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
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
  /** «loteria» o «gna» (número aleatorio) */
  tipo_sorteo?: string;
  /** Con número aleatorio dice «Número aleatorio» */
  loteria: string | null;
  loteria_corta: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  sorteo_texto: string | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en: string | null;
  cierre_texto: string | null;
  numero_autorizacion: string | null;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
  /** «5 garantías · Res. …» o «Verificada por Clover» */
  sello_compacto?: string | null;
  linea: string;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
  /** Solo si el sorteo pasó a otro día. */
  cambio_fecha?: CambioFechaPublico | null;
}

/** R12 · Revisa y paga (cinco garantías) o Revisa y envía (verificada). */
export interface ResumenSalida {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  nivel_nombre: string;
  /** false: se envía con POST …/envio, sin pasarela. */
  requiere_pago: boolean;
  /** Solo en «verificada»: todo listo para POST …/envio. */
  puede_enviar: boolean;
  premio: PremioSalida;
  plan_premios: PlanPremios;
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

/** Quién lo revisó. No se muestra a la gente. */
export interface RevisarTexto {
  revisado_por_abogado: string;
  /** O su equivalente en ese país. */
  tarjeta_profesional: string;
}

export interface Revision {
  texto?: string;
}

/** Quién aprobó, cuándo y qué comprobó. */
export interface RevisionPanel {
  revisada_por: string | null;
  /** Fecha y hora ISO 8601. */
  revisada_en: string;
  nivel_garantias: string;
  comprobaciones: ComprobacionHecha[];
}

export interface RevisionPoliza {
  acepta: boolean;
  motivo?: string | null;
}

/** Resultado de aprobar o devolver premios. */
export interface RevisionPremioSalida {
  codigo: string;
  estado: string;
  mensaje: string;
  plan_premios: PlanPremios;
}

/** Todo lo de una rifa para su rifador: pasos R7 a R12 y estado de la revisión (R13). */
export interface RifaDetalle {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias». En borrador, el que rige hoy. */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  nivel_nombre: string;
  estado: string;
  estado_visible: string;
  modo_operador: string;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  /** Fecha y hora ISO 8601. */
  creada_en: string;
  /** Fecha y hora ISO 8601. */
  actualizada_en: string;
  /** Fecha y hora ISO 8601. */
  enviada_en: string | null;
  /** Fecha y hora ISO 8601. */
  publicada_en: string | null;
  premio: PremioSalida;
  /** Los premios de la rifa: uno, o de 2 a 5 en un combo. */
  plan_premios: PlanPremios;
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
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades. */
  autoriza?: AutoridadSalida | null;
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
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  nombre: string | null;
  es_combo?: boolean;
  /** En un combo: «3 premios por $ 220.000.000» */
  suma_texto?: string | null;
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  cantidad_boletos: number | null;
  vendidos: number;
  /** Fecha y hora ISO 8601. */
  actualizada_en: string;
  /** Lo mismo de `GET /rifador/rifas/{codigo}`; solo si se pide `con_detalle`. */
  detalle?: RifaDetalle | null;
}

export interface RifaHallada {
  codigo: string;
  nombre: string | null;
  categoria: string | null;
  /** Código del grupo: con él se pone el dibujo si no hay foto. */
  grupo: string | null;
  es_combo: boolean;
  portada_url: string | null;
  rifador: RifadorTarjeta;
  precio: number | null;
  moneda: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** El nombre de la lotería con que juega. */
  loteria: string | null;
  /** Dónde se vende. */
  lugar: string;
  puede_comprar_aqui: boolean | null;
  /** Solo al buscar un código sale una que ya no está en venta. */
  estado: string;
  estado_texto: string;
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
  /** «verificada» o «cinco_garantias» */
  nivel_garantias: string;
}

/** A4 y A5: todo para revisar y radicar. */
export interface RifaPanelDetalle {
  codigo: string;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  /** A quién se le pasó la revisión o el trámite, si se le pasó a alguien. */
  responsable?: Record<string, unknown> | null;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  nivel_nombre: string;
  sello: SelloSalida;
  /** Lo que hay que confirmar para aprobar una rifa «verificada». Vacío en cinco garantías. */
  comprobaciones: ComprobacionRequerida[];
  revision: RevisionPanel | null;
  estado: string;
  modo_operador: string;
  premio: PremioSalida;
  /** Cada premio con sus papeles, sus reglas y su revisión. */
  plan_premios: PlanPremios;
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
  /** Sugerencia del asistente (riesgo_rifas). null si el asistente no está activo. */
  sugerencia?: SugerenciaPanel | null;
  /** Semáforo de la rifa y, en `premios`, el de los papeles de cada premio (por id) */
  revision_automatica?: Record<string, unknown> | null;
  observaciones: string | null;
  radicado: string | null;
  numero_autorizacion: string | null;
  /** Fecha y hora ISO 8601. */
  autorizada_en: string | null;
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades. */
  autoriza?: AutoridadSalida | null;
  historial: HistorialPanel[];
  tramites: TramitePanel[];
}

export interface RifaPanelFila {
  codigo: string;
  nombre: string | null;
  es_combo?: boolean;
  cuantos_premios?: number;
  estado: string;
  rifador: string;
  valor_premio: number | null;
  total_emitido: number | null;
  porcentaje_premio: string | null;
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: 'loteria' | 'gna';
  loteria: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  /** Fecha y hora ISO 8601. */
  creada_en?: string | null;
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
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
}

export interface RifadorFicha {
  nombre: string;
  verificado: boolean;
  /** Ruta de su foto; null si no tiene o no la muestra. */
  foto_url?: string | null;
  ciudad: string | null;
  en_clover_desde: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
  /** Cuántas personas lo siguen, con cuenta activa. */
  seguidores?: number;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

export interface RifadorHallado {
  /** Código público del rifador («US-100214») */
  codigo: string;
  nombre: string;
  /** Vacío si no eligió uno. */
  alias: string | null;
  ciudad: string | null;
  verificado: boolean;
  foto_url: string | null;
  /** 0: hoy no tiene rifas, pero se le puede seguir. */
  rifas_en_venta: number;
  lo_sigo: boolean;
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
  /** El certificado de Cámara que subió (ARC-…) */
  certificado_ref?: string | null;
}

export interface RifadorTarjeta {
  nombre: string;
  verificado: boolean;
  /** Ruta de su foto; null si no tiene o no la muestra. */
  foto_url?: string | null;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

export interface Sancion {
  motivo_codigo: string;
  motivo_detalle?: string | null;
  /** La suspensión es de 7 días. */
  tipo: 'advertencia' | 'suspension';
}

export interface Sancionar {
  tipo: 'advertencia' | 'suspension' | 'expulsion';
  /** Solo suspensión: 7, 30 o 90. */
  dias?: number | null;
  /** Lista «sancion» */
  motivo_codigo: string;
  /** Lo ve el usuario tal cual. */
  detalle_usuario: string;
  nota_interna?: string | null;
  ocultar_mensajes?: boolean;
  avisar_reportantes?: boolean;
  cerrar_grupo?: boolean;
}

export interface SeccionAyuda {
  titulo: string;
  preguntas: PreguntaFrecuente[];
}

export interface SegundaAprobacion_Input {
  nota?: string | null;
}

/** Si hay con quién aprobar los cambios de configuración. La regla de dos personas no cambia. */
export interface SegundaAprobacion_Output {
  /** Personas activas que pueden aprobar. */
  personas: number;
  /** True si hay menos de dos: mostrar `texto`. */
  falta: boolean;
  texto: string | null;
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
  /** cumplida (con evidencia) · pendiente (llega cuando avance el trámite) · no_aplica (su nivel no la tiene) */
  estado: 'cumplida' | 'pendiente' | 'no_aplica';
  /** «Esta rifa no tiene todavía autorización de operador.» */
  explicacion: string;
  /** Solo si está cumplida. */
  evidencia: EvidenciaGarantia | null;
}

export interface SelloSalida {
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel: 'verificada' | 'cinco_garantias';
  nivel_nombre: string;
  /** Las cinco garantías cumplidas. */
  completo: boolean;
  /** Sello compacto: «5 garantías · Res. …» o «Verificada por Clover» */
  resumen: string;
  /** Lo que esta rifa no tiene todavía. null con cinco garantías. */
  aviso: string | null;
  filas: SelloFila[];
}

export interface SeparacionFunciones {
  aprobaron_la_rifa: app__modulos__sorteos__esquemas__PersonaPanel[];
  fuente_1: app__modulos__sorteos__esquemas__PersonaPanel | null;
  fuente_2: app__modulos__sorteos__esquemas__PersonaPanel | null;
  confirmo: app__modulos__sorteos__esquemas__PersonaPanel | null;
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

export interface SiempreSalida {
  gastado: number;
  devuelto: number;
  premios: number;
  boletos: number;
}

/** R8 · Simulador público. */
export interface SimulacionEntrada {
  cantidad: number;
  precio: number;
  valor_premio: number;
  poliza?: 'aliada' | 'propia' | 'respaldo';
  /** Por omisión, el nivel de las rifas nuevas (GET /entorno) */
  nivel_garantias?: ('verificada' | 'cinco_garantias') | null;
  /** Optativa; si no cumple el tope, lo dice. */
  compra_minima?: number | null;
  /** «rifador»: el impuesto del premio se descuenta de lo que le queda. */
  quien_paga_gastos?: ('rifador' | 'ganador') | null;
}

export interface SimulacionSalida {
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  tamano_por_validar: boolean;
  aviso_tamano: string | null;
  regla_40: Regla40Salida;
  compra_minima: CompraMinimaSalida;
  /** Si se mandó `quien_paga_gastos`. */
  impuesto_premio?: ImpuestoSimulado | null;
  pago_previo: PagoPrevioSimulado;
  conceptos: ConceptoSimulacion[];
  /** false: el premio no llega al mínimo del nivel y así no se puede enviar. */
  cumple: boolean;
  /** Para mostrar junto a las cuentas cuando `cumple` es false. */
  aviso_no_cumple: string | null;
  /** Siempre salen, también si no cumple. */
  escenarios: EscenarioSalida[];
  numeracion: string;
  ayuda: string;
  ayuda_precio: string;
  /** Siempre null: las cuentas ya no se ocultan. Usa `aviso_no_cumple`. */
  cuentas_ocultas?: string | null;
  nota: string;
}

export interface SolicitudCambioFecha {
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  /** Lo leen los compradores. */
  motivo: string;
  /** El aviso de la lotería. */
  enlace?: string | null;
  /** Solo en rifas con autorización. */
  acto?: string | null;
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

export interface SolicitudCertificado {
  /** De `POST /archivos` con propósito `certificado_camara`. */
  archivo_ref: string;
}

export interface SolicitudCodigo {
  canal: 'correo' | 'celular';
  destino: string;
}

/** Los mismos datos con los que después se guarda: el código solo sirve para esa cuenta. */
export interface SolicitudCodigoCuenta {
  banco?: string | null;
  tipo?: string | null;
  numero?: string | null;
  numero_confirmacion?: string | null;
  certificacion_ref?: string | null;
  titular_certificacion?: string | null;
  numero_certificacion_ultimos4?: string | null;
  /** Obligatorio: el de `POST /rifador/cuenta-bancaria/codigo`. */
  codigo?: string | null;
  /** Sin él, lo elige Clover. */
  canal?: ('correo' | 'celular') | null;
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
  /** Obligatorio: el de `POST /rifador/cuenta-bancaria/codigo`. */
  codigo?: string | null;
}

/** Una persona resuelve la duda: elige una fuente o escribe lo que ve. */
export interface SolicitudDecision {
  /** 3: el que escribió otra persona. */
  fuente?: (1 | 2 | 3) | null;
  escrito?: ResultadoEscrito | null;
  /** «Abrí las dos copias y comparé con el video del sorteo» */
  revise?: boolean;
  /** Acepta que la rifa pase al día en que jugó la lotería. */
  pasar_fecha?: boolean;
  motivo?: string | null;
  enlace?: string | null;
}

export interface SolicitudIngreso {
  canal: 'correo' | 'celular';
  destino: string;
  codigo: string;
  app?: 'compradores' | 'rifadores' | 'panel';
}

export interface SolicitudLectura {
  /** ARC-… con proposito=certificacion_bancaria. */
  certificacion_ref: string;
}

/** C6 «Pagar»: medio elegido en la hoja «Elige cómo pagar». */
export interface SolicitudPago {
  medio: string;
  /** Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación» */
  ubicacion?: UbicacionCompra | null;
  /** Para pagar sin salir de la app; sin él, `url_pasarela`. */
  cobro?: DatosCobro | null;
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

/** R2 · Lo que se puede revisar antes de enviar el código. Sin sesión: no se guarda nada. */
export interface SolicitudValidacion {
  tipo_persona: 'natural' | 'juridica';
  /** Solo jurídica. */
  nit?: string | null;
  /** La de la persona o, en jurídica, la del representante legal. */
  cedula?: string | null;
  /** Por dónde quiere recibir el código. */
  canal: 'correo' | 'celular';
  destino?: string | null;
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
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: 'loteria' | 'gna';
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
  /** Por qué Clover no confirmó solo y espera a una persona. */
  duda?: ('no_coinciden' | 'una_fuente' | 'sin_lectura' | 'otro_dia' | 'por_confirmar') | null;
  confirmado_como?: ('clover' | 'una_persona' | 'personas') | null;
  /** Hasta cuándo se puede decidir la duda sin demora. Fecha y hora ISO 8601. */
  decidir_antes?: string | null;
  numero_premio_mayor: string | null;
  /** Vacío si lo confirmó Clover. */
  confirmo?: app__modulos__sorteos__esquemas__PersonaPanel | null;
  regla: string;
  capturas: CapturaSalida[];
  diferencias: Diferencia[];
  /** Con número aleatorio: la que trajo el número. */
  transaccion?: string | null;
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
  /** A quiénes se les puede pedir que confirmen; vacía si todavía no se puede. */
  pueden_confirmar?: app__modulos__sorteos__esquemas__PersonaPanel[];
  pedido_confirmacion?: ConfirmacionPedida | null;
  /** Vacío con número aleatorio. */
  lectura?: LecturaDelSorteo | null;
  fecha?: FechaDelSorteo | null;
}

/** R9 · Sorteo. */
export interface SorteoEntrada {
  loteria?: string | null;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha?: string | null;
  /** Solo con número aleatorio: hora de Colombia. Sin ella, la que tenía o 20:00. */
  hora?: string | null;
  /** Dónde se vende. Sin este campo queda como estaba (al crear: todo el país) */
  lugar?: LugarEntrada | null;
}

export interface SorteoFicha {
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: 'loteria' | 'gna';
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
  /** Solo si el sorteo pasó a otro día. */
  cambio_fecha?: CambioFechaPublico | null;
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
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: 'loteria' | 'gna';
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
  /** Por qué Clover no confirmó solo y espera a una persona. */
  duda?: ('no_coinciden' | 'una_fuente' | 'sin_lectura' | 'otro_dia' | 'por_confirmar') | null;
  confirmado_como?: ('clover' | 'una_persona' | 'personas') | null;
  /** Hasta cuándo se puede decidir la duda sin demora. Fecha y hora ISO 8601. */
  decidir_antes?: string | null;
  /** El confirmado. */
  numero_premio_mayor?: string | null;
  /** Vacío si lo confirmó Clover. */
  confirmo?: app__modulos__sorteos__esquemas__PersonaPanel | null;
}

export interface SorteoRifador {
  rifa_codigo: string;
  rifa_nombre: string | null;
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
  estado: string;
  estado_visible: string;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: 'loteria' | 'gna';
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
  /** Cuándo se sortea otra vez, si salió un número sin vender y la regla es repetir. */
  siguiente_intento?: SorteoProgramado | null;
}

export interface SorteoSalida {
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: 'loteria' | 'gna';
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
  lugar: LugarSalida;
  /** Falso en un borrador en el que todavía nadie eligió dónde se vende: `lugar` trae el de omisión. */
  lugar_elegido: boolean;
}

/** «Sugerencia del asistente» (proveedor `riesgo_rifas`, dueño: asistente). Nunca decide: sugiere. */
export interface SugerenciaPanel {
  /** Código de la acción sugerida: revisar_primero, revisar_con_cuidado o sin_alertas. */
  accion: string;
  motivo: string;
  confianza: number;
  senales?: string[];
  modelo?: string | null;
  /** Fecha y hora ISO 8601. */
  cuando?: string | null;
  pie?: string | null;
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
  /** El mismo código (se conserva para las apps que ya lo leen) */
  codigo_corto?: string | null;
  /** Fecha y hora ISO 8601. */
  comprado_en?: string | null;
  /** Valor pagado por el boleto, en pesos. */
  valor?: number | null;
  /** «Laura R.» */
  titular?: string | null;
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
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
  /** Ruta de la foto; null si no tiene. */
  portada_url?: string | null;
  rifador: RifadorTarjeta;
  precio: number | null;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo: string | null;
  cantidad: number | null;
  vendidos: number;
  disponibles: number;
  porcentaje_vendido: number;
  /** «64 % vendido · 342 disponibles» */
  progreso: string;
  /** Sello compacto: «5 garantías · Res. …» o «Verificada por Clover» */
  sello: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: 'verificada' | 'cinco_garantias';
  /** null en «verificada»: nunca un número de relleno. */
  numero_autorizacion: string | null;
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
  /** Boletos por compra como mínimo. 1: sin mínimo. */
  compra_minima?: number;
  /** Lo que cuesta la compra mínima, en pesos. */
  pago_minimo?: number | null;
  lugar: LugarSalida;
  /** Si se vende donde está la persona. null: no sabemos dónde está. */
  puede_comprar_aqui?: boolean | null;
  /** Varios premios para la misma persona. */
  es_combo?: boolean;
  /** Solo en un combo. */
  premios?: PremioBreve[];
}

export interface TextoLegalSalida {
  clave: string;
  pais: string;
  /** En el que viene. Si no hay traducción, es el del país. */
  idioma: string;
  version: string;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_desde: string;
  titulo: string;
  /** «Lo importante, en corto» */
  corto: Punto[];
  puntos: Punto[];
  /** false: es una traducción para leer; vale la del `idioma_legal` del país. */
  vale: boolean;
  /** Para mostrar arriba de una traducción. */
  aviso: string | null;
  revision: 'por_revisar' | 'revisado';
  /** «Por revisar por abogado» */
  revision_texto: string;
  /** SHA-256 del texto exacto. */
  huella: string;
}

export interface TextoPanel {
  /** UUID. */
  id: string;
  clave: 'terminos' | 'terminos-rifadores' | 'politica-datos';
  nombre: string;
  idioma: 'es' | 'en' | 'pt';
  /** false: es una traducción para leer. */
  vale: boolean;
  version: string;
  /** Fecha ISO (AAAA-MM-DD). */
  vigente_desde: string;
  titulo: string;
  corto: Punto[];
  puntos: Punto[];
  revision: 'por_revisar' | 'revisado';
  /** false: espera que otra persona anote la revisión. */
  publicado: boolean;
  abogado: string | null;
  /** false si lo cargaste tú, ya está publicado o es un texto de base. */
  puedo_revisar: boolean;
  huella: string;
}

export type Tipo = 'aprobacion' | 'rechazo_rifa' | 'desembolso' | 'devolucion' | 'bloqueo_sancion' | 'configuracion' | 'sorteo' | 'entrega' | 'caso_alerta' | 'ingreso' | 'exportacion' | 'consulta' | 'compra' | 'otro';

export type TipoAsignacion = 'perfil' | 'rifa' | 'autorizacion';

export interface Tope {
  tope: number;
  motivo_codigo: string;
  motivo_detalle: string;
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
  /** Lo que adjuntó el equipo al registrar la respuesta (ARC-…). null: no adjuntó nada. */
  documento_ref?: string | null;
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

/**
 * Pagar con la llave Bre-B. `estado`: esperando (falta que transfiera) · buscando (ya avisó) · valor_distinto ·
 * vencida · dejada (pagó de otra forma o canceló) · por_devolver · devuelta · pagada.
 */
export interface Transferencia {
  estado: 'esperando' | 'buscando' | 'valor_distinto' | 'vencida' | 'dejada' | 'por_devolver' | 'devuelta' | 'pagada';
  titulo: string;
  textos: string[];
  llave: string;
  /** A nombre de quién sale en el banco. */
  titular: string;
  /** Exacto: con otro valor no se reconoce el pago. */
  valor: number;
  valor_texto: string;
  precio: number;
  /** Lo que pone Clover: precio menos valor. */
  aporte: number;
  aporte_texto: string;
  moneda?: string;
  /** Lo que dice el QR del banco, para pintarlo. null: solo la llave. */
  qr?: string | null;
  /** Fecha y hora ISO 8601. */
  vence_en: string;
  segundos_restantes: number;
  /** Cuándo tocó «Ya transferí» Fecha y hora ISO 8601. */
  avisaste_en?: string | null;
  /** Fecha y hora ISO 8601. */
  se_busca_hasta: string;
  recibido?: ValorRecibido | null;
  devolucion?: DevolucionTransferencia | null;
  puede_avisar?: boolean;
  puede_pedir_devolucion?: boolean;
  puede_dar_llave?: boolean;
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
  /** limite_oficial | cabecera_mas_cercana | fuera_de_cobertura | sin_datos. */
  metodo: string;
  /** null = no se puede asegurar con el método aproximado. */
  en_colombia: boolean | null;
  /** Distancia a la cabecera (método aproximado) */
  distancia_km: number | null;
  aproximado: boolean;
}

export interface UnaVista {
  /** Hasta qué segundo del video llegó (se guarda el mayor) */
  segundos?: number;
  /** «deslizo»: pasó al siguiente video. Con menos de 3 segundos, baja un poco ese tema. */
  salida?: ('deslizo' | 'otra') | null;
  /** En un combo, el premio al que saltó: de los intereses, la vista cuenta solo para ese. UUID. */
  premio_id?: string | null;
  /** Código del video. */
  codigo: string;
}

export interface UnirConPago {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** El pago, `PG-…`. */
  referencia: string;
}

export interface Unirse {
  enlace?: string | null;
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
  /** es, en o pt. null: el del teléfono o navegador. */
  idioma?: string | null;
  /** Donde compra o rifa. No depende del idioma. */
  pais?: string;
}

export interface ValidacionRegistro {
  /** true: pide el código con `POST /acceso/codigos`. */
  puede_seguir: boolean;
  /** Lo que hay que corregir, junto al campo. */
  campos: CampoPorCorregir[];
  /** Frase fija para mostrar siempre: no dice si ya hay una cuenta. */
  aviso: string;
}

export interface ValorLimite {
  /** Pesos enteros. */
  valor: number;
}

export interface ValorRecibido {
  valor: number;
  valor_texto: string;
  /** Lo que llegó menos lo que se pidió: negativo si faltó. */
  diferencia: number;
  diferencia_texto: string;
}

export interface Valoracion {
  util: boolean;
}

/** Una compra. Sin documento ni contacto del comprador. */
export interface VentaReciente {
  /** Alias del comprador, o «Comprador» si no tiene. */
  alias: string;
  /** «Laura R.» */
  nombre_publico: string;
  /** Ruta de su foto; null si no tiene o no la muestra. */
  foto_url?: string | null;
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

/** R6 · Las ventas de una rifa en venta y sus últimas compras, para el inicio. */
export interface VentasDeUnaRifa {
  ventas: VentasRifaRespuesta;
  /** Las tres últimas compras. */
  recientes: VentaReciente[];
}

export interface VentasDepartamento {
  /** «Antioquia»; «Otros o sin dato» junta los de pocos compradores. */
  nombre: string;
  boletos: number;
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
  /** El de la rifa en este momento: cambia al confirmarse el sorteo. */
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  actualizado_en: string;
  emitidos: number;
  hoy: VentasRifaHoy;
  total: VentasRifaTotal;
  compradores_distintos: number;
  /** Cuántas compras, contadas igual que `/ventas/recientes`. */
  compras: number;
  /** Boletos por departamento, sin la ubicación de nadie: solo se nombra desde 3 compradores. */
  por_departamento: VentasDepartamento[];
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

export interface VerDocumento {
  /** Lista «ver_documento» */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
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
  /** null en «verificada»: nunca un número de relleno. */
  autorizacion: string | null;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
  sello: Record<string, unknown>;
  historial: PasoLineaTiempo[];
  /** Fecha y hora ISO 8601. */
  anulado_en?: string | null;
  anulado_texto?: string | null;
  motivo_anulacion?: string | null;
  texto?: string | null;
  /** El mismo código (se conserva para las apps que ya lo leen) */
  codigo_corto?: string | null;
  rifa_codigo?: string | null;
  /** Quien gana se lleva todos los premios. */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no. */
  premios?: PremioBreve[];
  cantidad_boletos?: number | null;
  vendidos?: number | null;
  /** Fecha y hora ISO 8601. */
  cierre_ventas_en?: string | null;
  /** Fecha y hora ISO 8601. */
  fecha_sorteo?: string | null;
  /** «loteria» o «gna» (número aleatorio) */
  tipo_sorteo?: string;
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

export interface VerificacionDetalle {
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
  /** Semáforo: `color` (verde, amarillo, rojo), `texto`, `accion` y `razones`. */
  revision_automatica?: Record<string, unknown> | null;
  /** A quién se le pasó, si se le pasó a alguien. */
  responsable?: app__modulos__acceso__esquemas__PersonaPanel | null;
  /** null si no ha dado su registro de jugador. Fecha ISO (AAAA-MM-DD). */
  nacimiento: string | null;
  /** Cuál de sus envíos es este. */
  intento: number;
  intentos: number;
  compras: ComprasPersona;
  reportes: ReportesPersona;
  puedes_ver_documento: boolean;
  imagenes: ImagenVerificacion[];
  /** El de Cámara de Comercio; solo empresas. */
  certificado_url?: string | null;
  /** null: no se leyó. */
  certificado_lectura?: LecturaPapel[] | null;
  /** Otras cuentas con su documento, cara o banco. */
  repetidas?: CuentaRepetida[];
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
  /** Semáforo: `color` (verde, amarillo, rojo), `texto`, `accion` y `razones`. */
  revision_automatica?: Record<string, unknown> | null;
  /** A quién se le pasó, si se le pasó a alguien. */
  responsable?: app__modulos__acceso__esquemas__PersonaPanel | null;
}

export interface VideoPremio {
  /** Admite Range y no pide sesión. */
  url: string;
  portada_url: string;
  duracion_segundos: number;
}

export interface VideoRevision {
  estado: 'preparando' | 'listo' | 'no_se_pudo';
  /** El que se puede ver, por GET /archivos/{referencia}/contenido. */
  archivo: string | null;
  portada: string | null;
  duracion_segundos: number | null;
}

export interface VideollamadaPanel {
  /** UUID. */
  id: string;
  /** UUID. */
  verificacion_id: string;
  /** UUID. */
  rifador_id: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  representante_nombre: string | null;
  tipo_persona: string;
  /** pedida, agendada o resuelta. */
  estado: string;
  estado_visible: string;
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  /** Fecha y hora ISO 8601. */
  agendar_antes_de: string;
  /** Sigue sin agendar y ya pasó el plazo. */
  vencida: boolean;
  /** Fecha y hora ISO 8601. */
  agendada_para: string | null;
  agendada_por: string | null;
  enlace: string | null;
  inasistencias: number;
  /** aprobada o rechazada. */
  resultado: string | null;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
  resuelta_por: string | null;
}

/** La videollamada de esta verificación. `estado`: pedida (por agendar), agendada o resuelta. */
export interface VideollamadaRifador {
  /** UUID. */
  id: string;
  estado: 'pedida' | 'agendada' | 'resuelta';
  /** Fecha y hora ISO 8601. */
  pedida_en: string;
  /** A más tardar cuándo la agendamos. Fecha y hora ISO 8601. */
  agendar_antes_de: string;
  /** Fecha y hora ISO 8601. */
  agendada_para: string | null;
  /** Solo mientras está agendada. */
  enlace: string | null;
  inasistencias: number;
}

export interface app__modulos__acceso__esquemas__PersonaPanel {
  id: string;
  codigo: string;
  nombre: string;
  clave: string | null;
}

export interface app__modulos__aprobaciones__esquemas__AccionSalida {
  accion: string;
  titulo: string;
  objeto_tipo: string;
  permiso_pedir: string;
  permiso_aprobar: string;
  lista_motivos: string;
  lista_rechazo: string | null;
}

export interface app__modulos__asistente__esquemas__AccionSalida {
  id: string;
  tipo: string;
  estado: string;
  datos: Record<string, unknown>;
  resultado: Record<string, unknown> | null;
  /** Fecha y hora ISO 8601. */
  vence_en: string;
  /** Fecha y hora ISO 8601. */
  creada_en: string | null;
  /** Fecha y hora ISO 8601. */
  resuelta_en: string | null;
}

export interface app__modulos__asistente__esquemas__Cierre {
  motivo_codigo: string;
  detalle?: string | null;
}

export interface app__modulos__asistente__esquemas__Confirmacion {
  /** Debe ser true: la persona tocó el botón de confirmar. */
  confirmo: boolean;
  /** Para «reservar»: el MISMO objeto que POST /rifas/{codigo}/reservas (latitud, longitud, precisión y hora del dispositivo). Obligatoria donde la compra normal la exige; si no, queda la marca «sin ubicación». */
  ubicacion?: UbicacionCompra | null;
}

export interface app__modulos__asistente__esquemas__Escalamiento {
  destino: 'cumplimiento' | 'superadministrador' | 'reportes';
  motivo_codigo: string;
  detalle: string;
}

export interface app__modulos__asistente__esquemas__NuevoMensaje {
  /** Lo que escribe la persona. Si parece un número de tarjeta, responde 422 DATOS_DE_TARJETA y no se guarda. */
  texto: string;
  /** Referencias ARC-… subidas a /archivos. */
  adjuntos?: string[];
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
  /** Página de la lotería con sus resultados. */
  resultados_url?: string | null;
}

export interface app__modulos__dinero_entrega__rutas__Cierre {
  /** «Revisé el acta, la declaración juramentada y la foto.» */
  revisado: boolean;
  /** Casillas de la lista de revisión. */
  revision?: Record<string, boolean>;
}

export interface app__modulos__dinero_entrega__rutas__DecisionVerificacion {
  decision: 'aprobar' | 'rechazar';
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  nota?: string | null;
}

export interface app__modulos__dinero_entrega__rutas__Motivo {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface app__modulos__en_vivo__rutas__CuerpoPresencia {
  /** Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie. UUID. */
  sesion: string;
}

export interface app__modulos__en_vivo__rutas__CuerpoReporte {
  motivo: string;
  detalle?: string | null;
  comentario_id?: number | null;
}

export interface app__modulos__regalos__rutas__Confirmacion {
  mensaje?: string | null;
  /** Mostrar el mensaje en el perfil del rifador, sin el valor. */
  mostrar?: boolean;
}

export interface app__modulos__regalos__rutas__Resolucion {
  respuesta: 'entregar_otra_vez' | 'si_se_entrego' | 'bono_mismo_valor';
  /** La ven los dos. */
  explicacion: string;
}

export interface app__modulos__respaldo__rutas__Motivo {
  motivo: string;
}

export interface app__modulos__respaldo__rutas__Respuesta {
  /** true: acepto el equivalente · false: prefiero esperar el original. */
  acepta: boolean;
}

/**
 * A3 · Aprobar o rechazar.
 *
 * - Rechazar: `motivo_codigo` de la lista `rechazo_perfil` (`GET /admin/motivos?lista=rechazo_perfil`) y
 *   `motivo_detalle` (nota interna, mínimo 20 caracteres; el rifador no la ve). Compatibilidad: con uno de los
 *   5 códigos de la primera ronda se acepta la nota en `motivo`, como antes.
 * - Identidad repetida: `persona_con_otra_cuenta` (es la misma persona) o `suplantacion` (usa la identidad de otra;
 *   además abre una alerta para cumplimiento con las dos cuentas).
 * - `permitir_nuevo_intento` (por defecto true): con `cedula_alterada`, `menor_de_edad`, `cedula_registrada` o los
 *   dos de identidad repetida queda en false (pedir true con esos motivos → 422 NUEVO_INTENTO_NO_PERMITIDO).
 * - Aprobar: `confirma_revision: true` («Revisé la cédula y la selfie…») siempre, y `nota` (o `motivo`) de al menos
 *   20 caracteres cuando el proveedor no aprobó solo. Sin las fotos ni videollamada agendada, 422
 *   VERIFICACION_SIN_FOTOS.
 * - Aprobar cuando su cara se parece a la de otra cuenta: `personas_distintas: true` y la nota; si falta, 422
 *   IDENTIDAD_REPETIDA.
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
  /** «Comparé las fotos: se parecen, pero son dos personas». No se vuelve a avisar. */
  personas_distintas?: boolean | null;
}

export interface app__modulos__rifas__esquemas__LoteriaSalida {
  codigo: string;
  nombre: string;
  /** «Juega los viernes · 23:00» */
  juega: string;
}

export interface app__modulos__social_mensajes__esquemas__Motivo {
  motivo_codigo: string;
  motivo_detalle?: string | null;
}

export interface app__modulos__social_mensajes__esquemas__NuevoMensaje {
  texto?: string | null;
  /** Referencias «ARC-…» (propósito adjunto_mensaje) */
  adjuntos?: string[];
  /** Compartir una rifa (tarjeta) */
  rifa_codigo?: string | null;
  /** Para reintentar sin duplicar. */
  id_cliente?: string | null;
}

export interface app__modulos__social_mensajes__esquemas__Respuesta {
  motivo_codigo: string;
  /** La ve el usuario tal cual. */
  respuesta: string;
}

export interface app__modulos__soporte_control__esquemas__Escalamiento {
  /** finanzas | cumplimiento | operaciones. */
  area: string;
  /** Lista «sop_escalar_caso» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

export interface app__modulos__soporte_control__esquemas__PedidoExportacion {
  /** rifas | ventas | resultados | derechos | bitacora | ficha; con Transparencia activa, también sorteos-y-pruebas | boletos-sellados | transmisiones (sus fechas filtran por el sorteo, la compra o la transmisión) */
  reporte: string;
  /** pdf | xlsx | csv. */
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

export interface app__modulos__soporte_control__esquemas__Resolucion {
  /** accion_tomada | sin_accion. */
  resultado: string;
  /** Respuesta para el usuario (obligatoria con acción) */
  respuesta?: string | null;
  accion?: string | null;
  /** Lista «cerrar_sin_accion» (si es sin acción) */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface app__modulos__sorteos__esquemas__PersonaPanel {
  id: string;
  nombre: string;
}

export interface app__modulos__transparencia__rutas__CuerpoPresencia {
  /** Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie. UUID. */
  sesion: string;
  destino: 'pagina' | 'app';
  dispositivo: 'android' | 'iphone' | 'computador' | 'otros';
}

export interface app__modulos__transparencia__rutas__CuerpoReporte {
  codigo: string;
  hash_archivo: string;
  diferencias?: Record<string, unknown>[];
  nota?: string | null;
}

// ---- Operaciones ----

/** Estado de una ruta según ESTADO.md: «listo», «pendiente» o implementada fuera del plan. */
export type EstadoOperacion = 'listo' | 'pendiente' | 'fuera_del_plan';

/** Tipos de cada operación: parámetros de ruta, consulta, encabezados, cuerpo y respuesta de éxito. */
export interface Operaciones {
  /** Quién está en vivo ahora y lo que viene · En vivo · listo */
  'GET /en-vivos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** El en vivo de una rifa: antes, durante y después, con un solo enlace · En vivo · listo */
  'GET /rifas/{codigo}/en-vivo': {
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
  /** Lo que cambia mientras está en vivo (se pide cada 2 segundos) · En vivo · listo */
  'GET /rifas/{codigo}/en-vivo/pulso': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** La página del en vivo, igual para todos · En vivo · listo */
  'GET /rifas/{codigo}/en-vivo/publico': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** El reproductor avisa que sigue abierto (cada 30 segundos) · En vivo · listo */
  'POST /rifas/{codigo}/en-vivo/presencia': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: app__modulos__en_vivo__rutas__CuerpoPresencia;
    salida: null;
  };
  /** Lo de quien mira: si lo sigue, si puede comentar, si ya dio me gusta · En vivo · listo */
  'GET /rifas/{codigo}/en-vivo/mio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, boolean>;
  };
  /** Comentar en el en vivo · En vivo · listo */
  'POST /rifas/{codigo}/en-vivo/comentarios': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoComentario;
    salida: Record<string, unknown>;
  };
  /** Quitar un comentario · En vivo · listo */
  'DELETE /rifas/{codigo}/en-vivo/comentarios/{comentario_id}': {
    ruta: {
      codigo: string;
      comentario_id: number;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Dar me gusta (una vez por persona) · En vivo · listo */
  'PUT /rifas/{codigo}/en-vivo/me-gusta': {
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
  /** «Recordarme» un en vivo programado · En vivo · listo */
  'PUT /rifas/{codigo}/en-vivo/recordatorio': {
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
  /** Ya no recordarme · En vivo · listo */
  'DELETE /rifas/{codigo}/en-vivo/recordatorio': {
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
  /** Reportar el en vivo o un comentario · En vivo · listo */
  'POST /rifas/{codigo}/en-vivo/reportes': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__en_vivo__rutas__CuerpoReporte;
    salida: null;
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
  /** Lo que necesita la app para cobrar con ese medio sin sacar a la persona (C6) · fuera_del_plan */
  'GET /reservas/{reserva_id}/pagos/formulario': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: {
      medio: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: FormularioPago;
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
  /** Daviplata: entregar el código que llegó por mensaje de texto (C6) · fuera_del_plan */
  'POST /reservas/{reserva_id}/pagos/codigo': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CodigoPago;
    salida: ResultadoCompra;
  };
  /** Daviplata: pedir otro código (C6) · fuera_del_plan */
  'POST /reservas/{reserva_id}/pagos/codigo/otro': {
    ruta: {
      /** UUID. */
      reserva_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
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
  /** A donde vuelve quien pagó en la página de la pasarela: se le pregunta a ella cómo quedó · fuera_del_plan */
  'GET /pagos/{referencia}/vuelta': {
    ruta: {
      referencia: string;
    };
    consulta: {
      /** El identificador que puso la pasarela. */
      id?: string;
    };
    encabezados: never;
    cuerpo: never;
    salida: unknown;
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
  /** Preguntas frecuentes de cada app, con los plazos y porcentajes vigentes · C16 · R18 · listo */
  'GET /ayuda/preguntas': {
    ruta: never;
    consulta: {
      app: 'compradores' | 'rifadores';
    };
    encabezados: never;
    cuerpo: never;
    salida: PreguntasFrecuentes;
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
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: app__modulos__catalogo__rutas__LoteriaSalida[];
  };
  /** Fechas válidas de sorteo: los días en que juega esa lotería, ya corridos por festivo (R9) · R9 · listo */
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
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: string[];
  };
  /** Lista única de categorías con su código, su grupo para compradores y su estado (C1, R7, A11) · C1 · R7 · A11 · listo */
  'GET /categorias/catalogo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CatalogoCategorias;
  };
  /** Festivos de Colombia de cualquier año, calculados con la ley Emiliani (A5, A7, R4, R9) · A5 · A7 · R4 · listo */
  'GET /calendario/festivos': {
    ruta: never;
    consulta: {
      anio: number;
    };
    encabezados: {
      authorization?: string | null;
    };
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
  /** Idiomas de Clover · Todas · listo */
  'GET /idiomas': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: IdiomaSalida[];
  };
  /** Países con su moneda y su hora, y si están activos · Todas · listo */
  'GET /paises': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PaisSalida[];
  };
  /** Países, con la autoridad que vigila las rifas en cada uno (A11) · A11 · listo */
  'GET /admin/configuracion/paises': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PaisPanel[];
  };
  /** Los textos legales de un país, con los que esperan revisión (A11) · fuera_del_plan */
  'GET /admin/configuracion/paises/{codigo}/textos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: TextoPanel[];
  };
  /** Cargar un texto legal. Nadie lo ve hasta que otra persona anota la revisión · fuera_del_plan */
  'POST /admin/configuracion/paises/{codigo}/textos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CargarTexto;
    salida: TextoPanel;
  };
  /** Anotar quién revisó el texto y publicarlo. Lo hace otra persona (idempotente) · fuera_del_plan */
  'POST /admin/configuracion/paises/{codigo}/textos/{texto_id}/revision': {
    ruta: {
      codigo: string;
      /** UUID. */
      texto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RevisarTexto;
    salida: TextoPanel;
  };
  /** En qué países pedí «Avísame cuando abran» · fuera_del_plan */
  'GET /usuarios/yo/avisos-de-paises': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosDePaises;
  };
  /** «Avísame cuando abran» en un país (idempotente) · fuera_del_plan */
  'PUT /usuarios/yo/avisos-de-paises/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosDePaises;
  };
  /** Ya no quiero ese aviso (idempotente) · fuera_del_plan */
  'DELETE /usuarios/yo/avisos-de-paises/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosDePaises;
  };
  /** Términos, términos de rifadores o política de datos, en el idioma pedido (C16) · C16 · listo */
  'GET /textos-legales/{clave}': {
    ruta: {
      clave: 'terminos' | 'terminos-rifadores' | 'politica-datos';
    };
    consulta: {
      pais?: string;
      /** Sin él, el de la petición. */
      idioma?: ('es' | 'en' | 'pt') | null;
      /** Una versión anterior. Sin ella, la vigente. */
      version?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: TextoLegalSalida;
  };
  /** Qué versión de cada texto legal acepté, cuándo y cuál me falta (C16) · C16 · listo */
  'GET /usuarios/yo/textos-legales': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: MisTextosLegales;
  };
  /** Aceptar la versión vigente de un texto legal · C16 · listo */
  'POST /usuarios/yo/textos-legales': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AceptarTexto;
    salida: AceptacionSalida;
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
  /** A quién se le puede pasar un perfil, una rifa o una autorización (A3, A4, A5) · fuera_del_plan */
  'GET /admin/asignaciones/personas': {
    ruta: never;
    consulta: {
      tipo: TipoAsignacion;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: PersonasAsignables;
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
  /** Cambiar datos sueltos: alias, nombres, apellidos, ciudad, intereses, idioma y país (C16, C18) · C16 · C18 · listo */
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
  /** Revisar NIT, cédula, correo y celular antes de pedir el código de registro (R2, sin sesión) · R2 · listo */
  'POST /rifador/registro/validacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudValidacion;
    salida: ValidacionRegistro;
  };
  /** Pedir la verificación por videollamada, sin fotos ni selfie (R3 → R4) · R3 · R4 · listo */
  'POST /rifador/verificacion/videollamada': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: EstadoVerificacionRespuesta;
  };
  /** Revisar la cuenta bancaria y enviar el código que la autoriza (R5) · R5 · listo */
  'POST /rifador/cuenta-bancaria/codigo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCodigoCuenta;
    salida: CodigoCuentaEnviado;
  };
  /** Leer la certificación recién subida: si no sirve, dice por qué; si sirve, qué cuenta es (R5) · fuera_del_plan */
  'POST /rifador/cuenta-bancaria/certificacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudLectura;
    salida: LecturaCertificacion;
  };
  /** «Lo hago después»: enviar el enlace para registrar la cuenta y recordarlo (R5) · R5 · listo */
  'POST /rifador/cuenta-bancaria/recordatorio': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RecordatorioBanco;
  };
  /** Los bancos que se pueden elegir para recibir los pagos (R5) · fuera_del_plan */
  'GET /rifador/cuenta-bancaria/bancos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: string[];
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
  /** Registrar o cambiar la cuenta bancaria donde se desembolsa, con el código que la autoriza (R5) · R5 · listo */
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
  /** Las ventas de todas mis rifas en venta, con sus tres últimas compras (R6) · fuera_del_plan */
  'GET /rifador/ventas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: VentasDeUnaRifa[];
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
  /** Un número de mi rifa: su estado y, si se vendió, el alias de quien lo compró (R14) · R14 · listo */
  'GET /rifador/rifas/{codigo}/numeros/{numero}': {
    ruta: {
      codigo: string;
      numero: number;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: NumeroVendido;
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
  /** Mandar un certificado de Cámara de Comercio nuevo. El vigente sigue sirviendo mientras se revisa (R18) · R18 · listo */
  'POST /rifador/documentos/certificado': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCertificado;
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
  /** La ciudad que dice mi cédula, para proponerla en el perfil público. No se guarda sola · fuera_del_plan */
  'GET /rifador/perfil-publico/ciudad-sugerida': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CiudadSugerida;
  };
  /** Todas las cuentas registradas, la más nueva primero, también sin terminar (A3) · fuera_del_plan */
  'GET /admin/cuentas': {
    ruta: never;
    consulta: {
      tipo?: 'todos' | 'rifadores' | 'compradores' | 'sin_terminar';
      /** Nombre, alias, código o correo. */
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
    salida: Pagina_CuentaRegistrada_;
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
  /** Una verificación con lo que ayuda a decidir: nacimiento, intentos, compras y reportes (A3) · fuera_del_plan */
  'GET /admin/verificaciones/{verificacion_id}': {
    ruta: {
      /** UUID. */
      verificacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: VerificacionDetalle;
  };
  /** Ver el documento completo, con motivo; cada consulta queda en la bitácora (A3) · fuera_del_plan */
  'POST /admin/verificaciones/{verificacion_id}/documento': {
    ruta: {
      /** UUID. */
      verificacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: VerDocumento;
    salida: DocumentoCompleto;
  };
  /** Pasarle la verificación a otra persona del equipo, con motivo (A3) · fuera_del_plan */
  'POST /admin/verificaciones/{verificacion_id}/asignacion': {
    ruta: {
      /** UUID. */
      verificacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PasarCaso;
    salida: CasoAsignado;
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
  /** Certificados de Cámara de Comercio nuevos por revisar, el más antiguo primero (A3) · A3 · listo */
  'GET /admin/certificados': {
    ruta: never;
    consulta: {
      estado?: 'en_revision' | 'aprobada' | 'devuelta' | 'todas';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_CertificadoPanel_;
  };
  /** Aprobar el certificado nuevo de una empresa o devolverlo con motivo (A3) · A3 · listo */
  'POST /admin/certificados/{renovacion_id}/decision': {
    ruta: {
      /** UUID. */
      renovacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DecisionCertificado;
    salida: DecisionCertificadoRespuesta;
  };
  /** Cuentas bancarias de rifadores por confirmar, la más antigua primero · fuera_del_plan */
  'GET /admin/cuentas-bancarias': {
    ruta: never;
    consulta: {
      estado?: 'por_confirmar' | 'devuelta' | 'confirmada' | 'todas';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_CuentaBancariaPanel_;
  };
  /** Una cuenta bancaria con su certificación · fuera_del_plan */
  'GET /admin/cuentas-bancarias/{cuenta_id}': {
    ruta: {
      /** UUID. */
      cuenta_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CuentaBancariaPanel;
  };
  /** Confirmar la cuenta bancaria de un rifador o devolverla con motivo · fuera_del_plan */
  'POST /admin/cuentas-bancarias/{cuenta_id}/decision': {
    ruta: {
      /** UUID. */
      cuenta_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DecisionCuenta;
    salida: DecisionCuentaRespuesta;
  };
  /** Videollamadas de verificación por agendar y agendadas, la más urgente primero (A3) · A3 · listo */
  'GET /admin/videollamadas': {
    ruta: never;
    consulta: {
      estado?: 'pedida' | 'agendada' | 'resuelta' | 'abiertas' | 'todas';
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_VideollamadaPanel_;
  };
  /** Agendar la videollamada o cambiarle la hora; se le avisa al rifador (A3) · A3 · listo */
  'PUT /admin/videollamadas/{videollamada_id}/agenda': {
    ruta: {
      /** UUID. */
      videollamada_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AgendaVideollamada;
    salida: VideollamadaPanel;
  };
  /** Registrar cómo terminó: aprobada, rechazada o no asistió (A3) · A3 · listo */
  'POST /admin/videollamadas/{videollamada_id}/resultado': {
    ruta: {
      /** UUID. */
      videollamada_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ResultadoVideollamada;
    salida: VideollamadaPanel;
  };
  /** Mis rifas (paginado) · Mis rifas · listo */
  'GET /rifador/rifas': {
    ruta: never;
    consulta: {
      /** true: incluye los borradores descartados. */
      incluir_canceladas?: boolean;
      /** true: cada fila trae su detalle y no hay que pedirlas una por una. */
      con_detalle?: boolean;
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
  /** Leer la factura recién subida (R10): si no sirve o es de otra persona, dice por qué; si no, qué dice · fuera_del_plan */
  'POST /rifador/rifas/{codigo}/factura/lectura': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LeerFacturaEntrada;
    salida: LeerFacturaSalida;
  };
  /** Leer la foto del serial recién subida (R10): el número que sale y si es el de la factura. No guarda nada · fuera_del_plan */
  'POST /rifador/rifas/{codigo}/serial/lectura': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LeerSerialEntrada;
    salida: LeerSerialSalida;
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
  /** Quiénes compraron: una fila por persona con el total de sus boletos vigentes (R14) · fuera_del_plan */
  'GET /rifador/rifas/{codigo}/compradores': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** recientes: última compra; boletos: quien más lleva. */
      orden?: 'recientes' | 'boletos';
      /** Parte del alias. */
      alias?: string;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_CompradorDeRifa_;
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
  /** Enviar a revisión sin pago: rifa «Verificada por Clover» (R12) · fuera_del_plan */
  'POST /rifador/rifas/{codigo}/envio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: EnvioEntrada;
    salida: RifaDetalle;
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
  /** Publicar la rifa autorizada, o aprobada si es «verificada»: se abren las ventas (R13) · R13 · listo */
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
  /** Bajar o quitar la compra mínima con la rifa en venta: nunca sube · fuera_del_plan */
  'PUT /rifador/rifas/{codigo}/compra-minima': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CompraMinimaEntrada;
    salida: RifaDetalle;
  };
  /** Simulador de números y precio: regla del premio mínimo, pago previo y lo que te queda (R8) · R8 · listo */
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
      /** Nivel de garantías. */
      nivel?: ('verificada' | 'cinco_garantias') | null;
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
  /** Pasarle la revisión de la rifa a otra persona del equipo, con motivo (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/asignacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PasarCaso;
    salida: CasoAsignado;
  };
  /** Pasarle la autorización de la rifa a otra persona del equipo, con motivo (A5) · fuera_del_plan */
  'POST /admin/tramites/{codigo}/asignacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PasarCaso;
    salida: CasoAsignado;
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
    cuerpo: SegundaAprobacion_Input | null;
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
  /** Un solo premio o un combo de varios para una sola persona (R7) · fuera_del_plan */
  'PUT /rifador/rifas/{codigo}/modo-premio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ModoPremioEntrada;
    salida: RifaDetalle;
  };
  /** Quién paga el impuesto, la escritura y los traspasos (R7) · fuera_del_plan */
  'PUT /rifador/rifas/{codigo}/gastos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: GastosEntrada;
    salida: RifaDetalle;
  };
  /** Agregar un premio al combo (R7) · fuera_del_plan */
  'POST /rifador/rifas/{codigo}/premios': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue. false: el premio debe quedar con nombre, categoría, valor y 3 fotos. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PremioPlanEntrada;
    salida: PremioPlan;
  };
  /** Ordenar los premios del combo; el primero es la portada (R7) · fuera_del_plan */
  'PUT /rifador/rifas/{codigo}/premios/orden': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: OrdenPremiosEntrada;
    salida: RifaDetalle;
  };
  /** Cambiar un premio: nombre, categoría, valor, datos y fotos (R7) · fuera_del_plan */
  'PUT /rifador/rifas/{codigo}/premios/{premio_id}': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: {
      /** true: autoguardado; guarda lo que llegue. false: el premio debe quedar con nombre, categoría, valor y 3 fotos. */
      parcial?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PremioPlanEntrada;
    salida: PremioPlan;
  };
  /** Quitar un premio del combo (R7) · fuera_del_plan */
  'DELETE /rifador/rifas/{codigo}/premios/{premio_id}': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: RifaDetalle;
  };
  /** Subir un papel de un premio (R10). Reemplaza el del mismo tipo · fuera_del_plan */
  'POST /rifador/rifas/{codigo}/premios/{premio_id}/evidencias': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: EvidenciaPremioEntrada;
    salida: EvidenciaSalida;
  };
  /** Devolver uno o varios premios del combo; los demás no se vuelven a revisar (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/premios/devolucion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DevolverPremiosEntrada;
    salida: RevisionPremioSalida;
  };
  /** Aprobar un premio del combo con sus papeles al día (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aprobacion': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AprobarPremioEntrada | null;
    salida: RevisionPremioSalida;
  };
  /** Pedir que se acepte un papel que no cumple su regla: primera aprobación (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AceptarPapelEntrada;
    salida: AprobacionSalida;
  };
  /** Segunda aprobación: el papel queda aceptado (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SegundaAprobacion_Input | null;
    salida: AprobacionSalida;
  };
  /** No aceptar el papel, con motivo de la lista «rechazo_papel_premio» (A4) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo': {
    ruta: {
      codigo: string;
      premio_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RechazoAprobacion;
    salida: AprobacionSalida;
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
      /** true: solo combos. false: solo rifas de un premio. */
      combos?: boolean | null;
      /** true: solo las que se compran desde 1 boleto. */
      sin_compra_minima?: boolean;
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
      /** Premio, rifador, ciudad, lotería, categoría o código. Sin tildes también. */
      q?: string | null;
      /** recomendadas: primero tus intereses (con sesión), luego el sorteo más cercano. cercania: primero las de tu municipio, luego las de tu departamento y luego las de todo el país. */
      orden?: 'sorteo_cercano' | 'precio' | 'recientes' | 'mas_vendidas' | 'recomendadas' | 'cercania';
      /** Dónde está quien mira: código DANE del municipio (por omisión, el de su registro) */
      municipio?: string | null;
      /** Si no se sabe el municipio: código DANE del departamento. */
      departamento?: string | null;
      /** Incluye también las que no se venden donde está la persona (puede_comprar_aqui=false) */
      todas?: boolean;
      /** Las rifas de otro país (ISO), cada una en su moneda. Se ven, pero no se compran desde aquí. */
      pais?: string | null;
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
  /** Buscar rifadores y rifas mientras se escribe (C1) · fuera_del_plan */
  'GET /buscar': {
    ruta: never;
    consulta: {
      /** Premio, rifador, alias, ciudad, lotería, categoría o código. */
      q: string;
      /** Para seguir bajando por una de las dos. */
      solo?: ('rifas' | 'rifadores') | null;
      /** true: tal como está escrito, sin arreglar una letra mal. */
      exacto?: boolean;
      /** Dónde está quien mira: código DANE del municipio (por omisión, el de su registro) */
      municipio?: string | null;
      /** Si no se sabe el municipio: código DANE del departamento. */
      departamento?: string | null;
      pais?: string | null;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: BusquedaSalida;
  };
  /** Ficha de la rifa (C2) · C2 · listo */
  'GET /rifas/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Dónde está quien mira: código DANE del municipio (por omisión, el de su registro) */
      municipio?: string | null;
      /** Si no se sabe el municipio: código DANE del departamento. */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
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
  /** Rifas con lotería que todavía no juegan, con las que caen en festivo (A6) · fuera_del_plan */
  'GET /admin/sorteos/proximos': {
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
    salida: Pagina_ProximoSorteo_;
  };
  /** La fecha del sorteo de una rifa: propuesta, cambios y avisos (A6) · fuera_del_plan */
  'GET /admin/sorteos/proximos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ProximoSorteoDetalle;
  };
  /** Pasar el sorteo a otro día y avisar a los compradores (A6, «Verificada por Clover») · fuera_del_plan */
  'POST /admin/rifas/{codigo}/fecha-sorteo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCambioFecha;
    salida: ProximoSorteoDetalle;
  };
  /** Con autorización: pedir el cambio de fecha con su acto; lo firma otra persona en aprobaciones (A6) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/fecha-sorteo/pedido': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudCambioFecha;
    salida: ProximoSorteoDetalle;
  };
  /** «La fecha está bien»: Clover no vuelve a proponer ese cambio (A6) · fuera_del_plan */
  'POST /admin/rifas/{codigo}/fecha-sorteo/sin-cambio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ProximoSorteoDetalle;
  };
  /** La copia de la página que leyó Clover (A6) · fuera_del_plan */
  'GET /admin/sorteos/lecturas/{lectura_id}': {
    ruta: {
      /** UUID. */
      lectura_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CopiaGuardada;
  };
  /** Volver a leer ahora las páginas de la lotería (A6) · fuera_del_plan */
  'POST /admin/sorteos/{sorteo_id}/lectura': {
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
  /** Resolver una duda del resultado: elegir el número o escribir el que se ve (A6) · fuera_del_plan */
  'POST /admin/sorteos/{sorteo_id}/decision': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: SolicitudDecision;
    salida: SorteoDetalle;
  };
  /** «No es este sorteo»: quitar la lectura de otro día (A6) · fuera_del_plan */
  'POST /admin/sorteos/{sorteo_id}/lectura/descarte': {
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
  /** Pedirle a una persona del equipo que confirme: le llega un correo y queda en la bitácora (A6) · fuera_del_plan */
  'POST /admin/sorteos/{sorteo_id}/pedidos-confirmacion': {
    ruta: {
      /** UUID. */
      sorteo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoConfirmacion;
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
      /** Se puede repetir. */
      tipo?: Tipo[];
      /** Se puede repetir. */
      evento?: Evento[];
      /** Se puede repetir. */
      origen?: Origen[];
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
  /** Exportar la bitácora en CSV, PDF o Excel; deja «bitacora.exportada» (A10, A12) · A10 · A12 · listo */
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
    salida: app__modulos__aprobaciones__esquemas__AccionSalida[];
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
    cuerpo: SegundaAprobacion_Input | null;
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
  /** Descargar el contenido de un archivo (dueño o panel; la autoridad, solo factura, póliza y resolución) · Todas · listo */
  'GET /archivos/{referencia}/contenido': {
    ruta: {
      referencia: string;
    };
    consulta: {
      /** Si el almacén da enlaces firmados, responde 307 al archivo (15 minutos) en vez de mandarlo. */
      enlace?: boolean;
      /** Una foto propia, más liviana y en WebP: 320, 800 o 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      Range?: string | null;
      'If-Range'?: string | null;
      'If-None-Match'?: string | null;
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
  /** Municipio aproximado de la conexión, para ordenar las rifas sin preguntar · fuera_del_plan */
  'GET /municipios/cercano': {
    ruta: never;
    consulta: never;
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Aceptacion;
    salida: Record<string, unknown>;
  };
  /** Proponer fecha y franja, primero o en respuesta al rifador (C14) · C14 · listo */
  'POST /premios/{boleto_id}/entrega/contrapropuesta': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AceptacionRifador | null;
    salida: Record<string, unknown>;
  };
  /** Registrar la entrega con el acta (R16) · R16 · listo */
  'POST /rifador/rifas/{codigo}/entrega/acta': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Declaracion;
    salida: Record<string, unknown>;
  };
  /** Papeles de una vivienda: tradición, cita, escritura, registro y certificado nuevo (R16) · R16 · listo */
  'PUT /rifador/rifas/{codigo}/entrega/vivienda/{paso}': {
    ruta: {
      codigo: string;
      paso: 'tradicion' | 'cita' | 'escritura' | 'registro' | 'certificado';
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PasoVivienda;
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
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
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__dinero_entrega__rutas__Cierre;
    salida: Record<string, unknown>;
  };
  /** Pedir corrección del acta (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/correccion': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
    salida: Record<string, unknown>;
  };
  /** Abrir caso de incumplimiento (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/incumplimiento': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
    salida: Record<string, unknown>;
  };
  /** Escribirle a quien rifa sobre esta entrega (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/mensajes': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MensajeAlRifador;
    salida: Record<string, unknown>;
  };
  /** Dar más plazo a una vivienda con la escritura radicada (A8) · A8 · listo */
  'POST /admin/entregas/{codigo}/prorroga': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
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
  /** Derechos de explotación, rifa por rifa: pagados, causados y por girar (A7) · A7 · listo */
  'GET /admin/finanzas/derechos': {
    ruta: never;
    consulta: {
      segmento?: 'todos' | 'por_liquidar' | 'por_girar' | 'girados' | 'devueltos';
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
      /** Fecha del sorteo. Fecha ISO (AAAA-MM-DD). */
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
  /** Registrar el giro de derechos al operador: lo aprueba otra persona (A7) · A7 · listo */
  'POST /admin/finanzas/derechos/{codigo}/giro': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RegistroGiro;
    salida: AprobacionSalida;
  };
  /** Comisión de Clover, rifa por rifa (A7) · A7 · listo */
  'GET /admin/finanzas/comisiones': {
    ruta: never;
    consulta: {
      segmento?: 'todas' | 'por_liquidar' | 'liquidadas';
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
      /** Fecha del sorteo. Fecha ISO (AAAA-MM-DD). */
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
  /** Desembolsos por segmento (A7) · A7 · listo */
  'GET /admin/finanzas/desembolsos': {
    ruta: never;
    consulta: {
      segmento?: 'abiertos' | 'por_aprobar' | 'solos' | 'retenidos' | 'pagados';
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
  /** Frenar un pago que sale solo: pasa a una persona (A7) · A7 · listo */
  'POST /admin/finanzas/desembolsos/{codigo}/freno': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoLibre;
    salida: Record<string, unknown>;
  };
  /** Interruptor de los pagos solos (A7) · A7 · listo */
  'GET /admin/finanzas/pagos-solos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Apagar los pagos solos: inmediato, una persona. Encender: dos, por parámetro (A7) · A7 · listo */
  'POST /admin/finanzas/pagos-solos/apagado': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoLibre;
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
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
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
  /** Cortes de la pasarela ya leídos (A7) · A7 · listo */
  'GET /admin/finanzas/cortes': {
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
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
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
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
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
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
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
  /** Pagos que la pasarela no confirmó y debe mirar una persona · A6 · listo */
  'GET /admin/finanzas/pagos-por-revisar': {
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
  /** Saldos a cargo de rifadores, que se descuentan de su próximo pago · A6 · listo */
  'GET /admin/finanzas/deudas-rifadores': {
    ruta: never;
    consulta: {
      /** Solo las que tienen saldo. */
      pendientes?: boolean;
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
  /** Contracargos (A7) · A7 · listo */
  'GET /admin/finanzas/contracargos': {
    ruta: never;
    consulta: {
      /** abiertos | por_revisar | todos | por_responder | respondido | aceptado | ganado | perdido. */
      estado?: string | null;
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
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
    cuerpo: app__modulos__dinero_entrega__rutas__Motivo;
    salida: Record<string, unknown>;
  };
  /** Dejar constancia de que una persona revisó lo marcado · A6 · listo */
  'POST /admin/finanzas/contracargos/{codigo}/revision': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NotaRevision;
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
  /** Invitar un correo o un celular al piloto (queda en la bitácora) · A11 · listo */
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
    cuerpo: ContactoPedido;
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
    cuerpo: app__modulos__soporte_control__esquemas__Escalamiento;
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
    cuerpo: app__modulos__soporte_control__esquemas__Resolucion;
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
  /** Si las ventas están suspendidas: desde cuándo, quién y por qué (A11) · A11 · listo */
  'GET /admin/ventas/suspension': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Suspender todas las ventas, ya mismo y con motivo (A11) · A11 · listo */
  'POST /admin/ventas/suspension': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoVentas;
    salida: Record<string, unknown>;
  };
  /** Pedir que se reanuden las ventas: siguen suspendidas hasta que apruebe otra persona (A11) · A11 · listo */
  'DELETE /admin/ventas/suspension': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoVentas;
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
  /** Exportar un reporte (rifas, ventas, resultados, derechos, bitácora, ficha) en PDF, Excel o CSV (A12, A10) · A12 · listo */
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
      /** Incluye los videos de rifas que no se venden donde está la persona (puede_comprar_aqui=false) */
      todas?: boolean;
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
      /** Sin cuenta: las categorías que eligió. No se guardan; con cuenta no cuentan. */
      intereses?: string[] | null;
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
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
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
      /** Si el almacén da enlaces firmados, responde 307 al archivo (15 minutos) */
      enlace?: boolean;
    };
    encabezados: {
      Range?: string | null;
      'If-None-Match'?: string | null;
      'If-Range'?: string | null;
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
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Registrar varios videos vistos en una sola petición (idempotente) · C17 · listo */
  'POST /videos/vistas': {
    ruta: never;
    consulta: {
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoVistas;
    salida: Record<string, unknown>;
  };
  /** Registrar que vi el video (idempotente) · C17 · listo */
  'POST /videos/{codigo}/vistas': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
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
    consulta: never;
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
    consulta: never;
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
    consulta: {
      /** En un combo, el premio que no le interesa: solo baja ese. UUID. */
      premio?: string | null;
      /** Por qué: baja las rifas con boletos de ese precio o más, o las de varios premios. */
      motivo?: ('precio' | 'combo') | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Deshacer «No me interesa» (idempotente) · fuera_del_plan */
  'DELETE /videos/{codigo}/no-me-interesa': {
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
  /** «Por qué veo esto»: las razones y qué usamos (C17) · C17 · listo */
  'GET /videos/{codigo}/por-que': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
      /** Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia) */
      departamento?: string | null;
    };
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
      /** Incluye los videos de rifas que no se venden donde está la persona (puede_comprar_aqui=false) */
      todas?: boolean;
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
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
  /** Los códigos de las rifas que guardé · fuera_del_plan */
  'GET /cuenta/rifas-guardadas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Guardar la rifa, tenga video o no (idempotente) · fuera_del_plan */
  'PUT /rifas/{codigo}/guardada': {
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
  /** Quitar la rifa de guardadas (idempotente) · fuera_del_plan */
  'DELETE /rifas/{codigo}/guardada': {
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
      /** Incluye los videos de rifas que no se venden donde está la persona (puede_comprar_aqui=false) */
      todas?: boolean;
      /** Municipio de quien mira (código DANE de 5 cifras) */
      municipio?: string | null;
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
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Primera foto del premio de una rifa publicada (sin sesión) · C19 · listo */
  'GET /rifas/{codigo}/portada': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Una foto de una rifa publicada, desde 1 (sin sesión). La ficha trae la lista en `fotos_url` · C3 · listo */
  'GET /rifas/{codigo}/fotos/{n}': {
    ruta: {
      codigo: string;
      n: number;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** El video del premio de una rifa publicada (sin sesión, admite Range) · C2 · listo */
  'GET /rifas/{codigo}/video': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      Range?: string | null;
      'If-None-Match'?: string | null;
      'If-Range'?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** La portada del video del premio de una rifa publicada (sin sesión) · C2 · listo */
  'GET /rifas/{codigo}/video/portada': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Una foto de un premio del combo, desde 1 (sin sesión). Cada premio trae su lista en `fotos_url` · C3 · listo */
  'GET /rifas/{codigo}/premios/{orden}/fotos/{n}': {
    ruta: {
      codigo: string;
      orden: number;
      n: number;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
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
      /** Solo compradores o solo rifadores. */
      tipo?: ('comprador' | 'rifador') | null;
      /** Solo quienes me siguen y yo no sigo («Seguir también») */
      sin_seguir?: boolean;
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
      /** Solo compradores o solo rifadores. */
      tipo?: ('comprador' | 'rifador') | null;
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
  /** Mis amigos: compradores que sigo y me siguen, por cursor · C21 · listo */
  'GET /cuenta/amigos': {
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
  /** «Tu gente en Clover»: personas y grupos por rifas, seguidos e intereses en común · C22 · listo */
  'GET /comunidad': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Buscar un alias o un grupo público · C22 · listo */
  'GET /comunidad/busqueda': {
    ruta: never;
    consulta: {
      /** Desde el principio del alias o parte del nombre del grupo. */
      q: string;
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
  /** «Lo que te gusta»: qué sabe Descubrir de mí y por qué (C18) · C18 · listo */
  'GET /cuenta/gustos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aprender de lo que hago y qué más me muestran (C18) · C18 · listo */
  'PATCH /cuenta/gustos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPreferencias;
    salida: Record<string, unknown>;
  };
  /** Borrar lo aprendido (C18). No se puede deshacer; lo elegido se queda · C18 · listo */
  'DELETE /cuenta/gustos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mostrarme más, menos o nunca una categoría (C18) · C18 · listo */
  'PUT /cuenta/gustos/categorias/{categoria}': {
    ruta: {
      categoria: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoAjuste;
    salida: Record<string, unknown>;
  };
  /** Quitar un producto, una marca o un tipo de video de lo aprendido (C18) · C18 · listo */
  'DELETE /cuenta/gustos/detalles/{tipo}/{codigo}': {
    ruta: {
      tipo: 'producto' | 'marca' | 'formato';
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Contestar «Has visto varias motos, ¿quieres ver más?» (C17). Repetible · C17 · listo */
  'POST /cuenta/gustos/propuestas/{categoria}': {
    ruta: {
      categoria: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPropuesta;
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
  /** Preguntas de mis rifas: pendientes, respondidas u ocultas (R26), por cursor · R26 · listo */
  'GET /rifador/preguntas': {
    ruta: never;
    consulta: {
      estado?: 'pendientes' | 'respondidas' | 'ocultas';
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
  /** Deshacer: volver a mostrar una pregunta que oculté (R26) · R26 · listo */
  'DELETE /rifador/preguntas/{codigo}/ocultamiento': {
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
  /** Foto de perfil de una persona, para el equipo (aunque no la muestre a otros) · A13 · listo */
  'GET /admin/personas/{codigo}/foto': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** La primera foto del premio de una rifa, para el equipo (aunque todavía no esté publicada) · A4 · listo */
  'GET /admin/rifas/{codigo}/portada': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Cola de moderación de videos (A13): riesgo alto primero, por cursor · A13 · listo */
  'GET /admin/videos': {
    ruta: never;
    consulta: {
      pestana?: 'por_revisar' | 'aprobados' | 'rechazados' | 'todos';
      riesgo?: ('alto' | 'medio' | 'bajo') | null;
      /** autorizacion (número o sello) | sello | rifa_en_venta | sin_promesas | sin_escasez_falsa | fecha_y_precio. */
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
  /** Cómo ordena Descubrir: pesos y cifras de los últimos 7 días (A13) · A13 · listo */
  'GET /admin/descubrir': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir el cambio de los pesos: suman 100 (A13) · A13 · listo */
  'POST /admin/descubrir/pesos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPesos;
    salida: Record<string, unknown>;
  };
  /** Pedir que se prueben otros pesos con una parte (A13) · A13 · listo */
  'POST /admin/descubrir/prueba': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPesos;
    salida: Record<string, unknown>;
  };
  /** Terminar la prueba en curso: vuelven los pesos de todos (A13) · A13 · listo */
  'POST /admin/descubrir/prueba/fin': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Lo que vería una persona de ejemplo (A13). No guarda nada · A13 · listo */
  'POST /admin/descubrir/ejemplo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoEjemplo;
    salida: Record<string, unknown>;
  };
  /** Qué premios salen en el video y en qué segundos (A13) · A13 · listo */
  'GET /admin/videos/{codigo}/premios': {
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
  /** Confirmar o corregir los premios del video (A13) · A13 · listo */
  'PUT /admin/videos/{codigo}/premios': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPremios;
    salida: Record<string, unknown>;
  };
  /** Bandeja de conversaciones (C24, R22) · C24 · listo */
  'GET /mensajes/bandeja': {
    ruta: never;
    consulta: {
      /** todos · rifadores · compradores · grupos · canales. */
      filtro?: string;
      /** Busca por nombre o mensaje. */
      q?: string | null;
      archivadas?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** No leídos para la barra de pestañas (C24, R22, R6) · C24 · listo */
  'GET /mensajes/contador': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Qué ocultaría el filtro antes de enviar (C25, R23) · C25 · listo */
  'POST /mensajes/revision': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Revision;
    salida: Record<string, unknown>;
  };
  /** Respaldo por consulta del tiempo real · C25 · listo */
  'GET /mensajes/novedades': {
    ruta: never;
    consulta: {
      /** Última secuencia recibida. */
      despues?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Tiempo real por SSE (mensajes nuevos de mis conversaciones) · C25 · listo */
  'GET /mensajes/eventos': {
    ruta: never;
    consulta: {
      despues?: number | null;
    };
    encabezados: {
      'Last-Event-ID'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Foto de un mensaje (solo para quien está en la conversación) · C25 · listo */
  'GET /mensajes/adjuntos/{referencia}': {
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
  /** Abrir un chat uno a uno (C25, R23; desde C19, C22, C28) · C25 · listo */
  'POST /conversaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AbrirConversacion;
    salida: Record<string, unknown>;
  };
  /** Encabezado, tarjeta de la rifa y si puedes escribir · C25 · listo */
  'GET /conversaciones/{ident}': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Quien me escribe, visto por el rifador: alias y lo que compró en mis rifas (R23) · R23 · listo */
  'GET /conversaciones/{ident}/comprador': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CompradorDelChat;
  };
  /** Mensajes con cursor (antes / despues) · C25 · listo */
  'GET /conversaciones/{ident}/mensajes': {
    ruta: {
      ident: string;
    };
    consulta: {
      antes?: number | null;
      despues?: number | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Enviar un mensaje (filtro de contacto y pago en el servidor) · C25 · listo */
  'POST /conversaciones/{ident}/mensajes': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__NuevoMensaje;
    salida: Record<string, unknown>;
  };
  /** Marcar como leído hasta una secuencia · C25 · listo */
  'POST /conversaciones/{ident}/lectura': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Lectura;
    salida: Record<string, unknown>;
  };
  /** Silenciar, archivar o marcar como no leída · C24 · listo */
  'PATCH /conversaciones/{ident}/ajustes': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Ajustes;
    salida: Record<string, unknown>;
  };
  /** Solicitudes de mensaje que me llegaron · C24 · listo */
  'GET /mensajes/solicitudes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aceptar: queda como un chat normal · C24 · listo */
  'POST /mensajes/solicitudes/{ident}/aceptacion': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** «No, gracias»: no se le avisa a nadie · C24 · listo */
  'POST /mensajes/solicitudes/{ident}/rechazo': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Rechazar y bloquear a quien la mandó · C24 · listo */
  'POST /mensajes/solicitudes/{ident}/bloqueo': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mis grupos (R25) con su rol y el límite de grupos creados · R25 · listo */
  'GET /grupos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Crear un grupo (C27, R25) · C27 · listo */
  'POST /grupos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevoGrupo;
    salida: Record<string, unknown>;
  };
  /** Mis invitaciones pendientes · C26 · listo */
  'GET /grupos/invitaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Vista previa de un enlace de invitación. Sin sesión: nombre, tema, descripción y cuántas personas · C26 · listo */
  'GET /grupos/enlace/{codigo}': {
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
  /** Buscar grupos públicos por nombre o categoría · C26 · listo */
  'GET /grupos/publicos': {
    ruta: never;
    consulta: {
      /** Parte del nombre (3 letras o más) */
      q?: string | null;
      /** Grupo de interés del catálogo. */
      categoria?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Mis grupos para invitar a una persona, y en cuáles ya está · C22 · listo */
  'GET /grupos/para-invitar': {
    ruta: never;
    consulta: {
      /** uuid o código «US-100214» */
      usuario: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle del grupo (C26) · C26 · listo */
  'GET /grupos/{ident}': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Editar el grupo (administradores) · C26 · listo */
  'PATCH /grupos/{ident}': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CambiosGrupo;
    salida: Record<string, unknown>;
  };
  /** Pestaña «Miembros» (C26) · C26 · listo */
  'GET /grupos/{ident}/miembros': {
    ruta: {
      ident: string;
    };
    consulta: {
      q?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pestaña «Rifas compartidas» (C26) · C26 · listo */
  'GET /grupos/{ident}/rifas': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Compartir una rifa en el grupo · C26 · listo */
  'POST /grupos/{ident}/rifas': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CompartirRifa;
    salida: Record<string, unknown>;
  };
  /** Invitar desde a quién sigues · C26 · listo */
  'POST /grupos/{ident}/invitaciones': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Invitar;
    salida: Record<string, unknown>;
  };
  /** Aceptar la invitación, o pedir entrar por enlace, a un grupo público o como seguidor · C26 · listo */
  'POST /grupos/{ident}/union': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Unirse;
    salida: Record<string, unknown>;
  };
  /** Retirar mi solicitud para entrar · C26 · listo */
  'DELETE /grupos/{ident}/solicitud': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Quién pide entrar (administradores) · C26 · listo */
  'GET /grupos/{ident}/solicitudes': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Aceptar a quien pide entrar · C26 · listo */
  'POST /grupos/{ident}/solicitudes/{persona}/aceptacion': {
    ruta: {
      ident: string;
      persona: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** No aceptar a quien pide entrar · C26 · listo */
  'POST /grupos/{ident}/solicitudes/{persona}/rechazo': {
    ruta: {
      ident: string;
      persona: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** A quién puedo invitar: a quienes sigo, o mis seguidores · C26 · listo */
  'GET /grupos/{ident}/invitables': {
    ruta: {
      ident: string;
    };
    consulta: {
      q?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Foto del grupo (miembros, invitados y quien tenga el enlace; todos si es público) · C26 · listo */
  'GET /grupos/{ident}/foto': {
    ruta: {
      ident: string;
    };
    consulta: {
      enlace?: string | null;
      /** 320, 800 o 1600 (WebP). Sin él, 1600. */
      ancho?: Ancho | null;
    };
    encabezados: {
      'If-None-Match'?: string | null;
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Cerrar el grupo para siempre (creador) · R25 · listo */
  'POST /grupos/{ident}/cierre': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Rechazar una invitación · C26 · listo */
  'POST /grupos/{ident}/invitacion/rechazo': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Generar otro enlace de invitación, con vencimiento; el anterior deja de servir · C27 · listo */
  'POST /grupos/{ident}/enlace': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevoEnlace | null;
    salida: Record<string, unknown>;
  };
  /** Revocar el enlace (administradores) · R25 · listo */
  'DELETE /grupos/{ident}/enlace': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Nombrar o quitar administrador (creador) · C26 · listo */
  'PATCH /grupos/{ident}/miembros/{miembro}': {
    ruta: {
      ident: string;
      miembro: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CambioRol;
    salida: Record<string, unknown>;
  };
  /** Quitar del grupo (administradores) · C26 · listo */
  'DELETE /grupos/{ident}/miembros/{miembro}': {
    ruta: {
      ident: string;
      miembro: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Salir del grupo · C26 · listo */
  'POST /grupos/{ident}/salida': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Canal de la rifa: compradores con boleto y su rifador (C28, R24) · C28 · listo */
  'GET /rifas/{codigo}/canal': {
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
  /** Publicar una novedad (R24) · R24 · listo */
  'POST /rifador/rifas/{codigo}/canal/novedades': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevaNovedad;
    salida: Record<string, unknown>;
  };
  /** Borrar una novedad (R24) · R24 · listo */
  'DELETE /rifador/rifas/{codigo}/canal/novedades/{mensaje_id}': {
    ruta: {
      codigo: string;
      mensaje_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Motivos de C29 para un tipo · C29 · listo */
  'GET /reportes/motivos': {
    ruta: never;
    consulta: {
      tipo?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** ¿Ya reportaste esto? (C29 «Ya reportado») · C29 · listo */
  'GET /reportes/estado': {
    ruta: never;
    consulta: {
      objeto_tipo: string;
      objeto_id: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Reportar un mensaje, conversación, grupo, canal, perfil o video (C29) · C29 · listo */
  'POST /reportes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevoReporte;
    salida: Record<string, unknown>;
  };
  /** Mis sanciones, su efecto y si puedo apelar · C16 · listo */
  'GET /cuenta/sanciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Apelar una sanción (una vez, dentro del plazo) · C16 · listo */
  'POST /cuenta/sanciones/{codigo}/apelacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Apelar;
    salida: Record<string, unknown>;
  };
  /** A14 · Cola de reportes agrupados por objetivo · A14 · listo */
  'GET /admin/reportes': {
    ruta: never;
    consulta: {
      /** por_revisar · sancionado · descartado · todos. */
      estado?: string;
      /** mensaje · conversacion · grupo · canal · perfil · video…. */
      tipo?: string | null;
      /** alto · medio · bajo. */
      riesgo?: string | null;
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
  /** A14 · Detalle con su contexto (queda en la bitácora) · A14 · listo */
  'GET /admin/reportes/{codigo}': {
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
  /** A14 · La conversación completa del objetivo (enmascarada, con bitácora) · A14 · listo */
  'GET /admin/reportes/{codigo}/conversacion': {
    ruta: {
      codigo: string;
    };
    consulta: {
      antes?: number | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** A14 · Tomar el caso · A14 · listo */
  'POST /admin/reportes/{codigo}/toma': {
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
  /** A14 · Soltar el caso · A14 · listo */
  'DELETE /admin/reportes/{codigo}/toma': {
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
  /** A14 · Sancionar (la expulsión pide doble aprobación) · A14 · listo */
  'POST /admin/reportes/{codigo}/sancion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Sancionar;
    salida: Record<string, unknown>;
  };
  /** A14 · Descartar con motivo · A14 · listo */
  'POST /admin/reportes/{codigo}/descarte': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__Motivo;
    salida: Record<string, unknown>;
  };
  /** A14 · Pasar a Reclamos y fraude · A14 · listo */
  'POST /admin/reportes/{codigo}/reclamo': {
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
  /** A15 · Cola por pestaña · A15 · listo */
  'GET /admin/sanciones': {
    ruta: never;
    consulta: {
      /** pendientes · advertidos · suspendidos · expulsados · levantadas. */
      pestana?: string;
      tipo?: string | null;
      motivo?: string | null;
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
  /** A15 · Detalle de una sanción (SN-…) o apelación (AP-…) (queda en la bitácora) · A15 · listo */
  'GET /admin/sanciones/{codigo}': {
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
  /** A15 · Levantar (la expulsión pide doble aprobación) · A15 · listo */
  'POST /admin/sanciones/{codigo}/levantamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__Respuesta;
    salida: Record<string, unknown>;
  };
  /** A15 · Confirmar la expulsión o su levantamiento · A15 · listo */
  'POST /admin/sanciones/{codigo}/segunda-aprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Nota;
    salida: Record<string, unknown>;
  };
  /** A15 · Rechazar la expulsión pedida (o su levantamiento) · A15 · listo */
  'POST /admin/sanciones/{codigo}/rechazo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__Motivo;
    salida: Record<string, unknown>;
  };
  /** A15 · Confirmar la sanción apelada · A15 · listo */
  'POST /admin/apelaciones/{codigo}/confirmacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__Respuesta;
    salida: Record<string, unknown>;
  };
  /** A15 · Levantar la sanción apelada · A15 · listo */
  'POST /admin/apelaciones/{codigo}/levantamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__social_mensajes__esquemas__Respuesta;
    salida: Record<string, unknown>;
  };
  /** A15 · Cambiar la sanción apelada por una menor · A15 · listo */
  'POST /admin/apelaciones/{codigo}/cambio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Cambio;
    salida: Record<string, unknown>;
  };
  /** Fotos de grupos, novedades y grupos públicos por revisar, la más antigua primero · A14 · listo */
  'GET /admin/fotos': {
    ruta: never;
    consulta: {
      estado?: 'en_revision' | 'publicada' | 'rechazada' | 'retirada' | 'todas';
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
  /** Publicar una foto o rechazarla con motivo · A14 · listo */
  'POST /admin/fotos/{codigo}/decision': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DecisionFoto;
    salida: Record<string, unknown>;
  };
  /** Presentación fija, chips de inicio y línea «es una inteligencia artificial» (C30, R27) · C30 · listo */
  'GET /asistente/presentacion': {
    ruta: never;
    consulta: {
      app: 'compradores' | 'rifadores';
      /** R27 variante B (videos) */
      video?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Presentacion;
  };
  /** Tus conversaciones con el asistente (paginado) · C30 · listo */
  'GET /asistente/conversaciones': {
    ruta: never;
    consulta: {
      app: 'compradores' | 'rifadores';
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
  /** Conversación nueva con su presentación (C30 «Conversación nueva», R27 con contexto de la rifa) · C30 · listo */
  'POST /asistente/conversaciones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NuevaConversacion;
    salida: ConversacionSalida;
  };
  /** Hilo de una conversación (más nuevos al final; `antes` para cargar los anteriores) · C30 · listo */
  'GET /asistente/conversaciones/{conversacion_id}': {
    ruta: {
      conversacion_id: string;
    };
    consulta: {
      antes?: number | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ConversacionSalida;
  };
  /** Borrar la conversación (R27). Lo ya aplicado a la rifa no cambia · R27 · listo */
  'DELETE /asistente/conversaciones/{conversacion_id}': {
    ruta: {
      conversacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Preguntar al asistente. JSON o, con `Accept: text/event-stream`, eventos inicio/texto/bloque/fin · C30 · listo */
  'POST /asistente/conversaciones/{conversacion_id}/mensajes': {
    ruta: {
      conversacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__asistente__esquemas__NuevoMensaje;
    salida: MensajeSalida;
  };
  /** Reportar una respuesta del asistente (C30). Llega a A16 · C30 · listo */
  'POST /asistente/mensajes/{mensaje_id}/reporte': {
    ruta: {
      mensaje_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Reporte;
    salida: Record<string, unknown>;
  };
  /** «Me sirvió» / «No me sirvió». «No me sirvió» llega a A16 como duda · C30 · listo */
  'POST /asistente/mensajes/{mensaje_id}/valoracion': {
    ruta: {
      mensaje_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Valoracion;
    salida: Record<string, unknown>;
  };
  /** «Sí, por hoy no»: el asistente no muestra rifas hasta mañana · C30 · listo */
  'POST /asistente/pausa': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Estado de una propuesta (pendiente, confirmada, vencida…) · C31 · listo */
  'GET /asistente/acciones/{accion_id}': {
    ruta: {
      accion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: app__modulos__asistente__esquemas__AccionSalida;
  };
  /** La persona confirma («Sí, reservar», «Sí, cambiar», «Sí, llenar»). Única forma de que algo cambie · C31 · listo */
  'POST /asistente/acciones/{accion_id}/confirmacion': {
    ruta: {
      accion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__asistente__esquemas__Confirmacion;
    salida: ConfirmacionSalida;
  };
  /** «Cambiar número» / «Cancelar»: descarta la propuesta · C31 · listo */
  'POST /asistente/acciones/{accion_id}/cancelacion': {
    ruta: {
      accion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: app__modulos__asistente__esquemas__AccionSalida;
  };
  /** R27 «Deshacer»: vuelve a la descripción anterior · R27 · listo */
  'POST /asistente/acciones/{accion_id}/deshacer': {
    ruta: {
      accion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** R23 · Tres respuestas sugeridas para el rifador. Nunca se envían solas · R23 · listo */
  'POST /asistente/sugerencias-respuesta': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoSugerencias;
    salida: Record<string, unknown>;
  };
  /** R26 · Una respuesta sugerida para una pregunta pública de mi rifa, o null. Nunca se publica sola · R26 · listo */
  'POST /asistente/preguntas/{codigo}/sugerencia': {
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
  /** Reportar una respuesta automática (R28 desde el registro, o el comprador que la recibió) · R28 · listo */
  'POST /asistente/respuestas-automaticas/reporte': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ReporteAutomatica;
    salida: Record<string, unknown>;
  };
  /** R28 · Tus rifas en venta y si tienen respuestas automáticas · R28 · listo */
  'GET /rifador/respuestas-automaticas': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** R28 · Registro de todas mis rifas: lo que contestó y lo que me pasó (paginado) · R28 · listo */
  'GET /rifador/respuestas-automaticas/registro': {
    ruta: never;
    consulta: {
      /** Código de una de mis rifas. */
      rifa?: string | null;
      estado?: ('respondida' | 'pasada' | 'pendiente' | 'cancelada') | null;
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
  /** R28 · Configuración por rifa: temas con su ejemplo en vivo, lo que nunca contesta y resumen · R28 · listo */
  'GET /rifador/rifas/{codigo}/respuestas-automaticas': {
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
  /** R28 · Guardar: activar o apagar, cuándo contesta y temas · R28 · listo */
  'PUT /rifador/rifas/{codigo}/respuestas-automaticas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ConfigAutomaticas;
    salida: Record<string, unknown>;
  };
  /** R28 · Registro de lo respondido y lo pasado al rifador (paginado) · R28 · listo */
  'GET /rifador/rifas/{codigo}/respuestas-automaticas/registro': {
    ruta: {
      codigo: string;
    };
    consulta: {
      estado?: ('respondida' | 'pasada' | 'pendiente' | 'cancelada') | null;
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
  /** Ensayo: simula que un comprador escribe en el chat de una rifa (sustituto de la mensajería) · Ensayo · listo */
  'POST /ensayo/asistente/mensaje-comprador': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MensajeComprador;
    salida: Record<string, unknown>;
  };
  /** Cola de A16 por pestaña, con filtros y resumen · A16 · listo */
  'GET /admin/asistente/casos': {
    ruta: never;
    consulta: {
      estado?: 'por_revisar' | 'corregida' | 'escalada' | 'cerrada';
      origen?: ('queja' | 'duda' | 'deteccion' | 'automatica_reportada') | null;
      falla?: string | null;
      riesgo?: ('alto' | 'medio' | 'bajo') | null;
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
  /** Detalle: qué pasó, conversación, original y borrador, reglas, sugerencia, consumo, historial · A16 · listo */
  'GET /admin/asistente/casos/{codigo}': {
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
  /** Tomar el caso · A16 · listo */
  'POST /admin/asistente/casos/{codigo}/toma': {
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
  /** Guardar corrección (tipo de falla obligatorio; aviso opcional al usuario; pausar tema) · A16 · listo */
  'POST /admin/asistente/casos/{codigo}/correccion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Correccion;
    salida: Record<string, unknown>;
  };
  /** Escalar con destino, motivo y nota · A16 · listo */
  'POST /admin/asistente/casos/{codigo}/escalamiento': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__asistente__esquemas__Escalamiento;
    salida: Record<string, unknown>;
  };
  /** Cerrar sin cambios (con motivo) · A16 · listo */
  'POST /admin/asistente/casos/{codigo}/cierre': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__asistente__esquemas__Cierre;
    salida: Record<string, unknown>;
  };
  /** Consumo por usuario del periodo (mayor uso del límite primero) · A16 · listo */
  'GET /admin/asistente/consumo': {
    ruta: never;
    consulta: {
      periodo?: string | null;
      tipo?: ('comprador' | 'rifador') | null;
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
  /** Cambiar el límite de un usuario hasta fin de mes (motivo obligatorio) · A16 · listo */
  'PUT /admin/asistente/consumo/{usuario_id}/limite': {
    ruta: {
      usuario_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CambioLimite;
    salida: Record<string, unknown>;
  };
  /** A4 · Señal de riesgo de varias rifas (para ordenar la cola). Nunca decide · A4 · listo */
  'GET /admin/asistente/riesgo/rifas': {
    ruta: never;
    consulta: {
      /** Códigos separados por coma. */
      codigos: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** A4 · Señal de riesgo de una rifa, explicada · A4 · listo */
  'GET /admin/asistente/riesgo/rifas/{codigo}': {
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
  /** A13 · Revisión previa de un video (texto y subtítulos) contra las reglas de contenido · A13 · listo */
  'POST /admin/asistente/riesgo/contenido': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ContenidoEntrada;
    salida: Record<string, unknown>;
  };
  /** Qué se puede descargar de un pago (C6) · C6 · listo */
  'GET /pagos/{referencia}/documentos': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ListaDocumentos;
  };
  /** Comprobante de compra (C6) · C6 · listo */
  'GET /pagos/{referencia}/comprobante.pdf': {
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
  /** Todos los boletos de una compra (C6, C8) · C6 · listo */
  'GET /pagos/{referencia}/boletos.pdf': {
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
  /** Comprobante de devolución (C6) · C6 · listo */
  'GET /pagos/{referencia}/devolucion.pdf': {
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
  /** Qué se puede descargar del premio (C14) · C14 · listo */
  'GET /premios/{boleto_id}/documentos': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ListaDocumentos;
  };
  /** Acta de entrega del premio (C14) · C14 · listo */
  'GET /premios/{boleto_id}/acta.pdf': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** Id del premio, en un combo. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Declaración jurada, para imprimir y firmar (C14) · C14 · listo */
  'GET /premios/{boleto_id}/declaracion.pdf': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** Id del premio, en un combo. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Respuesta a un reclamo (C16) · C16 · listo */
  'GET /cuenta/reclamos/{numero}/respuesta.pdf': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Lo que la persona aceptó y cuándo (C16) · C16 · listo */
  'GET /cuenta/autorizaciones.pdf': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Documentos públicos de una rifa (C2, C11) · C2 · listo */
  'GET /rifas/{codigo}/documentos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: ListaDocumentos;
  };
  /** Reglamento de una rifa publicada (C2) · C2 · listo */
  'GET /rifas/{codigo}/reglamento.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Acta del resultado confirmado (C11) · C11 · listo */
  'GET /rifas/{codigo}/acta-resultado.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Qué sorteo; sin él, el último. */
      intento?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Términos, términos de rifadores y política de datos (C16) · C16 · listo */
  'GET /legales/{cual}.pdf': {
    ruta: {
      cual: 'terminos' | 'terminos-rifadores' | 'politica-datos';
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Qué se puede descargar de mi rifa (R14, R17) · R14 · listo */
  'GET /rifador/rifas/{codigo}/documentos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ListaDocumentos;
  };
  /** Reglamento de mi rifa (R11) · R11 · listo */
  'GET /rifador/rifas/{codigo}/reglamento.pdf': {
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
  /** Afiche con QR (R14) · R14 · listo */
  'GET /rifador/rifas/{codigo}/afiche.pdf': {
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
  /** Números por vender (R14) · R14 · listo */
  'GET /rifador/rifas/{codigo}/numeros-disponibles.pdf': {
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
  /** Comprobante del pago para publicar (R12) · R12 · listo */
  'GET /rifador/rifas/{codigo}/comprobante-publicacion.pdf': {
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
  /** Reporte de ventas, con alias (R14) · R14 · listo */
  'GET /rifador/rifas/{codigo}/reporte-ventas.{formato}': {
    ruta: {
      codigo: string;
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Reporte antes del sorteo, con alias (R15) · R15 · listo */
  'GET /rifador/rifas/{codigo}/reporte-previo.{formato}': {
    ruta: {
      codigo: string;
      formato: 'pdf' | 'xlsx';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Liquidación (R17) · R17 · listo */
  'GET /rifador/rifas/{codigo}/liquidacion.pdf': {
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
  /** Acta de entrega de un premio (R16) · R16 · listo */
  'GET /rifador/rifas/{codigo}/acta-entrega.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Comprobante de transferencia (R17) · R17 · listo */
  'GET /rifador/rifas/{codigo}/transferencia.pdf': {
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
  /** Extracto de pagos: las mismas cifras del PDF (R17) · R17 · listo */
  'GET /rifador/extracto': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Extracto de pagos (R17) · R17 · listo */
  'GET /rifador/extracto.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx';
    };
    consulta: {
      /** Sin él, el primer día del mes de «hasta» Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Sin él, hoy. Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Respuesta a un caso de soporte (R18) · R18 · listo */
  'GET /rifador/soporte/{numero}/respuesta.pdf': {
    ruta: {
      numero: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Documentos para la autoridad (A3, A5) · A3 · listo */
  'GET /admin/rifas/{codigo}/documentos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ListaDocumentos;
  };
  /** Solicitud de autorización ante el operador (A5) · A5 · listo */
  'GET /admin/rifas/{codigo}/solicitud-autorizacion.pdf': {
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
  /** Comprobante de derechos de explotación (A7) · A7 · listo */
  'GET /admin/rifas/{codigo}/derechos.pdf': {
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
  /** Reporte antes del sorteo, con nombres y documento terminado en… (A6) · A6 · listo */
  'GET /admin/rifas/{codigo}/reporte-previo-autoridad.{formato}': {
    ruta: {
      codigo: string;
      formato: 'pdf' | 'xlsx';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Acta de entrega de un premio (A8, A12) · A8 · listo */
  'GET /admin/rifas/{codigo}/acta-entrega.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Declaración jurada de quien ganó: el texto para firmar, no la copia firmada (A8, A12) · A8 · listo */
  'GET /admin/rifas/{codigo}/declaracion.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** Id del premio, en un combo. UUID. */
      premio?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Último corte de la pasarela, rifa por rifa (A7) · A7 · listo */
  'GET /admin/finanzas/corte.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Reporte de derechos de explotación, con los filtros de la pantalla (A7) · A7 · listo */
  'GET /admin/finanzas/derechos.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: {
      segmento?: 'todos' | 'por_liquidar' | 'por_girar' | 'girados' | 'devueltos';
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
      /** Fecha del sorteo. Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Reporte de la comisión de Clover, con los filtros de la pantalla (A7) · A7 · listo */
  'GET /admin/finanzas/comisiones.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: {
      segmento?: 'todas' | 'por_liquidar' | 'liquidadas';
      /** Código o nombre de la rifa, o nombre de quien rifa. */
      q?: string | null;
      /** Código de la lotería. */
      loteria?: string | null;
      /** US-… o el identificador. */
      rifador?: string | null;
      /** Fecha del sorteo. Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Quién ha comprado, con código y alias (A7). La autoridad no lo baja · A7 · listo */
  'GET /admin/finanzas/compradores.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: {
      /** Fecha de la compra. Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Partidas de la conciliación de una rifa, con alias (A7) · A7 · listo */
  'GET /admin/finanzas/conciliacion/{codigo}/partidas.{formato}': {
    ruta: {
      codigo: string;
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Acta de una decisión de dos personas (A11) · A11 · listo */
  'GET /admin/aprobaciones/{ident}/acta.pdf': {
    ruta: {
      ident: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Prueba del sorteo con número al azar, sola o con la lista de boletos (C11) · C11 · listo */
  'GET /rifas/{codigo}/prueba-sorteo.{formato}': {
    ruta: {
      codigo: string;
      formato: 'pdf' | 'zip';
    };
    consulta: {
      /** Qué sorteo; sin él, el último. */
      intento?: number | null;
    };
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Prueba del sello (C8) · C8 · listo */
  'GET /boletos/{boleto_id}/prueba-sello.pdf': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Respaldo de entrega Clover, por su código (C2) · C2 · listo */
  'GET /respaldos/{codigo}/documento.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Todos los respaldos emitidos y lo que Clover ha pagado (A8) · A8 · listo */
  'GET /admin/respaldos/reporte.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Cómo se eligió un regalo (C2) · C2 · listo */
  'GET /regalos/{codigo}/documento.pdf': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Constancia de tu autoexclusión · C2 · listo */
  'GET /cuenta/control/constancia.pdf': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** La constancia, para mandársela a la persona que la pidió · C2 · listo */
  'GET /admin/juego/autoexclusiones/{codigo}/constancia.pdf': {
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
  /** Informe de juego responsable: totales por mes, sin datos de nadie · C2 · listo */
  'GET /admin/juego/informe.{formato}': {
    ruta: {
      formato: 'pdf' | 'xlsx' | 'csv';
    };
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde: string;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta: string;
      /** Uno por informe: cada país en su moneda. */
      pais?: string;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Verificar un boleto por código o QR, con su sello público (TC2a, TC2b) · TC2 · listo */
  'GET /verificador/{codigo}/sello': {
    ruta: {
      codigo: string;
    };
    consulta: {
      huella?: string | null;
    };
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Verificar un boleto subiendo su PDF (TC2c, TC2d) · TC2 · listo */
  'POST /verificador/pdf': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Reportar un archivo que no coincide (TC2c) · TC2 · listo */
  'POST /verificador/reportes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__transparencia__rutas__CuerpoReporte;
    salida: Record<string, unknown>;
  };
  /** Datos exactos con que se calculó la huella (TC2d) · TC2 · listo */
  'GET /verificador/{codigo}/datos.json': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: unknown;
  };
  /** Prueba OpenTimestamps del boleto (TC1c, TC2d) · TC2 · listo */
  'GET /verificador/{codigo}/prueba.ots': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: unknown;
  };
  /** Página pública del sorteo: antes, en vivo y resultado (TC3a, TC4a–f, TC5a) · TC4 · listo */
  'GET /rifas/{codigo}/sorteo-en-vivo': {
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
  /** El reproductor avisa que sigue abierto (cada 30 segundos mientras está en vivo) · TC4 · listo */
  'POST /rifas/{codigo}/sorteo-en-vivo/presencia': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: app__modulos__transparencia__rutas__CuerpoPresencia;
    salida: null;
  };
  /** Avisos de las señales de video (los manda Mux, con su firma) · TA2 · listo */
  'POST /transmisiones/avisos/mux': {
    ruta: never;
    consulta: never;
    encabezados: {
      'Mux-Signature'?: string;
    };
    cuerpo: Record<string, unknown>;
    salida: Record<string, string>;
  };
  /** La prueba del sorteo y sus detalles técnicos (TC3b, TC3c) · TC3 · listo */
  'GET /rifas/{codigo}/prueba-sorteo': {
    ruta: {
      codigo: string;
    };
    consulta: {
      intento?: number | null;
    };
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Lista de vendidos sellada al cierre, sin nombres (TC3c) · TC3 · listo */
  'GET /rifas/{codigo}/lista-vendidos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Datos exactos de la lista sellada, para su huella · TC3 · listo */
  'GET /rifas/{codigo}/lista-vendidos.json': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: unknown;
  };
  /** Sello público de mi boleto (TC1a–TC1d) · TC1 · listo */
  'GET /boletos/{boleto_id}/sello': {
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
  /** PDF de mi boleto con sus datos de verificación (TC1c) · TC1 · listo */
  'GET /boletos/{boleto_id}/comprobante.pdf': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: unknown;
  };
  /** Prueba .ots de mi boleto (TC1c) · TC1 · listo */
  'GET /boletos/{boleto_id}/sello/prueba.ots': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: unknown;
  };
  /** Cómo se elige al ganador: opciones (TR1a–TR1c) · TR1 · listo */
  'GET /rifador/rifas/{codigo}/tipo-sorteo': {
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
  /** Elegir lotería o número aleatorio (TR1a, TR1b) · TR1 · listo */
  'PUT /rifador/rifas/{codigo}/tipo-sorteo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoTipo;
    salida: Record<string, unknown>;
  };
  /** Día del sorteo, en vivo y resultado (TR2a, TR2c–TR2e) · TR2 · listo */
  'GET /rifador/rifas/{codigo}/dia-sorteo': {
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
  /** Pedir la reprogramación del sorteo (TR2e, §3.3.1.6) · TR2 · listo */
  'POST /rifador/rifas/{codigo}/reprogramaciones': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoSolicitudReprogramacion;
    salida: Record<string, unknown>;
  };
  /** Sello de los boletos de mi rifa (TR3a, TR3b) · TR3 · listo */
  'GET /rifador/rifas/{codigo}/sellos': {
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
  /** Reporte de sellos de mi rifa en CSV (TR3a) · TR3 · listo */
  'GET /rifador/rifas/{codigo}/sellos.csv': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: unknown;
  };
  /** Sorteos con número aleatorio (TA1, TA4a) · TA1 · listo */
  'GET /admin/transparencia/sorteos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** Avisos a la autoridad: enviados y pendientes (falta el correo o no han salido) · TA1 · listo */
  'GET /admin/transparencia/avisos-autoridad': {
    ruta: never;
    consulta: {
      solo_pendientes?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Conducir el sorteo: revisión, doble control, solicitud, resultado (TA1a–TA1e) · TA1 · listo */
  'GET /admin/transparencia/sorteos/{codigo}': {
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
  /** Persona 1: revisar y armar (TA1a). No pide ningún número · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/armado': {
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
  /** Persona 2, distinta: confirmar el armado (TA1b) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/confirmacion': {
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
  /** Proponer detener, seguir esperando, reenviar la misma solicitud o suspender (TA1b, TA1e) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/decisiones': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoDecision;
    salida: Record<string, unknown>;
  };
  /** Segunda firma de una decisión (TA1e) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion': {
    ruta: {
      codigo: string;
      /** UUID. */
      decision_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Rechazar una decisión propuesta (TA1e) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo': {
    ruta: {
      codigo: string;
      /** UUID. */
      decision_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Firmar el acta del sorteo (TA1d) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/acta/firmas': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoFirma;
    salida: Record<string, unknown>;
  };
  /** Registrar la nueva fecha: con acto y segunda persona si es autorizada; con motivo si es verificada · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/reprogramaciones': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoReprogramacion;
    salida: Record<string, unknown>;
  };
  /** Persona 2: confirmar la reprogramación (crea el intento siguiente) · TA1 · listo */
  'POST /admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion': {
    ruta: {
      codigo: string;
      /** UUID. */
      reprogramacion_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Transmisión: señales, destinos, audiencia (TA2a–TA2c) · TA2 · listo */
  'GET /admin/transparencia/transmisiones/{codigo}': {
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
  /** Guardar la prueba en el canal alterno (TA2c) · TA2 · listo */
  'PUT /admin/transparencia/transmisiones/{codigo}/prueba': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPrueba;
    salida: Record<string, unknown>;
  };
  /** Crear las señales de video, principal y alterna (TA2c) · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/senales': {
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
  /** Ver el servidor y la clave de cada señal, para el programa que transmite. Queda en la bitácora (TA2c) · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/claves': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ClavesSenales;
  };
  /** Salir al aire (también sale sola a su hora) · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/inicio': {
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
  /** Pasar a la señal alterna o volver a la principal (TA2a, TA2b) · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/senal': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoSenal;
    salida: Record<string, unknown>;
  };
  /** Mostrar un aviso en pantalla, de una lista fija (TA2a) · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/aviso': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoAviso;
    salida: Record<string, unknown>;
  };
  /** Terminar la transmisión y guardar la grabación · TA2 · listo */
  'POST /admin/transparencia/transmisiones/{codigo}/fin': {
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
  /** Cola de sellado: lotes, fallas y reintentos (TA3a) · TA3 · listo */
  'GET /admin/transparencia/lotes': {
    ruta: never;
    consulta: {
      estado?: string | null;
      limite?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Detalle del lote: raíz, intentos y boletos (TA3a, TA3b) · TA3 · listo */
  'GET /admin/transparencia/lotes/{codigo}': {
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
  /** Reintentar ahora un lote con falla (TA3b) · TA3 · listo */
  'POST /admin/transparencia/lotes/{codigo}/reintento': {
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
  /** Marcar un lote para revisión de una persona (TA3b) · TA3 · listo */
  'POST /admin/transparencia/lotes/{codigo}/revision': {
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
  /** Comprobar ahora un sorteo: prueba, ganador y lista (TA4a) · TA4 · listo */
  'GET /admin/transparencia/autoridad/sorteos/{codigo}/comprobacion': {
    ruta: {
      codigo: string;
    };
    consulta: {
      intento?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Boletos sellados, por páginas (§7.1.7, TA4b) · TA4 · listo */
  'GET /admin/transparencia/autoridad/boletos': {
    ruta: never;
    consulta: {
      /** Código, número o huella del boleto. */
      q?: string | null;
      /** RF-…. */
      rifa?: string | null;
      estado?: ('pendiente' | 'sellando' | 'sellado' | 'demorado') | null;
      pagina?: number;
      /** Por omisión, 20. */
      por_pagina?: number | null;
      /** El de antes: una sola página de este tamaño. */
      limite?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Registro en cadena de bloques de un boleto (§15.2.11) y comprobación en el momento (TA4b) · TA4 · listo */
  'GET /admin/transparencia/autoridad/boletos/{codigo}': {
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
  /** Exportar la tabla de §15.2.11 (boletos en blockchain) · TA4 · listo */
  'GET /admin/transparencia/autoridad/boletos-blockchain.csv': {
    ruta: never;
    consulta: {
      rifa?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: unknown;
  };
  /** Transmisiones (TA4c) · TA4 · listo */
  'GET /admin/transparencia/autoridad/transmisiones': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** Reporte de una transmisión: grabación, audiencia, fallas (TA4c) · TA4 · listo */
  'GET /admin/transparencia/autoridad/transmisiones/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: {
      intento?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Solo ensayo: provocar fallas de los simulados (TA1e, TA2b, TA3b, TC1d, TC4d, TR3b) · TA · listo */
  'POST /admin/transparencia/ensayo/simular': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoSimular;
    salida: Record<string, unknown>;
  };
  /** Con qué llave se suscribe el navegador a las notificaciones · fuera_del_plan */
  'GET /avisos/navegador': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: LlaveNavegador;
  };
  /** Mis avisos, del más nuevo al más viejo · C16 · listo */
  'GET /avisos': {
    ruta: never;
    consulta: {
      /** Los de esa app, más los de la cuenta y el soporte. */
      app?: 'compradores' | 'rifadores';
      solo_no_leidos?: boolean;
      /** Página, desde 1. */
      pagina?: number;
      /** Elementos por página (máximo 100) */
      por_pagina?: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Pagina_AvisoSalida_;
  };
  /** Cuántos avisos no he leído · C16 · listo */
  'GET /avisos/no-leidos': {
    ruta: never;
    consulta: {
      /** Los de esa app, más los de la cuenta y el soporte. */
      app?: 'compradores' | 'rifadores';
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosNoLeidos;
  };
  /** Marcar todos mis avisos como leídos · C16 · listo */
  'POST /avisos/lectura': {
    ruta: never;
    consulta: {
      /** Los de esa app, más los de la cuenta y el soporte. */
      app?: 'compradores' | 'rifadores';
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosNoLeidos;
  };
  /** Marcar un aviso como leído · C16 · listo */
  'POST /avisos/{aviso_id}/lectura': {
    ruta: {
      /** UUID. */
      aviso_id: string;
    };
    consulta: {
      /** Los de esa app, más los de la cuenta y el soporte. */
      app?: 'compradores' | 'rifadores';
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvisosNoLeidos;
  };
  /** Rebotes y quejas de correo (lo llama Amazon SNS, con su firma) · A9 · listo */
  'POST /avisos/correo/ses': {
    ruta: never;
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, string>;
  };
  /** Volver a escribirle a un correo que rebotó o se quejó (A9) · A9 · listo */
  'POST /admin/avisos/correos-bloqueados/liberacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CorreoBloqueado;
    salida: null;
  };
  /** ¿Pedí que me recuerden el sorteo? · C2 · listo */
  'GET /rifas/{codigo}/recordatorio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Recordatorio;
  };
  /** Recuérdame el sorteo: un aviso el día antes (idempotente) · C2 · listo */
  'PUT /rifas/{codigo}/recordatorio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Recordatorio;
  };
  /** Ya no me lo recuerdes (idempotente) · C2 · listo */
  'DELETE /rifas/{codigo}/recordatorio': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Recordatorio;
  };
  /** Avisarme cuando se pueda sortear con número al azar (TR1c, idempotente) · TR1 · listo */
  'PUT /rifador/avisos/sorteo-aleatorio': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Verificar un respaldo por su código (goclover.app/rc/00142) · RC · listo */
  'GET /respaldos/{codigo}': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** ¿Puedo pedir que Clover responda? Curso del caso · C12 · listo */
  'GET /premios/{boleto_id}/respaldo': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** En un combo, el premio (obligatorio al escribir) UUID. */
      premio?: string | null;
      /** Nombre anterior de `premio`. UUID. */
      premio_id?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir que Clover responda · C12 · listo */
  'POST /premios/{boleto_id}/respaldo': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** En un combo, el premio (obligatorio al escribir) UUID. */
      premio?: string | null;
      /** Nombre anterior de `premio`. UUID. */
      premio_id?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Pedido;
    salida: Record<string, unknown>;
  };
  /** Aceptar el premio equivalente o esperar · C12 · listo */
  'POST /premios/{boleto_id}/respaldo/respuesta': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** En un combo, el premio (obligatorio al escribir) UUID. */
      premio?: string | null;
      /** Nombre anterior de `premio`. UUID. */
      premio_id?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__respaldo__rutas__Respuesta;
    salida: Record<string, unknown>;
  };
  /** «Ya lo recibí» · C12 · listo */
  'POST /premios/{boleto_id}/respaldo/recibido': {
    ruta: {
      /** UUID. */
      boleto_id: string;
    };
    consulta: {
      /** En un combo, el premio (obligatorio al escribir) UUID. */
      premio?: string | null;
      /** Nombre anterior de `premio`. UUID. */
      premio_id?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Respaldo de mi rifa: compromiso, tope, estado y casos · R11 · listo */
  'GET /rifador/rifas/{codigo}/respaldo': {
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
  /** Recibir el código de 4 dígitos para firmar · R11 · listo */
  'POST /rifador/rifas/{codigo}/respaldo/codigo': {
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
  /** Firmar el compromiso de entrega · R11 · listo */
  'POST /rifador/rifas/{codigo}/respaldo/firma': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Firma;
    salida: Record<string, unknown>;
  };
  /** Subir la póliza de una aseguradora en vez del respaldo · R11 · listo */
  'PUT /rifador/rifas/{codigo}/respaldo/poliza': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PolizaDeAseguradora;
    salida: Record<string, unknown>;
  };
  /** Hablar con Clover: los premios pasan del tope · R11 · listo */
  'POST /rifador/rifas/{codigo}/respaldo/tope': {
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
  /** Respaldos: por atender, activos y cerrados · Respaldos · listo */
  'GET /admin/respaldos': {
    ruta: never;
    consulta: {
      segmento?: 'por_atender' | 'activos' | 'cerrados';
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
  /** El fondo de respaldo · Respaldos · listo */
  'GET /admin/respaldos/fondo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir un aporte de Clover al fondo (lo aprueba otra persona) · Respaldos · listo */
  'POST /admin/respaldos/fondo/aportes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Aporte;
    salida: Record<string, unknown>;
  };
  /** Un caso, con su compra y de dónde sale la plata · Respaldos · listo */
  'GET /admin/respaldos/casos/{caso}': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Registrar una llamada al rifador · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/llamadas': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Llamada;
    salida: Record<string, unknown>;
  };
  /** El rifador ya entregó: el caso se cancela · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/rifador-entrego': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Cotizar el premio, el mismo o uno equivalente · Respaldos · listo */
  'PUT /admin/respaldos/casos/{caso}/cotizacion': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Cotizacion;
    salida: Record<string, unknown>;
  };
  /** Aprobar la compra (1 de 2 y 2 de 2, personas distintas) · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/compra': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Compra;
    salida: Record<string, unknown>;
  };
  /** Devolver la compra a cotización · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/compra/rechazo': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__respaldo__rutas__Motivo;
    salida: Record<string, unknown>;
  };
  /** Agendar la entrega con quien ganó · Respaldos · listo */
  'PUT /admin/respaldos/casos/{caso}/cita': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Cita;
    salida: Record<string, unknown>;
  };
  /** Subir el acta y cerrar el caso · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/entrega': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ActaDeClover;
    salida: Record<string, unknown>;
  };
  /** Registrar lo que el rifador devolvió al fondo · Respaldos · listo */
  'POST /admin/respaldos/casos/{caso}/cobros': {
    ruta: {
      caso: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Cobro;
    salida: Record<string, unknown>;
  };
  /** Un respaldo: compromiso, cuentas y casos · Respaldos · listo */
  'GET /admin/respaldos/{codigo}': {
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
  /** Pedir un tope mayor para una rifa (lo aprueba otra persona) · Respaldos · listo */
  'POST /admin/respaldos/{codigo}/tope': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Tope;
    salida: Record<string, unknown>;
  };
  /** No publicar por encima del tope · Respaldos · listo */
  'POST /admin/respaldos/{codigo}/tope/rechazo': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__respaldo__rutas__Motivo;
    salida: Record<string, unknown>;
  };
  /** Aceptar o rechazar la póliza de una aseguradora · Respaldos · listo */
  'POST /admin/respaldos/{codigo}/poliza': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RevisionPoliza;
    salida: Record<string, unknown>;
  };
  /** Pedir anular el respaldo: la rifa se cancela y se devuelve · Respaldos · listo */
  'POST /admin/respaldos/{codigo}/anulacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoConMotivo;
    salida: Record<string, unknown>;
  };
  /** Cómo va la transferencia a la llave de Clover · C5 · listo */
  'GET /pagos/{referencia}/transferencia': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Transferencia;
  };
  /** «Ya transferí»: se guardan los números un rato más · C5 · listo */
  'POST /pagos/{referencia}/transferencia/aviso': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Transferencia;
  };
  /** Pedir la devolución, o decir a qué llave se hace · C5 · listo */
  'POST /pagos/{referencia}/transferencia/devolucion': {
    ruta: {
      referencia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LlaveDeLaPersona;
    salida: Transferencia;
  };
  /** Conteos de las pestañas y lo de hoy · Finanzas · listo */
  'GET /admin/finanzas/breb/resumen': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Lo que llegó, por pestaña · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/buscar': {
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
    cuerpo: BusquedaTransferencias;
    salida: unknown;
  };
  /** Una transferencia: revisiones, pago y candidatos · Finanzas · listo */
  'GET /admin/finanzas/breb/transferencias/{transferencia_id}': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir unirla a un pago · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/unir': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: UnirConPago;
    salida: Record<string, unknown>;
  };
  /** Pedir devolverla · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/devolver': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoDePago;
    salida: Record<string, unknown>;
  };
  /** Descartar una sospechosa · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/descartar': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoDePago;
    salida: Record<string, unknown>;
  };
  /** Abrir un caso · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/caso': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NotaDelCaso;
    salida: Record<string, unknown>;
  };
  /** «Ya la encontré»: aclarar una diferencia · Finanzas · listo */
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/encontrada': {
    ruta: {
      transferencia_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoDePago;
    salida: Record<string, unknown>;
  };
  /** Lo que espera el sí de otra persona · Finanzas · listo */
  'GET /admin/finanzas/breb/por-aprobar': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** Devoluciones que se hacen desde el banco · Finanzas · listo */
  'GET /admin/finanzas/breb/por-transferir': {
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
    salida: unknown;
  };
  /** La comparación, día por día · Finanzas · listo */
  'GET /admin/finanzas/breb/extracto': {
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
    salida: unknown;
  };
  /** Subir el extracto del banco (CSV o Excel) · Finanzas · listo */
  'POST /admin/finanzas/breb/extracto': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** La comparación de un día · Finanzas · listo */
  'GET /admin/finanzas/breb/extracto/{dia}': {
    ruta: {
      /** Fecha ISO (AAAA-MM-DD). */
      dia: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Los correos conectados, y cuántos avisos llegaron hoy · Finanzas · listo */
  'GET /admin/finanzas/breb/correos': {
    ruta: never;
    consulta: {
      desconectados?: boolean;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Conectar un correo · Finanzas · listo */
  'POST /admin/finanzas/breb/correos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CorreoNuevo;
    salida: Record<string, unknown>;
  };
  /** Un correo: la regla, el código de Gmail y la prueba · Finanzas · listo */
  'GET /admin/finanzas/breb/correos/{correo_id}': {
    ruta: {
      correo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir que otra persona lo apruebe · Finanzas · listo */
  'POST /admin/finanzas/breb/correos/{correo_id}/aprobacion': {
    ruta: {
      correo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoDePago;
    salida: Record<string, unknown>;
  };
  /** Desconectar un correo, con motivo · Finanzas · listo */
  'POST /admin/finanzas/breb/correos/{correo_id}/desconectar': {
    ruta: {
      correo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoDePago;
    salida: Record<string, unknown>;
  };
  /** Quién cobra cada medio, la llave y los tiempos · Finanzas · listo */
  'GET /admin/finanzas/breb/ajustes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Guardar los cambios. Valen para los pagos nuevos · Finanzas · listo */
  'PUT /admin/finanzas/breb/ajustes': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AjustesPagos;
    salida: Record<string, unknown>;
  };
  /** Leer la imagen del QR que da el banco · Finanzas · listo */
  'POST /admin/finanzas/breb/llave/qr': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedir el cambio de la llave de destino · Finanzas · listo */
  'POST /admin/finanzas/breb/llave': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LlaveNueva;
    salida: Record<string, unknown>;
  };
  /** Cómo se eligió un regalo, explicado paso a paso · Prueba del regalo · listo */
  'GET /regalos/{codigo}/prueba': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** La lista sellada: su SHA-256 es la huella publicada · Prueba del regalo · listo */
  'GET /regalos/{codigo}/lista.json': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: never;
    cuerpo: never;
    salida: null;
  };
  /** Los regalos de las rifas donde tengo boleto · Regalos (comprador) · listo */
  'GET /regalos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Los regalos de una rifa (solo para quien ya compró) · Regalos (comprador) · listo */
  'GET /rifas/{codigo}/regalos': {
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
  /** Un regalo: si participo, si me salió y cómo va · Regalos (comprador) · listo */
  'GET /regalos/{codigo}': {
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
  /** Dejar o cambiar mis datos para recibirlo (7 días) · Regalos (comprador) · listo */
  'PUT /regalos/{codigo}/datos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DatosDeEntrega;
    salida: Record<string, unknown>;
  };
  /** Sí, lo recibí completo · Regalos (comprador) · listo */
  'POST /regalos/{codigo}/confirmacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__regalos__rutas__Confirmacion;
    salida: Record<string, unknown>;
  };
  /** No me ha llegado: el rifador tiene 2 días para arreglarlo · Regalos (comprador) · listo */
  'POST /regalos/{codigo}/no-llego': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NoLlego;
    salida: Record<string, unknown>;
  };
  /** Agregar información a un regalo que está en revisión (hasta 3 veces) · Regalos (comprador) · listo */
  'POST /regalos/{codigo}/informacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MasInformacion;
    salida: Record<string, unknown>;
  };
  /** Avísame cuando elijan (idempotente) · Regalos (comprador) · listo */
  'PUT /regalos/{codigo}/aviso': {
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
  /** Ya no me avises cuando elijan (idempotente) · Regalos (comprador) · listo */
  'DELETE /regalos/{codigo}/aviso': {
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
  /** La prueba o el pantallazo del reclamo: solo quien ganó y el rifador · Regalos (comprador) · listo */
  'GET /regalos/{codigo}/ganadores/{ganador_id}/archivo': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: {
      que?: 'prueba' | 'reclamo';
      /** Con «reclamo»: el archivo de `reclamo.informacion[].id`. UUID. */
      informacion?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** Mis regalos de una rifa: rondas, quiénes participan y si puedo crear · Regalos (rifador) · listo */
  'GET /rifador/rifas/{codigo}/regalos': {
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
  /** Programar un regalo, o elegir ahora mismo · Regalos (rifador) · listo */
  'POST /rifador/rifas/{codigo}/regalos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: RegaloNuevo;
    salida: Record<string, unknown>;
  };
  /** Cómo va un regalo mío (veo alias, no nombres) · Regalos (rifador) · listo */
  'GET /rifador/regalos/{codigo}': {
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
  /** Cambiar cuándo se elige · Regalos (rifador) · listo */
  'PUT /rifador/regalos/{codigo}/fecha': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Fecha;
    salida: Record<string, unknown>;
  };
  /** Elegir ahora: no se puede repetir ni cambiar · Regalos (rifador) · listo */
  'POST /rifador/regalos/{codigo}/eleccion': {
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
  /** Cancelar un regalo antes de que se cierre la lista · Regalos (rifador) · listo */
  'POST /rifador/regalos/{codigo}/cancelacion': {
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
  /** Los datos para entregarle (queda en la bitácora que los abrí) · Regalos (rifador) · listo */
  'GET /rifador/regalos/{codigo}/ganadores/{ganador_id}/datos': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Qué lee el sistema en la prueba, antes de guardarla · Regalos (rifador) · listo */
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/lectura': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ArchivoDePrueba;
    salida: Record<string, unknown>;
  };
  /** Guardar la prueba de entrega · Regalos (rifador) · listo */
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/prueba': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ArchivoDePrueba;
    salida: Record<string, unknown>;
  };
  /** Contar qué pasó cuando dice que no le llegó · Regalos (rifador) · listo */
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/respuesta': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Explicacion;
    salida: Record<string, unknown>;
  };
  /** Regalos: por resolver, en curso, cumplidos y todos · Regalos (panel) · listo */
  'GET /admin/regalos': {
    ruta: never;
    consulta: {
      segmento?: 'por_resolver' | 'en_curso' | 'cumplidos' | 'todos';
      /** Regalo, rifa, rifador o persona. */
      q?: string | null;
      tipo?: ('bono' | 'producto' | 'dinero') | null;
      /** Fecha ISO (AAAA-MM-DD). */
      elegidos_desde?: string | null;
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
  /** Regalos entregados, a tiempo y sin intervención · Regalos (panel) · listo */
  'GET /admin/regalos/metricas': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      desde?: string | null;
      /** Fecha ISO (AAAA-MM-DD). */
      hasta?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Un regalo con sus ganadores, pruebas y reclamos · Regalos (panel) · listo */
  'GET /admin/regalos/{codigo}': {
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
  /** Volver a hacer la cuenta de cómo se eligió · Regalos (panel) · listo */
  'GET /admin/regalos/{codigo}/comprobacion': {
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
  /** Detener un regalo que no se ha elegido · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/detencion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ConMotivo;
    salida: Record<string, unknown>;
  };
  /** Resolver un reclamo: se les avisa a los dos · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/resolucion': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: app__modulos__regalos__rutas__Resolucion;
    salida: Record<string, unknown>;
  };
  /** Aceptar una prueba que no coincide, con motivo · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/aceptacion': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ConMotivo;
    salida: Record<string, unknown>;
  };
  /** Pedir otra prueba · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/pedido': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Mensaje;
    salida: Record<string, unknown>;
  };
  /** Dar un último plazo: el rifador sigue frenado · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/ultimo-plazo': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Plazo;
    salida: Record<string, unknown>;
  };
  /** Escribirle al rifador · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/mensaje': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Mensaje;
    salida: Record<string, unknown>;
  };
  /** Quitar el freno: vuelve a crear regalos y rifas · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/freno/levantamiento': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ConMotivo;
    salida: Record<string, unknown>;
  };
  /** Proponer una sanción: la revisa otra persona · Regalos (panel) · listo */
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/sancion': {
    ruta: {
      codigo: string;
      /** UUID. */
      ganador_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Sancion;
    salida: Record<string, unknown>;
  };
  /** Cómo va hoy: lo que resolvió sola, lo que pasó a una persona y cada área · A2 · listo */
  'GET /admin/revision-automatica': {
    ruta: never;
    consulta: {
      /** Fecha ISO (AAAA-MM-DD). */
      dia?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Un área: estado, mínimos, aciertos y cambios · A2 · listo */
  'GET /admin/revision-automatica/areas/{area}': {
    ruta: {
      area: Area;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Qué habría pasado con otro mínimo en los últimos 7 días · A2 · listo */
  'GET /admin/revision-automatica/areas/{area}/simulacion': {
    ruta: {
      area: Area;
    };
    consulta: {
      /** Parámetro rev_…_pb del área. */
      clave: string;
      valor: number;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Apagar un área: inmediato, lo hace una persona · A2 · listo */
  'POST /admin/revision-automatica/areas/{area}/apagado': {
    ruta: {
      area: Area;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoApagar;
    salida: Record<string, unknown>;
  };
  /** Pedir encender un área: la aprueba otra persona · A2 · listo */
  'POST /admin/revision-automatica/areas/{area}/encendido': {
    ruta: {
      area: Area;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoEncender;
    salida: Record<string, unknown>;
  };
  /** «Intentar ahora» con lo que espera al análisis · A2 · listo */
  'POST /admin/revision-automatica/areas/{area}/reintento': {
    ruta: {
      area: Area;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Lo que revisó, con sus razones · A2 · listo */
  'GET /admin/revision-automatica/casos': {
    ruta: never;
    consulta: {
      area?: Area | null;
      color?: Color | null;
      accion?: Accion | null;
      /** Código del video, la rifa o el premio. */
      objeto?: string | null;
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
  /** Un caso: cada condición con lo que dio y su mínimo · A2 · listo */
  'GET /admin/revision-automatica/casos/{codigo}': {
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
  /** Lo que pasó solo y una persona vuelve a mirar · A2 · listo */
  'GET /admin/revision-automatica/muestra': {
    ruta: never;
    consulta: {
      area?: Area | null;
      estado?: EstadoMuestra | null;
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
  /** «¿Tú también lo habrías aprobado?» · A2 · listo */
  'POST /admin/revision-automatica/muestra/{codigo}/respuesta': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoMuestra;
    salida: Record<string, unknown>;
  };
  /** Tu control: gasto, límites, pausa y autoexclusión · Tu control · listo */
  'GET /cuenta/control': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** En qué has gastado, mes por mes · Tu control · listo */
  'GET /cuenta/control/actividad': {
    ruta: never;
    consulta: {
      mes?: string | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ActividadSalida;
  };
  /** Poner o cambiar un límite: bajar rige ya, subir espera · Tu control · listo */
  'PUT /cuenta/control/limites/{periodo}': {
    ruta: {
      periodo: 'dia' | 'semana' | 'mes';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: ValorLimite;
    salida: LimitePuesto;
  };
  /** Pedir quitar un límite: espera · Tu control · listo */
  'DELETE /cuenta/control/limites/{periodo}': {
    ruta: {
      periodo: 'dia' | 'semana' | 'mes';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** Sí, todavía quiero ese cambio · Tu control · listo */
  'POST /cuenta/control/limites/{periodo}/cambio/confirmacion': {
    ruta: {
      periodo: 'dia' | 'semana' | 'mes';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** Dejar el límite como está · Tu control · listo */
  'DELETE /cuenta/control/limites/{periodo}/cambio': {
    ruta: {
      periodo: 'dia' | 'semana' | 'mes';
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** «Ahora no»: no preguntar más este mes · Tu control · listo */
  'POST /cuenta/control/pregunta/vista': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** Tomar o alargar una pausa. No se acorta · Tu control · listo */
  'POST /cuenta/control/pausa': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PausaNueva;
    salida: ControlSalida;
  };
  /** Mandar el código para activar la autoexclusión · Tu control · listo */
  'POST /cuenta/control/autoexclusion/codigo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PlazoElegido;
    salida: CodigoDeControl;
  };
  /** Activar o alargar la autoexclusión · Tu control · listo */
  'POST /cuenta/control/autoexclusion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: AutoexclusionNueva;
    salida: ControlSalida;
  };
  /** Mandar el código para pedir volver · Tu control · listo */
  'POST /cuenta/control/regreso/codigo': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: CodigoDeControl;
  };
  /** Pedir volver: empieza la espera · Tu control · listo */
  'POST /cuenta/control/regreso': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: Regreso;
    salida: ControlSalida;
  };
  /** Seguir sin comprar · Tu control · listo */
  'DELETE /cuenta/control/regreso': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** Sí, quiero volver, con límite · Tu control · listo */
  'POST /cuenta/control/regreso/confirmacion': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: ControlSalida;
  };
  /** Totales del mes y lo que espera a una persona · Juego responsable (panel) · listo */
  'GET /admin/juego/resumen': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Autoexclusiones activas, sin nombres ni cédulas · Juego responsable (panel) · listo */
  'GET /admin/juego/autoexclusiones': {
    ruta: never;
    consulta: {
      /** Código de usuario o de constancia, o cédula completa. */
      q?: string | null;
      segmento?: 'activas' | 'regresos' | 'terminadas';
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
  /** Una autoexclusión: qué hizo el sistema y su historia · Juego responsable (panel) · listo */
  'GET /admin/juego/autoexclusiones/{codigo}': {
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
  /** Ver los datos de la persona, con motivo · Juego responsable (panel) · listo */
  'POST /admin/juego/autoexclusiones/{codigo}/datos': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: MotivoParaVer;
    salida: Record<string, unknown>;
  };
  /** Pedidos de autoexclusión por correo o teléfono · Juego responsable (panel) · listo */
  'GET /admin/juego/pedidos': {
    ruta: never;
    consulta: {
      abiertos?: boolean;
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
  /** Anotar un pedido: la cuenta queda en pausa mientras tanto · Juego responsable (panel) · listo */
  'POST /admin/juego/pedidos': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoNuevo;
    salida: Record<string, unknown>;
  };
  /** Mandarle el código a la persona para comprobar que es ella · Juego responsable (panel) · listo */
  'POST /admin/juego/pedidos/{pedido_id}/codigo': {
    ruta: {
      /** UUID. */
      pedido_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PlazoElegido;
    salida: Record<string, unknown>;
  };
  /** Aplicar la autoexclusión que pidió la persona · Juego responsable (panel) · listo */
  'POST /admin/juego/pedidos/{pedido_id}/aplicacion': {
    ruta: {
      /** UUID. */
      pedido_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PedidoAplicar;
    salida: Record<string, unknown>;
  };
  /** Cerrar un pedido que no era de la persona · Juego responsable (panel) · listo */
  'POST /admin/juego/pedidos/{pedido_id}/descarte': {
    ruta: {
      /** UUID. */
      pedido_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: NotaDeControl;
    salida: Record<string, unknown>;
  };
  /** Cobros que llegaron después de una autoexclusión · Juego responsable (panel) · listo */
  'GET /admin/juego/devoluciones': {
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
  /** Otras cuentas que coinciden con una autoexclusión · Juego responsable (panel) · listo */
  'GET /admin/juego/intentos': {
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
  /** Las dos cuentas, una al lado de la otra · Juego responsable (panel) · listo */
  'GET /admin/juego/intentos/{intento_id}': {
    ruta: {
      /** UUID. */
      intento_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Pedirle a la cuenta nueva que confirme quién es · Juego responsable (panel) · listo */
  'POST /admin/juego/intentos/{intento_id}/verificacion': {
    ruta: {
      /** UUID. */
      intento_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Decidir si es otra persona o la misma · Juego responsable (panel) · listo */
  'POST /admin/juego/intentos/{intento_id}/decision': {
    ruta: {
      /** UUID. */
      intento_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: DecisionIntento;
    salida: Record<string, unknown>;
  };
  /** ¿Sirve esta foto de la cédula? Se revisa apenas se toma; si no sirve, dice por qué · Registro · C13 · R3 · listo */
  'POST /identidad/documento/lado': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: LadoEntrada;
    salida: LadoSalida;
  };
  /** Lo que ya sirvió de tu verificación y falta enviar, para seguir donde ibas · fuera_del_plan */
  'GET /identidad/avance': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: AvanceSalida;
  };
  /** Empezar la prueba de vida: devuelve los pasos en un orden al azar · C13 · R3 · listo */
  'POST /identidad/rostro': {
    ruta: never;
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PruebaEntrada;
    salida: PruebaSalida;
  };
  /** Mandar la foto de un paso; si no se ve lo que se pidió, 422 ROSTRO_NO_SIRVE con el motivo · C13 · R3 · listo */
  'POST /identidad/rostro/{prueba_id}/pasos': {
    ruta: {
      /** UUID. */
      prueba_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: PasoEntrada;
    salida: PruebaSalida;
  };
  /** Mi en vivo: si puedo salir, cómo va y cómo me fue · En vivo (rifador) · listo */
  'GET /rifador/rifas/{codigo}/en-vivo': {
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
  /** Quitar el programado o salir de la prueba · En vivo (rifador) · listo */
  'DELETE /rifador/rifas/{codigo}/en-vivo': {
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
  /** Programarlo para otro día, o cambiarle la hora · En vivo (rifador) · listo */
  'PUT /rifador/rifas/{codigo}/en-vivo/programado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoPrograma;
    salida: Record<string, unknown>;
  };
  /** Entrar a la sala con la cámara (prueba, o volver después de un corte de internet) · En vivo (rifador) · listo */
  'POST /rifador/rifas/{codigo}/en-vivo/sala': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, string>;
  };
  /** Salir en vivo · En vivo (rifador) · listo */
  'POST /rifador/rifas/{codigo}/en-vivo/salir': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoSalir;
    salida: Record<string, unknown>;
  };
  /** Sigo aquí (cada 8 segundos mientras la cámara está prendida) · En vivo (rifador) · listo */
  'POST /rifador/rifas/{codigo}/en-vivo/latido': {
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
  /** Terminar el en vivo · En vivo (rifador) · listo */
  'POST /rifador/rifas/{codigo}/en-vivo/terminar': {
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
  /** Fijar una pregunta en pantalla, o quitarla · En vivo (rifador) · listo */
  'PUT /rifador/rifas/{codigo}/en-vivo/fijado': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoFijar;
    salida: null;
  };
  /** Mostrar o no la grabación en la página de la rifa · En vivo (rifador) · listo */
  'PUT /rifador/rifas/{codigo}/en-vivo/grabacion': {
    ruta: {
      codigo: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoGrabacion;
    salida: Record<string, unknown>;
  };
  /** Todos los comentarios de mi en vivo, de a 100, del más nuevo hacia atrás · En vivo (rifador) · listo */
  'GET /rifador/rifas/{codigo}/en-vivo/comentarios': {
    ruta: {
      codigo: string;
    };
    consulta: {
      /** El id más viejo que ya se tiene. */
      antes?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** No dejarle escribir más a esa persona · En vivo (rifador) · listo */
  'POST /rifador/rifas/{codigo}/en-vivo/comentarios/{comentario_id}/callar': {
    ruta: {
      codigo: string;
      comentario_id: number;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: null;
  };
  /** En vivos: ahora, próximos y anteriores · En vivo (panel) · listo */
  'GET /admin/en-vivos': {
    ruta: never;
    consulta: {
      filtro?: 'ahora' | 'hoy' | 'proximos' | 'anteriores';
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
  /** Mirar un en vivo, con sus comentarios y reportes · En vivo (panel) · listo */
  'GET /admin/en-vivos/{en_vivo_id}': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Todos los comentarios, de a 100, del más nuevo hacia atrás · En vivo (panel) · listo */
  'GET /admin/en-vivos/{en_vivo_id}/comentarios': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
    };
    consulta: {
      /** El id más viejo que ya se tiene. */
      antes?: number | null;
    };
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>[];
  };
  /** Escribir como Clover · En vivo (panel) · listo */
  'POST /admin/en-vivos/{en_vivo_id}/comentarios': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoClover;
    salida: Record<string, unknown>;
  };
  /** Cortar el en vivo, con motivo · En vivo (panel) · listo */
  'POST /admin/en-vivos/{en_vivo_id}/corte': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: CuerpoCorte;
    salida: Record<string, unknown>;
  };
  /** Quitar un comentario reportado · En vivo (panel) · listo */
  'DELETE /admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
      comentario_id: number;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Se miró y no hay falta: los reportes quedan atendidos · En vivo (panel) · listo */
  'POST /admin/en-vivos/{en_vivo_id}/sin-falta': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
    };
    consulta: never;
    encabezados: {
      authorization?: string | null;
    };
    cuerpo: never;
    salida: Record<string, unknown>;
  };
  /** Otra persona revisó el corte: el rifador puede volver a salir · En vivo (panel) · listo */
  'POST /admin/en-vivos/{en_vivo_id}/levantar': {
    ruta: {
      /** UUID. */
      en_vivo_id: string;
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
  'GET /en-vivos': { metodo: 'GET', ruta: '/en-vivos', operacion: 'lista_en_vivos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/en-vivo': { metodo: 'GET', ruta: '/rifas/{codigo}/en-vivo', operacion: 'pagina_rifas__codigo__en_vivo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/en-vivo/pulso': { metodo: 'GET', ruta: '/rifas/{codigo}/en-vivo/pulso', operacion: 'pulso_rifas__codigo__en_vivo_pulso_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/en-vivo/publico': { metodo: 'GET', ruta: '/rifas/{codigo}/en-vivo/publico', operacion: 'publico_rifas__codigo__en_vivo_publico_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/en-vivo/presencia': { metodo: 'POST', ruta: '/rifas/{codigo}/en-vivo/presencia', operacion: 'presente_rifas__codigo__en_vivo_presencia_post', estado: 'listo', exitos: [204], cuerpoRequerido: true },
  'GET /rifas/{codigo}/en-vivo/mio': { metodo: 'GET', ruta: '/rifas/{codigo}/en-vivo/mio', operacion: 'mio_rifas__codigo__en_vivo_mio_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/en-vivo/comentarios': { metodo: 'POST', ruta: '/rifas/{codigo}/en-vivo/comentarios', operacion: 'comentar_rifas__codigo__en_vivo_comentarios_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'DELETE /rifas/{codigo}/en-vivo/comentarios/{comentario_id}': { metodo: 'DELETE', ruta: '/rifas/{codigo}/en-vivo/comentarios/{comentario_id}', operacion: 'quitar_rifas__codigo__en_vivo_comentarios__comentario_id__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PUT /rifas/{codigo}/en-vivo/me-gusta': { metodo: 'PUT', ruta: '/rifas/{codigo}/en-vivo/me-gusta', operacion: 'me_gusta_rifas__codigo__en_vivo_me_gusta_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifas/{codigo}/en-vivo/recordatorio': { metodo: 'PUT', ruta: '/rifas/{codigo}/en-vivo/recordatorio', operacion: 'recordar_rifas__codigo__en_vivo_recordatorio_put', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'DELETE /rifas/{codigo}/en-vivo/recordatorio': { metodo: 'DELETE', ruta: '/rifas/{codigo}/en-vivo/recordatorio', operacion: 'no_recordar_rifas__codigo__en_vivo_recordatorio_delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /rifas/{codigo}/en-vivo/reportes': { metodo: 'POST', ruta: '/rifas/{codigo}/en-vivo/reportes', operacion: 'reportar_rifas__codigo__en_vivo_reportes_post', estado: 'listo', exitos: [204], cuerpoRequerido: true },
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
  'GET /reservas/{reserva_id}/pagos/formulario': { metodo: 'GET', ruta: '/reservas/{reserva_id}/pagos/formulario', operacion: 'formulario_de_pago_reservas__reserva_id__pagos_formulario_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /reservas/{reserva_id}/pagos': { metodo: 'POST', ruta: '/reservas/{reserva_id}/pagos', operacion: 'pagar_reservas__reserva_id__pagos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /reservas/{reserva_id}/pagos/codigo': { metodo: 'POST', ruta: '/reservas/{reserva_id}/pagos/codigo', operacion: 'entregar_codigo_reservas__reserva_id__pagos_codigo_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /reservas/{reserva_id}/pagos/codigo/otro': { metodo: 'POST', ruta: '/reservas/{reserva_id}/pagos/codigo/otro', operacion: 'pedir_otro_codigo_reservas__reserva_id__pagos_codigo_otro_post', estado: 'fuera_del_plan', exitos: [204], cuerpoRequerido: false },
  'GET /reservas/{reserva_id}/resultado': { metodo: 'GET', ruta: '/reservas/{reserva_id}/resultado', operacion: 'resultado_reservas__reserva_id__resultado_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos': { metodo: 'GET', ruta: '/boletos', operacion: 'mis_boletos_boletos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}': { metodo: 'GET', ruta: '/boletos/{boleto_id}', operacion: 'detalle_boleto_boletos__boleto_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /verificador/{codigo}': { metodo: 'GET', ruta: '/verificador/{codigo}', operacion: 'verificar_verificador__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /pasarela/notificaciones': { metodo: 'POST', ruta: '/pasarela/notificaciones', operacion: 'notificacion_pasarela_notificaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}': { metodo: 'GET', ruta: '/pagos/{referencia}', operacion: 'estado_pago_pagos__referencia__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}/vuelta': { metodo: 'GET', ruta: '/pagos/{referencia}/vuelta', operacion: 'vuelta_pagos__referencia__vuelta_get', estado: 'fuera_del_plan', exitos: [], cuerpoRequerido: false },
  'POST /ensayo/pasarela/{referencia}/resultado': { metodo: 'POST', ruta: '/ensayo/pasarela/{referencia}/resultado', operacion: 'simular_ensayo_pasarela__referencia__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /salud': { metodo: 'GET', ruta: '/salud', operacion: 'salud_salud_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /entorno': { metodo: 'GET', ruta: '/entorno', operacion: 'entorno_entorno_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /ayuda/preguntas': { metodo: 'GET', ruta: '/ayuda/preguntas', operacion: 'preguntas_frecuentes_ayuda_preguntas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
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
  'GET /idiomas': { metodo: 'GET', ruta: '/idiomas', operacion: 'idiomas_idiomas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /paises': { metodo: 'GET', ruta: '/paises', operacion: 'paises_paises_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/configuracion/paises': { metodo: 'GET', ruta: '/admin/configuracion/paises', operacion: 'paises_panel_admin_configuracion_paises_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/configuracion/paises/{codigo}/textos': { metodo: 'GET', ruta: '/admin/configuracion/paises/{codigo}/textos', operacion: 'textos_de_pais_admin_configuracion_paises__codigo__textos_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/configuracion/paises/{codigo}/textos': { metodo: 'POST', ruta: '/admin/configuracion/paises/{codigo}/textos', operacion: 'cargar_texto_admin_configuracion_paises__codigo__textos_post', estado: 'fuera_del_plan', exitos: [201], cuerpoRequerido: true },
  'POST /admin/configuracion/paises/{codigo}/textos/{texto_id}/revision': { metodo: 'POST', ruta: '/admin/configuracion/paises/{codigo}/textos/{texto_id}/revision', operacion: 'revisar_texto_admin_configuracion_paises__codigo__textos__texto_id__revision_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'GET /usuarios/yo/avisos-de-paises': { metodo: 'GET', ruta: '/usuarios/yo/avisos-de-paises', operacion: 'mis_avisos_de_paises_usuarios_yo_avisos_de_paises_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'PUT /usuarios/yo/avisos-de-paises/{codigo}': { metodo: 'PUT', ruta: '/usuarios/yo/avisos-de-paises/{codigo}', operacion: 'pedir_aviso_de_pais_usuarios_yo_avisos_de_paises__codigo__put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'DELETE /usuarios/yo/avisos-de-paises/{codigo}': { metodo: 'DELETE', ruta: '/usuarios/yo/avisos-de-paises/{codigo}', operacion: 'quitar_aviso_de_pais_usuarios_yo_avisos_de_paises__codigo__delete', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /textos-legales/{clave}': { metodo: 'GET', ruta: '/textos-legales/{clave}', operacion: 'texto_legal_textos_legales__clave__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /usuarios/yo/textos-legales': { metodo: 'GET', ruta: '/usuarios/yo/textos-legales', operacion: 'mis_textos_usuarios_yo_textos_legales_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /usuarios/yo/textos-legales': { metodo: 'POST', ruta: '/usuarios/yo/textos-legales', operacion: 'aceptar_texto_usuarios_yo_textos_legales_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/permisos': { metodo: 'GET', ruta: '/admin/permisos', operacion: 'matriz_permisos_admin_permisos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/equipo': { metodo: 'GET', ruta: '/admin/equipo', operacion: 'equipo_admin_equipo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/pendientes': { metodo: 'GET', ruta: '/admin/pendientes', operacion: 'pendientes_admin_pendientes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/asignaciones/personas': { metodo: 'GET', ruta: '/admin/asignaciones/personas', operacion: 'personas_asignables_admin_asignaciones_personas_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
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
  'POST /rifador/registro/validacion': { metodo: 'POST', ruta: '/rifador/registro/validacion', operacion: 'validar_registro_rifador_registro_validacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/verificacion/videollamada': { metodo: 'POST', ruta: '/rifador/verificacion/videollamada', operacion: 'pedir_videollamada_rifador_verificacion_videollamada_post', estado: 'listo', exitos: [201], cuerpoRequerido: false },
  'POST /rifador/cuenta-bancaria/codigo': { metodo: 'POST', ruta: '/rifador/cuenta-bancaria/codigo', operacion: 'pedir_codigo_cuenta_rifador_cuenta_bancaria_codigo_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/cuenta-bancaria/certificacion': { metodo: 'POST', ruta: '/rifador/cuenta-bancaria/certificacion', operacion: 'leer_certificacion_rifador_cuenta_bancaria_certificacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/cuenta-bancaria/recordatorio': { metodo: 'POST', ruta: '/rifador/cuenta-bancaria/recordatorio', operacion: 'recordar_cuenta_rifador_cuenta_bancaria_recordatorio_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/cuenta-bancaria/bancos': { metodo: 'GET', ruta: '/rifador/cuenta-bancaria/bancos', operacion: 'bancos_rifador_cuenta_bancaria_bancos_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/cuenta-bancaria': { metodo: 'GET', ruta: '/rifador/cuenta-bancaria', operacion: 'ver_cuenta_rifador_cuenta_bancaria_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/cuenta-bancaria': { metodo: 'PUT', ruta: '/rifador/cuenta-bancaria', operacion: 'guardar_cuenta_rifador_cuenta_bancaria_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/inicio': { metodo: 'GET', ruta: '/rifador/inicio', operacion: 'inicio_rifador_inicio_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/ventas': { metodo: 'GET', ruta: '/rifador/ventas', operacion: 'ventas_de_todas_rifador_ventas_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/ventas': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/ventas', operacion: 'ventas_rifa_rifador_rifas__codigo__ventas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/ventas/recientes': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/ventas/recientes', operacion: 'ventas_recientes_rifador_rifas__codigo__ventas_recientes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/numeros/{numero}': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/numeros/{numero}', operacion: 'numero_de_mi_rifa_rifador_rifas__codigo__numeros__numero__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/historial': { metodo: 'GET', ruta: '/rifador/historial', operacion: 'ver_historial_rifador_historial_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/documentos': { metodo: 'GET', ruta: '/rifador/documentos', operacion: 'ver_documentos_rifador_documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/documentos/certificado': { metodo: 'POST', ruta: '/rifador/documentos/certificado', operacion: 'enviar_certificado_rifador_documentos_certificado_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/perfil-publico': { metodo: 'GET', ruta: '/rifador/perfil-publico', operacion: 'ver_perfil_publico_rifador_perfil_publico_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /rifador/perfil-publico': { metodo: 'PATCH', ruta: '/rifador/perfil-publico', operacion: 'editar_perfil_publico_rifador_perfil_publico_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/perfil-publico/ciudad-sugerida': { metodo: 'GET', ruta: '/rifador/perfil-publico/ciudad-sugerida', operacion: 'ver_ciudad_sugerida_rifador_perfil_publico_ciudad_sugerida_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/cuentas': { metodo: 'GET', ruta: '/admin/cuentas', operacion: 'listar_registrados_admin_cuentas_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/verificaciones': { metodo: 'GET', ruta: '/admin/verificaciones', operacion: 'cola_verificaciones_admin_verificaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/verificaciones/{verificacion_id}': { metodo: 'GET', ruta: '/admin/verificaciones/{verificacion_id}', operacion: 'detalle_verificacion_admin_verificaciones__verificacion_id__get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/verificaciones/{verificacion_id}/documento': { metodo: 'POST', ruta: '/admin/verificaciones/{verificacion_id}/documento', operacion: 'ver_documento_admin_verificaciones__verificacion_id__documento_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/verificaciones/{verificacion_id}/asignacion': { metodo: 'POST', ruta: '/admin/verificaciones/{verificacion_id}/asignacion', operacion: 'pasar_verificacion_admin_verificaciones__verificacion_id__asignacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/verificaciones/{verificacion_id}/decision': { metodo: 'POST', ruta: '/admin/verificaciones/{verificacion_id}/decision', operacion: 'decidir_admin_verificaciones__verificacion_id__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/certificados': { metodo: 'GET', ruta: '/admin/certificados', operacion: 'listar_certificados_admin_certificados_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/certificados/{renovacion_id}/decision': { metodo: 'POST', ruta: '/admin/certificados/{renovacion_id}/decision', operacion: 'decidir_certificado_admin_certificados__renovacion_id__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/cuentas-bancarias': { metodo: 'GET', ruta: '/admin/cuentas-bancarias', operacion: 'listar_cuentas_admin_cuentas_bancarias_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/cuentas-bancarias/{cuenta_id}': { metodo: 'GET', ruta: '/admin/cuentas-bancarias/{cuenta_id}', operacion: 'ver_cuenta_panel_admin_cuentas_bancarias__cuenta_id__get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/cuentas-bancarias/{cuenta_id}/decision': { metodo: 'POST', ruta: '/admin/cuentas-bancarias/{cuenta_id}/decision', operacion: 'decidir_cuenta_admin_cuentas_bancarias__cuenta_id__decision_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'GET /admin/videollamadas': { metodo: 'GET', ruta: '/admin/videollamadas', operacion: 'ver_videollamadas_admin_videollamadas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/videollamadas/{videollamada_id}/agenda': { metodo: 'PUT', ruta: '/admin/videollamadas/{videollamada_id}/agenda', operacion: 'agendar_videollamada_admin_videollamadas__videollamada_id__agenda_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/videollamadas/{videollamada_id}/resultado': { metodo: 'POST', ruta: '/admin/videollamadas/{videollamada_id}/resultado', operacion: 'resolver_videollamada_admin_videollamadas__videollamada_id__resultado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas': { metodo: 'GET', ruta: '/rifador/rifas', operacion: 'mis_rifas_rifador_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas': { metodo: 'POST', ruta: '/rifador/rifas', operacion: 'crear_rifador_rifas_post', estado: 'listo', exitos: [201], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}', operacion: 'ver_rifador_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifador/rifas/{codigo}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}', operacion: 'descartar_rifador_rifas__codigo__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/premio': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/premio', operacion: 'premio_rifador_rifas__codigo__premio_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/numeros': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/numeros', operacion: 'numeros_rifador_rifas__codigo__numeros_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/sorteo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/sorteo', operacion: 'sorteo_rifador_rifador_rifas__codigo__sorteo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/sorteo': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/sorteo', operacion: 'sorteo_rifador_rifas__codigo__sorteo_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/evidencias': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/evidencias', operacion: 'agregar_evidencia_rifador_rifas__codigo__evidencias_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/factura/lectura': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/factura/lectura', operacion: 'leer_factura_rifador_rifas__codigo__factura_lectura_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/serial/lectura': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/serial/lectura', operacion: 'leer_serial_rifador_rifas__codigo__serial_lectura_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'DELETE /rifador/rifas/{codigo}/evidencias/{evidencia_id}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}/evidencias/{evidencia_id}', operacion: 'quitar_evidencia_rifador_rifas__codigo__evidencias__evidencia_id__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/poliza': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/poliza', operacion: 'poliza_rifador_rifas__codigo__poliza_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/compradores': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/compradores', operacion: 'compradores_de_rifa_rifador_rifas__codigo__compradores_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/resumen': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/resumen', operacion: 'resumen_rifador_rifas__codigo__resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/pago-previo': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/pago-previo', operacion: 'pago_previo_rifador_rifas__codigo__pago_previo_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/envio': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/envio', operacion: 'envio_rifador_rifas__codigo__envio_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/reenvio': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/reenvio', operacion: 'reenvio_rifador_rifas__codigo__reenvio_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/publicacion': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/publicacion', operacion: 'publicacion_rifador_rifas__codigo__publicacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/compra-minima': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/compra-minima', operacion: 'compra_minima_rifador_rifas__codigo__compra_minima_put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /simulaciones': { metodo: 'POST', ruta: '/simulaciones', operacion: 'simulacion_simulaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas': { metodo: 'GET', ruta: '/admin/rifas', operacion: 'cola_panel_admin_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/tramites': { metodo: 'GET', ruta: '/admin/tramites', operacion: 'cola_tramites_admin_tramites_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}': { metodo: 'GET', ruta: '/admin/rifas/{codigo}', operacion: 'detalle_panel_admin_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/asignacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/asignacion', operacion: 'pasar_rifa_admin_rifas__codigo__asignacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/tramites/{codigo}/asignacion': { metodo: 'POST', ruta: '/admin/tramites/{codigo}/asignacion', operacion: 'pasar_tramite_admin_tramites__codigo__asignacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/decision': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/decision', operacion: 'decision_admin_rifas__codigo__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/reapertura': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura', operacion: 'reapertura_admin_rifas__codigo__reapertura_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/reapertura/aprobacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura/aprobacion', operacion: 'reapertura_aprobacion_admin_rifas__codigo__reapertura_aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/reapertura/rechazo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reapertura/rechazo', operacion: 'reapertura_rechazo_admin_rifas__codigo__reapertura_rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/radicacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/radicacion', operacion: 'radicacion_admin_rifas__codigo__radicacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/respuesta-operador': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/respuesta-operador', operacion: 'respuesta_operador_admin_rifas__codigo__respuesta_operador_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/desistimiento': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/desistimiento', operacion: 'desistimiento_admin_rifas__codigo__desistimiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /ensayo/operador/{codigo}/respuesta': { metodo: 'POST', ruta: '/ensayo/operador/{codigo}/respuesta', operacion: 'respuesta_simulada_ensayo_operador__codigo__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/modo-premio': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/modo-premio', operacion: 'modo_premio_rifador_rifas__codigo__modo_premio_put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/gastos': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/gastos', operacion: 'gastos_rifador_rifas__codigo__gastos_put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/premios': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/premios', operacion: 'agregar_premio_rifador_rifas__codigo__premios_post', estado: 'fuera_del_plan', exitos: [201], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/premios/orden': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/premios/orden', operacion: 'ordenar_premios_rifador_rifas__codigo__premios_orden_put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/premios/{premio_id}': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/premios/{premio_id}', operacion: 'editar_premio_rifador_rifas__codigo__premios__premio_id__put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'DELETE /rifador/rifas/{codigo}/premios/{premio_id}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}/premios/{premio_id}', operacion: 'quitar_premio_rifador_rifas__codigo__premios__premio_id__delete', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/premios/{premio_id}/evidencias': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/premios/{premio_id}/evidencias', operacion: 'agregar_papel_rifador_rifas__codigo__premios__premio_id__evidencias_post', estado: 'fuera_del_plan', exitos: [201], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/premios/devolucion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/premios/devolucion', operacion: 'devolver_premios_admin_rifas__codigo__premios_devolucion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aprobacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/premios/{premio_id}/aprobacion', operacion: 'aprobar_premio_admin_rifas__codigo__premios__premio_id__aprobacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/premios/{premio_id}/aceptacion', operacion: 'aceptar_papel_admin_rifas__codigo__premios__premio_id__aceptacion_post', estado: 'fuera_del_plan', exitos: [201], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion', operacion: 'aceptar_papel_aprobacion_admin_rifas__codigo__premios__premio_id__aceptacion_aprobacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo', operacion: 'aceptar_papel_rechazo_admin_rifas__codigo__premios__premio_id__aceptacion_rechazo_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'GET /rifas': { metodo: 'GET', ruta: '/rifas', operacion: 'catalogo_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /buscar': { metodo: 'GET', ruta: '/buscar', operacion: 'buscar_buscar_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}': { metodo: 'GET', ruta: '/rifas/{codigo}', operacion: 'ficha_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/garantias': { metodo: 'GET', ruta: '/rifas/{codigo}/garantias', operacion: 'garantias_rifas__codigo__garantias_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/operador/modo': { metodo: 'GET', ruta: '/admin/operador/modo', operacion: 'modo_admin_operador_modo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/operador/tramites': { metodo: 'GET', ruta: '/admin/operador/tramites', operacion: 'tramites_admin_operador_tramites_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/cierre-ventas': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/cierre-ventas', operacion: 'cerrar_ventas_admin_rifas__codigo__cierre_ventas_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/reporte-previo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/reporte-previo', operacion: 'reenviar_reporte_admin_rifas__codigo__reporte_previo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos': { metodo: 'GET', ruta: '/admin/sorteos', operacion: 'listar_sorteos_admin_sorteos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/calendario': { metodo: 'GET', ruta: '/admin/sorteos/calendario', operacion: 'calendario_admin_sorteos_calendario_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/proximos': { metodo: 'GET', ruta: '/admin/sorteos/proximos', operacion: 'proximos_admin_sorteos_proximos_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/proximos/{codigo}': { metodo: 'GET', ruta: '/admin/sorteos/proximos/{codigo}', operacion: 'proximo_admin_sorteos_proximos__codigo__get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/fecha-sorteo': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/fecha-sorteo', operacion: 'cambiar_fecha_admin_rifas__codigo__fecha_sorteo_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/fecha-sorteo/pedido': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/fecha-sorteo/pedido', operacion: 'pedir_cambio_fecha_admin_rifas__codigo__fecha_sorteo_pedido_post', estado: 'fuera_del_plan', exitos: [201], cuerpoRequerido: true },
  'POST /admin/rifas/{codigo}/fecha-sorteo/sin-cambio': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/fecha-sorteo/sin-cambio', operacion: 'fecha_esta_bien_admin_rifas__codigo__fecha_sorteo_sin_cambio_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/lecturas/{lectura_id}': { metodo: 'GET', ruta: '/admin/sorteos/lecturas/{lectura_id}', operacion: 'copia_guardada_admin_sorteos_lecturas__lectura_id__get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/lectura': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/lectura', operacion: 'volver_a_leer_admin_sorteos__sorteo_id__lectura_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/decision': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/decision', operacion: 'decidir_admin_sorteos__sorteo_id__decision_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/lectura/descarte': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/lectura/descarte', operacion: 'descartar_lectura_admin_sorteos__sorteo_id__lectura_descarte_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sorteos/{sorteo_id}': { metodo: 'GET', ruta: '/admin/sorteos/{sorteo_id}', operacion: 'detalle_sorteo_admin_sorteos__sorteo_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/capturas': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/capturas', operacion: 'capturar_admin_sorteos__sorteo_id__capturas_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sorteos/{sorteo_id}/confirmacion': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/confirmacion', operacion: 'confirmar_admin_sorteos__sorteo_id__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sorteos/{sorteo_id}/pedidos-confirmacion': { metodo: 'POST', ruta: '/admin/sorteos/{sorteo_id}/pedidos-confirmacion', operacion: 'pedir_confirmacion_admin_sorteos__sorteo_id__pedidos_confirmacion_post', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: true },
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
  'GET /municipios/cercano': { metodo: 'GET', ruta: '/municipios/cercano', operacion: 'cercano_municipios_cercano_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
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
  'PUT /rifador/rifas/{codigo}/entrega/vivienda/{paso}': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/entrega/vivienda/{paso}', operacion: 'paso_vivienda_rifador_rifas__codigo__entrega_vivienda__paso__put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/desembolso': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/desembolso', operacion: 'desembolso_rifador_rifador_rifas__codigo__desembolso_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas': { metodo: 'GET', ruta: '/admin/entregas', operacion: 'listar_entregas_admin_entregas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas/reporte-premios': { metodo: 'GET', ruta: '/admin/entregas/reporte-premios', operacion: 'reporte_premios_admin_entregas_reporte_premios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/entregas/{codigo}': { metodo: 'GET', ruta: '/admin/entregas/{codigo}', operacion: 'detalle_entrega_admin_entregas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/entregas/{codigo}/cierre': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/cierre', operacion: 'cerrar_entrega_admin_entregas__codigo__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/correccion': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/correccion', operacion: 'corregir_entrega_admin_entregas__codigo__correccion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/incumplimiento': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/incumplimiento', operacion: 'incumplimiento_admin_entregas__codigo__incumplimiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/mensajes': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/mensajes', operacion: 'escribir_al_rifador_admin_entregas__codigo__mensajes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/prorroga': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/prorroga', operacion: 'dar_prorroga_admin_entregas__codigo__prorroga_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/pausa': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/pausa', operacion: 'pausar_admin_entregas__codigo__pausa_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/reanudacion': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/reanudacion', operacion: 'reanudar_admin_entregas__codigo__reanudacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/entregas/{codigo}/verificacion/decision': { metodo: 'POST', ruta: '/admin/entregas/{codigo}/verificacion/decision', operacion: 'decidir_verificacion_admin_entregas__codigo__verificacion_decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/rifas/{codigo}/ganador-no-vendido': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/ganador-no-vendido', operacion: 'ver_no_vendido_admin_rifas__codigo__ganador_no_vendido_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion': { metodo: 'POST', ruta: '/admin/rifas/{codigo}/ganador-no-vendido/resolucion', operacion: 'resolver_no_vendido_admin_rifas__codigo__ganador_no_vendido_resolucion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/resumen': { metodo: 'GET', ruta: '/admin/finanzas/resumen', operacion: 'resumen_admin_finanzas_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/derechos': { metodo: 'GET', ruta: '/admin/finanzas/derechos', operacion: 'listar_derechos_admin_finanzas_derechos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/derechos/{codigo}/giro': { metodo: 'POST', ruta: '/admin/finanzas/derechos/{codigo}/giro', operacion: 'registrar_giro_admin_finanzas_derechos__codigo__giro_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/finanzas/comisiones': { metodo: 'GET', ruta: '/admin/finanzas/comisiones', operacion: 'listar_comisiones_admin_finanzas_comisiones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/desembolsos': { metodo: 'GET', ruta: '/admin/finanzas/desembolsos', operacion: 'listar_desembolsos_admin_finanzas_desembolsos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/desembolsos/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/desembolsos/{codigo}', operacion: 'detalle_desembolso_admin_finanzas_desembolsos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/desembolsos/{codigo}/freno': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/freno', operacion: 'frenar_pago_solo_admin_finanzas_desembolsos__codigo__freno_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/pagos-solos': { metodo: 'GET', ruta: '/admin/finanzas/pagos-solos', operacion: 'ver_pagos_solos_admin_finanzas_pagos_solos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/pagos-solos/apagado': { metodo: 'POST', ruta: '/admin/finanzas/pagos-solos/apagado', operacion: 'apagar_pagos_solos_admin_finanzas_pagos_solos_apagado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/desembolsos/{codigo}/solicitud': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/solicitud', operacion: 'pedir_desembolso_admin_finanzas_desembolsos__codigo__solicitud_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/desembolsos/{codigo}/aprobacion': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/aprobacion', operacion: 'aprobar_desembolso_admin_finanzas_desembolsos__codigo__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/desembolsos/{codigo}/retencion': { metodo: 'POST', ruta: '/admin/finanzas/desembolsos/{codigo}/retencion', operacion: 'retener_desembolso_admin_finanzas_desembolsos__codigo__retencion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/finanzas/desembolsos/{codigo}/retencion': { metodo: 'DELETE', ruta: '/admin/finanzas/desembolsos/{codigo}/retencion', operacion: 'liberar_desembolso_admin_finanzas_desembolsos__codigo__retencion_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/cortes': { metodo: 'GET', ruta: '/admin/finanzas/cortes', operacion: 'listar_cortes_admin_finanzas_cortes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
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
  'GET /admin/finanzas/pagos-por-revisar': { metodo: 'GET', ruta: '/admin/finanzas/pagos-por-revisar', operacion: 'pagos_por_revisar_admin_finanzas_pagos_por_revisar_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/deudas-rifadores': { metodo: 'GET', ruta: '/admin/finanzas/deudas-rifadores', operacion: 'listar_deudas_admin_finanzas_deudas_rifadores_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/contracargos': { metodo: 'GET', ruta: '/admin/finanzas/contracargos', operacion: 'listar_contracargos_admin_finanzas_contracargos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/contracargos/{codigo}': { metodo: 'GET', ruta: '/admin/finanzas/contracargos/{codigo}', operacion: 'detalle_contracargo_admin_finanzas_contracargos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/contracargos/{codigo}/respuesta': { metodo: 'POST', ruta: '/admin/finanzas/contracargos/{codigo}/respuesta', operacion: 'responder_contracargo_admin_finanzas_contracargos__codigo__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/contracargos/{codigo}/aceptacion': { metodo: 'POST', ruta: '/admin/finanzas/contracargos/{codigo}/aceptacion', operacion: 'aceptar_contracargo_admin_finanzas_contracargos__codigo__aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/contracargos/{codigo}/revision': { metodo: 'POST', ruta: '/admin/finanzas/contracargos/{codigo}/revision', operacion: 'revisar_contracargo_admin_finanzas_contracargos__codigo__revision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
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
  'GET /admin/ventas/suspension': { metodo: 'GET', ruta: '/admin/ventas/suspension', operacion: 'ver_ventas_admin_ventas_suspension_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/ventas/suspension': { metodo: 'POST', ruta: '/admin/ventas/suspension', operacion: 'suspender_ventas_admin_ventas_suspension_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/ventas/suspension': { metodo: 'DELETE', ruta: '/admin/ventas/suspension', operacion: 'reanudar_ventas_admin_ventas_suspension_delete', estado: 'listo', exitos: [202], cuerpoRequerido: true },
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
  'POST /videos/vistas': { metodo: 'POST', ruta: '/videos/vistas', operacion: 'varias_vistas_videos_vistas_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /videos/{codigo}/vistas': { metodo: 'POST', ruta: '/videos/{codigo}/vistas', operacion: 'vista_videos__codigo__vistas_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /videos/{codigo}/guardado': { metodo: 'PUT', ruta: '/videos/{codigo}/guardado', operacion: 'guardar_videos__codigo__guardado_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /videos/{codigo}/guardado': { metodo: 'DELETE', ruta: '/videos/{codigo}/guardado', operacion: 'quitar_guardado_videos__codigo__guardado_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /videos/{codigo}/compartidos': { metodo: 'POST', ruta: '/videos/{codigo}/compartidos', operacion: 'compartir_videos__codigo__compartidos_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /videos/{codigo}/no-me-interesa': { metodo: 'PUT', ruta: '/videos/{codigo}/no-me-interesa', operacion: 'no_me_interesa_videos__codigo__no_me_interesa_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /videos/{codigo}/no-me-interesa': { metodo: 'DELETE', ruta: '/videos/{codigo}/no-me-interesa', operacion: 'deshacer_no_me_interesa_videos__codigo__no_me_interesa_delete', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /videos/{codigo}/por-que': { metodo: 'GET', ruta: '/videos/{codigo}/por-que', operacion: 'por_que_videos__codigo__por_que_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/guardados': { metodo: 'GET', ruta: '/cuenta/guardados', operacion: 'guardados_cuenta_guardados_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/rifas-guardadas': { metodo: 'GET', ruta: '/cuenta/rifas-guardadas', operacion: 'rifas_guardadas_cuenta_rifas_guardadas_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'PUT /rifas/{codigo}/guardada': { metodo: 'PUT', ruta: '/rifas/{codigo}/guardada', operacion: 'guardar_rifa_rifas__codigo__guardada_put', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifas/{codigo}/guardada': { metodo: 'DELETE', ruta: '/rifas/{codigo}/guardada', operacion: 'quitar_rifa_guardada_rifas__codigo__guardada_delete', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/perfil': { metodo: 'GET', ruta: '/rifadores/{codigo}/perfil', operacion: 'perfil_rifador_rifadores__codigo__perfil_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/rifas': { metodo: 'GET', ruta: '/rifadores/{codigo}/rifas', operacion: 'rifas_rifador_rifadores__codigo__rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/videos': { metodo: 'GET', ruta: '/rifadores/{codigo}/videos', operacion: 'videos_rifador_rifadores__codigo__videos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifadores/{codigo}/entregas': { metodo: 'GET', ruta: '/rifadores/{codigo}/entregas', operacion: 'entregas_rifador_rifadores__codigo__entregas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/perfil-social': { metodo: 'GET', ruta: '/cuenta/perfil-social', operacion: 'mi_perfil_cuenta_perfil_social_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /cuenta/perfil-social': { metodo: 'PATCH', ruta: '/cuenta/perfil-social', operacion: 'editar_perfil_cuenta_perfil_social_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/perfil-social/vista-publica': { metodo: 'GET', ruta: '/cuenta/perfil-social/vista-publica', operacion: 'vista_publica_cuenta_perfil_social_vista_publica_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /compradores/{alias}': { metodo: 'GET', ruta: '/compradores/{alias}', operacion: 'perfil_comprador_compradores__alias__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /perfiles/{codigo}/foto': { metodo: 'GET', ruta: '/perfiles/{codigo}/foto', operacion: 'foto_perfiles__codigo__foto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/portada': { metodo: 'GET', ruta: '/rifas/{codigo}/portada', operacion: 'portada_rifa_rifas__codigo__portada_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/fotos/{n}': { metodo: 'GET', ruta: '/rifas/{codigo}/fotos/{n}', operacion: 'foto_rifa_rifas__codigo__fotos__n__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/video': { metodo: 'GET', ruta: '/rifas/{codigo}/video', operacion: 'video_del_premio_rifas__codigo__video_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/video/portada': { metodo: 'GET', ruta: '/rifas/{codigo}/video/portada', operacion: 'portada_del_video_del_premio_rifas__codigo__video_portada_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/premios/{orden}/fotos/{n}': { metodo: 'GET', ruta: '/rifas/{codigo}/premios/{orden}/fotos/{n}', operacion: 'foto_premio_rifas__codigo__premios__orden__fotos__n__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/privacidad': { metodo: 'GET', ruta: '/cuenta/privacidad', operacion: 'ver_privacidad_cuenta_privacidad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /cuenta/privacidad': { metodo: 'PUT', ruta: '/cuenta/privacidad', operacion: 'guardar_privacidad_cuenta_privacidad_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/bloqueos': { metodo: 'GET', ruta: '/cuenta/bloqueos', operacion: 'mis_bloqueos_cuenta_bloqueos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /bloqueos/{codigo}': { metodo: 'PUT', ruta: '/bloqueos/{codigo}', operacion: 'bloquear_bloqueos__codigo__put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /bloqueos/{codigo}': { metodo: 'DELETE', ruta: '/bloqueos/{codigo}', operacion: 'desbloquear_bloqueos__codigo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /seguimientos/{codigo}': { metodo: 'PUT', ruta: '/seguimientos/{codigo}', operacion: 'seguir_seguimientos__codigo__put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /seguimientos/{codigo}': { metodo: 'DELETE', ruta: '/seguimientos/{codigo}', operacion: 'dejar_de_seguir_seguimientos__codigo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /usuarios/{codigo}/seguidores': { metodo: 'GET', ruta: '/usuarios/{codigo}/seguidores', operacion: 'seguidores_usuarios__codigo__seguidores_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /usuarios/{codigo}/seguidos': { metodo: 'GET', ruta: '/usuarios/{codigo}/seguidos', operacion: 'seguidos_usuarios__codigo__seguidos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/amigos': { metodo: 'GET', ruta: '/cuenta/amigos', operacion: 'amigos_cuenta_amigos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /comunidad': { metodo: 'GET', ruta: '/comunidad', operacion: 'ver_comunidad_comunidad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /comunidad/busqueda': { metodo: 'GET', ruta: '/comunidad/busqueda', operacion: 'buscar_comunidad_comunidad_busqueda_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/preguntas': { metodo: 'GET', ruta: '/rifas/{codigo}/preguntas', operacion: 'listar_preguntas_rifas__codigo__preguntas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/preguntas': { metodo: 'POST', ruta: '/rifas/{codigo}/preguntas', operacion: 'preguntar_rifas__codigo__preguntas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /cuenta/gustos': { metodo: 'GET', ruta: '/cuenta/gustos', operacion: 'ver_cuenta_gustos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /cuenta/gustos': { metodo: 'PATCH', ruta: '/cuenta/gustos', operacion: 'preferencias_cuenta_gustos_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /cuenta/gustos': { metodo: 'DELETE', ruta: '/cuenta/gustos', operacion: 'borrar_cuenta_gustos_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /cuenta/gustos/categorias/{categoria}': { metodo: 'PUT', ruta: '/cuenta/gustos/categorias/{categoria}', operacion: 'ajustar_cuenta_gustos_categorias__categoria__put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /cuenta/gustos/detalles/{tipo}/{codigo}': { metodo: 'DELETE', ruta: '/cuenta/gustos/detalles/{tipo}/{codigo}', operacion: 'quitar_detalle_cuenta_gustos_detalles__tipo___codigo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/gustos/propuestas/{categoria}': { metodo: 'POST', ruta: '/cuenta/gustos/propuestas/{categoria}', operacion: 'responder_propuesta_cuenta_gustos_propuestas__categoria__post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/videos/reglas': { metodo: 'GET', ruta: '/rifador/videos/reglas', operacion: 'reglas_rifador_videos_reglas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos/revision-previa': { metodo: 'POST', ruta: '/rifador/videos/revision-previa', operacion: 'revision_previa_rifador_videos_revision_previa_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/videos': { metodo: 'GET', ruta: '/rifador/videos', operacion: 'mis_videos_rifador_videos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos': { metodo: 'POST', ruta: '/rifador/videos', operacion: 'subir_rifador_videos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/videos/{codigo}': { metodo: 'GET', ruta: '/rifador/videos/{codigo}', operacion: 'detalle_rifador_videos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/videos/{codigo}/retiro': { metodo: 'POST', ruta: '/rifador/videos/{codigo}/retiro', operacion: 'retirar_rifador_videos__codigo__retiro_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/preguntas': { metodo: 'GET', ruta: '/rifador/preguntas', operacion: 'mis_preguntas_rifador_preguntas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/preguntas/{codigo}/respuesta': { metodo: 'PUT', ruta: '/rifador/preguntas/{codigo}/respuesta', operacion: 'responder_rifador_preguntas__codigo__respuesta_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/preguntas/{codigo}/ocultamiento': { metodo: 'POST', ruta: '/rifador/preguntas/{codigo}/ocultamiento', operacion: 'ocultar_rifador_preguntas__codigo__ocultamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifador/preguntas/{codigo}/ocultamiento': { metodo: 'DELETE', ruta: '/rifador/preguntas/{codigo}/ocultamiento', operacion: 'mostrar_rifador_preguntas__codigo__ocultamiento_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/personas/{codigo}/foto': { metodo: 'GET', ruta: '/admin/personas/{codigo}/foto', operacion: 'foto_persona_admin_personas__codigo__foto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/portada': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/portada', operacion: 'portada_rifa_admin_rifas__codigo__portada_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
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
  'GET /admin/descubrir': { metodo: 'GET', ruta: '/admin/descubrir', operacion: 'resumen_admin_descubrir_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/descubrir/pesos': { metodo: 'POST', ruta: '/admin/descubrir/pesos', operacion: 'pesos_admin_descubrir_pesos_post', estado: 'listo', exitos: [202], cuerpoRequerido: true },
  'POST /admin/descubrir/prueba': { metodo: 'POST', ruta: '/admin/descubrir/prueba', operacion: 'probar_admin_descubrir_prueba_post', estado: 'listo', exitos: [202], cuerpoRequerido: true },
  'POST /admin/descubrir/prueba/fin': { metodo: 'POST', ruta: '/admin/descubrir/prueba/fin', operacion: 'terminar_prueba_admin_descubrir_prueba_fin_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/descubrir/ejemplo': { metodo: 'POST', ruta: '/admin/descubrir/ejemplo', operacion: 'ejemplo_admin_descubrir_ejemplo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/videos/{codigo}/premios': { metodo: 'GET', ruta: '/admin/videos/{codigo}/premios', operacion: 'premios_del_video_admin_videos__codigo__premios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/videos/{codigo}/premios': { metodo: 'PUT', ruta: '/admin/videos/{codigo}/premios', operacion: 'corregir_premios_admin_videos__codigo__premios_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /mensajes/bandeja': { metodo: 'GET', ruta: '/mensajes/bandeja', operacion: 'bandeja_mensajes_bandeja_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /mensajes/contador': { metodo: 'GET', ruta: '/mensajes/contador', operacion: 'contador_mensajes_contador_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /mensajes/revision': { metodo: 'POST', ruta: '/mensajes/revision', operacion: 'revision_mensajes_revision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /mensajes/novedades': { metodo: 'GET', ruta: '/mensajes/novedades', operacion: 'novedades_mensajes_novedades_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /mensajes/eventos': { metodo: 'GET', ruta: '/mensajes/eventos', operacion: 'eventos_mensajes_eventos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /mensajes/adjuntos/{referencia}': { metodo: 'GET', ruta: '/mensajes/adjuntos/{referencia}', operacion: 'adjunto_mensajes_adjuntos__referencia__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /conversaciones': { metodo: 'POST', ruta: '/conversaciones', operacion: 'abrir_conversaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /conversaciones/{ident}': { metodo: 'GET', ruta: '/conversaciones/{ident}', operacion: 'detalle_conversaciones__ident__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /conversaciones/{ident}/comprador': { metodo: 'GET', ruta: '/conversaciones/{ident}/comprador', operacion: 'comprador_del_chat_conversaciones__ident__comprador_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /conversaciones/{ident}/mensajes': { metodo: 'GET', ruta: '/conversaciones/{ident}/mensajes', operacion: 'mensajes_conversaciones__ident__mensajes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /conversaciones/{ident}/mensajes': { metodo: 'POST', ruta: '/conversaciones/{ident}/mensajes', operacion: 'enviar_conversaciones__ident__mensajes_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /conversaciones/{ident}/lectura': { metodo: 'POST', ruta: '/conversaciones/{ident}/lectura', operacion: 'lectura_conversaciones__ident__lectura_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PATCH /conversaciones/{ident}/ajustes': { metodo: 'PATCH', ruta: '/conversaciones/{ident}/ajustes', operacion: 'ajustes_conversaciones__ident__ajustes_patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /mensajes/solicitudes': { metodo: 'GET', ruta: '/mensajes/solicitudes', operacion: 'solicitudes_mensaje_mensajes_solicitudes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /mensajes/solicitudes/{ident}/aceptacion': { metodo: 'POST', ruta: '/mensajes/solicitudes/{ident}/aceptacion', operacion: 'aceptar_solicitud_mensajes_solicitudes__ident__aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /mensajes/solicitudes/{ident}/rechazo': { metodo: 'POST', ruta: '/mensajes/solicitudes/{ident}/rechazo', operacion: 'rechazar_solicitud_mensajes_solicitudes__ident__rechazo_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /mensajes/solicitudes/{ident}/bloqueo': { metodo: 'POST', ruta: '/mensajes/solicitudes/{ident}/bloqueo', operacion: 'bloquear_solicitud_mensajes_solicitudes__ident__bloqueo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos': { metodo: 'GET', ruta: '/grupos', operacion: 'mis_grupos_grupos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /grupos': { metodo: 'POST', ruta: '/grupos', operacion: 'crear_grupo_grupos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /grupos/invitaciones': { metodo: 'GET', ruta: '/grupos/invitaciones', operacion: 'mis_invitaciones_grupos_invitaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/enlace/{codigo}': { metodo: 'GET', ruta: '/grupos/enlace/{codigo}', operacion: 'vista_enlace_grupos_enlace__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/publicos': { metodo: 'GET', ruta: '/grupos/publicos', operacion: 'grupos_publicos_grupos_publicos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/para-invitar': { metodo: 'GET', ruta: '/grupos/para-invitar', operacion: 'grupos_para_invitar_grupos_para_invitar_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/{ident}': { metodo: 'GET', ruta: '/grupos/{ident}', operacion: 'grupo_grupos__ident__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PATCH /grupos/{ident}': { metodo: 'PATCH', ruta: '/grupos/{ident}', operacion: 'editar_grupo_grupos__ident__patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /grupos/{ident}/miembros': { metodo: 'GET', ruta: '/grupos/{ident}/miembros', operacion: 'miembros_grupos__ident__miembros_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/{ident}/rifas': { metodo: 'GET', ruta: '/grupos/{ident}/rifas', operacion: 'rifas_compartidas_grupos__ident__rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /grupos/{ident}/rifas': { metodo: 'POST', ruta: '/grupos/{ident}/rifas', operacion: 'compartir_rifa_grupos__ident__rifas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /grupos/{ident}/invitaciones': { metodo: 'POST', ruta: '/grupos/{ident}/invitaciones', operacion: 'invitar_grupos__ident__invitaciones_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /grupos/{ident}/union': { metodo: 'POST', ruta: '/grupos/{ident}/union', operacion: 'unirse_grupos__ident__union_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /grupos/{ident}/solicitud': { metodo: 'DELETE', ruta: '/grupos/{ident}/solicitud', operacion: 'cancelar_solicitud_grupo_grupos__ident__solicitud_delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /grupos/{ident}/solicitudes': { metodo: 'GET', ruta: '/grupos/{ident}/solicitudes', operacion: 'solicitudes_grupo_grupos__ident__solicitudes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /grupos/{ident}/solicitudes/{persona}/aceptacion': { metodo: 'POST', ruta: '/grupos/{ident}/solicitudes/{persona}/aceptacion', operacion: 'aceptar_solicitud_grupo_grupos__ident__solicitudes__persona__aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /grupos/{ident}/solicitudes/{persona}/rechazo': { metodo: 'POST', ruta: '/grupos/{ident}/solicitudes/{persona}/rechazo', operacion: 'rechazar_solicitud_grupo_grupos__ident__solicitudes__persona__rechazo_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /grupos/{ident}/invitables': { metodo: 'GET', ruta: '/grupos/{ident}/invitables', operacion: 'invitables_grupos__ident__invitables_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /grupos/{ident}/foto': { metodo: 'GET', ruta: '/grupos/{ident}/foto', operacion: 'foto_grupo_grupos__ident__foto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /grupos/{ident}/cierre': { metodo: 'POST', ruta: '/grupos/{ident}/cierre', operacion: 'cerrar_grupo_grupos__ident__cierre_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /grupos/{ident}/invitacion/rechazo': { metodo: 'POST', ruta: '/grupos/{ident}/invitacion/rechazo', operacion: 'rechazar_invitacion_grupos__ident__invitacion_rechazo_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /grupos/{ident}/enlace': { metodo: 'POST', ruta: '/grupos/{ident}/enlace', operacion: 'nuevo_enlace_grupos__ident__enlace_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /grupos/{ident}/enlace': { metodo: 'DELETE', ruta: '/grupos/{ident}/enlace', operacion: 'revocar_enlace_grupos__ident__enlace_delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'PATCH /grupos/{ident}/miembros/{miembro}': { metodo: 'PATCH', ruta: '/grupos/{ident}/miembros/{miembro}', operacion: 'cambiar_rol_grupos__ident__miembros__miembro__patch', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /grupos/{ident}/miembros/{miembro}': { metodo: 'DELETE', ruta: '/grupos/{ident}/miembros/{miembro}', operacion: 'quitar_grupos__ident__miembros__miembro__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /grupos/{ident}/salida': { metodo: 'POST', ruta: '/grupos/{ident}/salida', operacion: 'salir_grupos__ident__salida_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /rifas/{codigo}/canal': { metodo: 'GET', ruta: '/rifas/{codigo}/canal', operacion: 'ver_canal_rifas__codigo__canal_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/canal/novedades': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/canal/novedades', operacion: 'publicar_novedad_rifador_rifas__codigo__canal_novedades_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'DELETE /rifador/rifas/{codigo}/canal/novedades/{mensaje_id}': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}/canal/novedades/{mensaje_id}', operacion: 'borrar_novedad_rifador_rifas__codigo__canal_novedades__mensaje_id__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /reportes/motivos': { metodo: 'GET', ruta: '/reportes/motivos', operacion: 'motivos_reporte_reportes_motivos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /reportes/estado': { metodo: 'GET', ruta: '/reportes/estado', operacion: 'estado_reporte_reportes_estado_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /reportes': { metodo: 'POST', ruta: '/reportes', operacion: 'reportar_reportes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /cuenta/sanciones': { metodo: 'GET', ruta: '/cuenta/sanciones', operacion: 'mis_sanciones_cuenta_sanciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/sanciones/{codigo}/apelacion': { metodo: 'POST', ruta: '/cuenta/sanciones/{codigo}/apelacion', operacion: 'apelar_cuenta_sanciones__codigo__apelacion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/reportes': { metodo: 'GET', ruta: '/admin/reportes', operacion: 'cola_reportes_admin_reportes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/reportes/{codigo}': { metodo: 'GET', ruta: '/admin/reportes/{codigo}', operacion: 'detalle_reporte_admin_reportes__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/reportes/{codigo}/conversacion': { metodo: 'GET', ruta: '/admin/reportes/{codigo}/conversacion', operacion: 'conversacion_reporte_admin_reportes__codigo__conversacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/reportes/{codigo}/toma': { metodo: 'POST', ruta: '/admin/reportes/{codigo}/toma', operacion: 'tomar_admin_reportes__codigo__toma_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /admin/reportes/{codigo}/toma': { metodo: 'DELETE', ruta: '/admin/reportes/{codigo}/toma', operacion: 'soltar_admin_reportes__codigo__toma_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/reportes/{codigo}/sancion': { metodo: 'POST', ruta: '/admin/reportes/{codigo}/sancion', operacion: 'sancionar_admin_reportes__codigo__sancion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/reportes/{codigo}/descarte': { metodo: 'POST', ruta: '/admin/reportes/{codigo}/descarte', operacion: 'descartar_admin_reportes__codigo__descarte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/reportes/{codigo}/reclamo': { metodo: 'POST', ruta: '/admin/reportes/{codigo}/reclamo', operacion: 'pasar_a_reclamos_admin_reportes__codigo__reclamo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sanciones': { metodo: 'GET', ruta: '/admin/sanciones', operacion: 'cola_sanciones_admin_sanciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/sanciones/{codigo}': { metodo: 'GET', ruta: '/admin/sanciones/{codigo}', operacion: 'detalle_sancion_admin_sanciones__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/sanciones/{codigo}/levantamiento': { metodo: 'POST', ruta: '/admin/sanciones/{codigo}/levantamiento', operacion: 'levantar_admin_sanciones__codigo__levantamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sanciones/{codigo}/segunda-aprobacion': { metodo: 'POST', ruta: '/admin/sanciones/{codigo}/segunda-aprobacion', operacion: 'segunda_aprobacion_admin_sanciones__codigo__segunda_aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/sanciones/{codigo}/rechazo': { metodo: 'POST', ruta: '/admin/sanciones/{codigo}/rechazo', operacion: 'rechazo_admin_sanciones__codigo__rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/apelaciones/{codigo}/confirmacion': { metodo: 'POST', ruta: '/admin/apelaciones/{codigo}/confirmacion', operacion: 'confirmar_apelacion_admin_apelaciones__codigo__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/apelaciones/{codigo}/levantamiento': { metodo: 'POST', ruta: '/admin/apelaciones/{codigo}/levantamiento', operacion: 'levantar_apelacion_admin_apelaciones__codigo__levantamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/apelaciones/{codigo}/cambio': { metodo: 'POST', ruta: '/admin/apelaciones/{codigo}/cambio', operacion: 'cambiar_apelacion_admin_apelaciones__codigo__cambio_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/fotos': { metodo: 'GET', ruta: '/admin/fotos', operacion: 'cola_fotos_admin_fotos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/fotos/{codigo}/decision': { metodo: 'POST', ruta: '/admin/fotos/{codigo}/decision', operacion: 'decidir_foto_admin_fotos__codigo__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /asistente/presentacion': { metodo: 'GET', ruta: '/asistente/presentacion', operacion: 'presentacion_asistente_presentacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /asistente/conversaciones': { metodo: 'GET', ruta: '/asistente/conversaciones', operacion: 'listar_conversaciones_asistente_conversaciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /asistente/conversaciones': { metodo: 'POST', ruta: '/asistente/conversaciones', operacion: 'crear_conversacion_asistente_conversaciones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /asistente/conversaciones/{conversacion_id}': { metodo: 'GET', ruta: '/asistente/conversaciones/{conversacion_id}', operacion: 'ver_conversacion_asistente_conversaciones__conversacion_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /asistente/conversaciones/{conversacion_id}': { metodo: 'DELETE', ruta: '/asistente/conversaciones/{conversacion_id}', operacion: 'borrar_conversacion_asistente_conversaciones__conversacion_id__delete', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'POST /asistente/conversaciones/{conversacion_id}/mensajes': { metodo: 'POST', ruta: '/asistente/conversaciones/{conversacion_id}/mensajes', operacion: 'preguntar_asistente_conversaciones__conversacion_id__mensajes_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /asistente/mensajes/{mensaje_id}/reporte': { metodo: 'POST', ruta: '/asistente/mensajes/{mensaje_id}/reporte', operacion: 'reportar_mensaje_asistente_mensajes__mensaje_id__reporte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /asistente/mensajes/{mensaje_id}/valoracion': { metodo: 'POST', ruta: '/asistente/mensajes/{mensaje_id}/valoracion', operacion: 'valorar_asistente_mensajes__mensaje_id__valoracion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /asistente/pausa': { metodo: 'POST', ruta: '/asistente/pausa', operacion: 'pausar_asistente_pausa_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /asistente/acciones/{accion_id}': { metodo: 'GET', ruta: '/asistente/acciones/{accion_id}', operacion: 'ver_accion_asistente_acciones__accion_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /asistente/acciones/{accion_id}/confirmacion': { metodo: 'POST', ruta: '/asistente/acciones/{accion_id}/confirmacion', operacion: 'confirmar_asistente_acciones__accion_id__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /asistente/acciones/{accion_id}/cancelacion': { metodo: 'POST', ruta: '/asistente/acciones/{accion_id}/cancelacion', operacion: 'cancelar_asistente_acciones__accion_id__cancelacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /asistente/acciones/{accion_id}/deshacer': { metodo: 'POST', ruta: '/asistente/acciones/{accion_id}/deshacer', operacion: 'deshacer_asistente_acciones__accion_id__deshacer_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /asistente/sugerencias-respuesta': { metodo: 'POST', ruta: '/asistente/sugerencias-respuesta', operacion: 'sugerencias_asistente_sugerencias_respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /asistente/preguntas/{codigo}/sugerencia': { metodo: 'POST', ruta: '/asistente/preguntas/{codigo}/sugerencia', operacion: 'sugerencia_pregunta_asistente_preguntas__codigo__sugerencia_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /asistente/respuestas-automaticas/reporte': { metodo: 'POST', ruta: '/asistente/respuestas-automaticas/reporte', operacion: 'reportar_automatica_asistente_respuestas_automaticas_reporte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/respuestas-automaticas': { metodo: 'GET', ruta: '/rifador/respuestas-automaticas', operacion: 'mis_automaticas_rifador_respuestas_automaticas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/respuestas-automaticas/registro': { metodo: 'GET', ruta: '/rifador/respuestas-automaticas/registro', operacion: 'registro_de_todas_rifador_respuestas_automaticas_registro_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/respuestas-automaticas': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/respuestas-automaticas', operacion: 'ver_automaticas_rifador_rifas__codigo__respuestas_automaticas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/respuestas-automaticas': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/respuestas-automaticas', operacion: 'guardar_automaticas_rifador_rifas__codigo__respuestas_automaticas_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/respuestas-automaticas/registro': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/respuestas-automaticas/registro', operacion: 'registro_automaticas_rifador_rifas__codigo__respuestas_automaticas_registro_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /ensayo/asistente/mensaje-comprador': { metodo: 'POST', ruta: '/ensayo/asistente/mensaje-comprador', operacion: 'ensayo_mensaje_comprador_ensayo_asistente_mensaje_comprador_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/asistente/casos': { metodo: 'GET', ruta: '/admin/asistente/casos', operacion: 'casos_admin_asistente_casos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/asistente/casos/{codigo}': { metodo: 'GET', ruta: '/admin/asistente/casos/{codigo}', operacion: 'caso_admin_asistente_casos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/asistente/casos/{codigo}/toma': { metodo: 'POST', ruta: '/admin/asistente/casos/{codigo}/toma', operacion: 'tomar_admin_asistente_casos__codigo__toma_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/asistente/casos/{codigo}/correccion': { metodo: 'POST', ruta: '/admin/asistente/casos/{codigo}/correccion', operacion: 'corregir_admin_asistente_casos__codigo__correccion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/asistente/casos/{codigo}/escalamiento': { metodo: 'POST', ruta: '/admin/asistente/casos/{codigo}/escalamiento', operacion: 'escalar_admin_asistente_casos__codigo__escalamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/asistente/casos/{codigo}/cierre': { metodo: 'POST', ruta: '/admin/asistente/casos/{codigo}/cierre', operacion: 'cerrar_admin_asistente_casos__codigo__cierre_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/asistente/consumo': { metodo: 'GET', ruta: '/admin/asistente/consumo', operacion: 'consumo_admin_asistente_consumo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/asistente/consumo/{usuario_id}/limite': { metodo: 'PUT', ruta: '/admin/asistente/consumo/{usuario_id}/limite', operacion: 'cambiar_limite_admin_asistente_consumo__usuario_id__limite_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/asistente/riesgo/rifas': { metodo: 'GET', ruta: '/admin/asistente/riesgo/rifas', operacion: 'riesgo_lote_admin_asistente_riesgo_rifas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/asistente/riesgo/rifas/{codigo}': { metodo: 'GET', ruta: '/admin/asistente/riesgo/rifas/{codigo}', operacion: 'riesgo_rifa_admin_asistente_riesgo_rifas__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/asistente/riesgo/contenido': { metodo: 'POST', ruta: '/admin/asistente/riesgo/contenido', operacion: 'riesgo_contenido_admin_asistente_riesgo_contenido_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /pagos/{referencia}/documentos': { metodo: 'GET', ruta: '/pagos/{referencia}/documentos', operacion: 'documentos_pago_pagos__referencia__documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}/comprobante.pdf': { metodo: 'GET', ruta: '/pagos/{referencia}/comprobante.pdf', operacion: 'comprobante_compra_pagos__referencia__comprobante_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}/boletos.pdf': { metodo: 'GET', ruta: '/pagos/{referencia}/boletos.pdf', operacion: 'boletos_compra_pagos__referencia__boletos_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /pagos/{referencia}/devolucion.pdf': { metodo: 'GET', ruta: '/pagos/{referencia}/devolucion.pdf', operacion: 'devolucion_pagos__referencia__devolucion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios/{boleto_id}/documentos': { metodo: 'GET', ruta: '/premios/{boleto_id}/documentos', operacion: 'documentos_premio_premios__boleto_id__documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios/{boleto_id}/acta.pdf': { metodo: 'GET', ruta: '/premios/{boleto_id}/acta.pdf', operacion: 'acta_entrega_premios__boleto_id__acta_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios/{boleto_id}/declaracion.pdf': { metodo: 'GET', ruta: '/premios/{boleto_id}/declaracion.pdf', operacion: 'declaracion_premios__boleto_id__declaracion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/reclamos/{numero}/respuesta.pdf': { metodo: 'GET', ruta: '/cuenta/reclamos/{numero}/respuesta.pdf', operacion: 'respuesta_reclamo_cuenta_reclamos__numero__respuesta_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/autorizaciones.pdf': { metodo: 'GET', ruta: '/cuenta/autorizaciones.pdf', operacion: 'autorizaciones_cuenta_autorizaciones_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/documentos': { metodo: 'GET', ruta: '/rifas/{codigo}/documentos', operacion: 'documentos_rifa_rifas__codigo__documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/reglamento.pdf': { metodo: 'GET', ruta: '/rifas/{codigo}/reglamento.pdf', operacion: 'reglamento_publico_rifas__codigo__reglamento_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/acta-resultado.pdf': { metodo: 'GET', ruta: '/rifas/{codigo}/acta-resultado.pdf', operacion: 'acta_resultado_rifas__codigo__acta_resultado_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /legales/{cual}.pdf': { metodo: 'GET', ruta: '/legales/{cual}.pdf', operacion: 'legal_legales__cual__pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/documentos': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/documentos', operacion: 'documentos_rifador_rifador_rifas__codigo__documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/reglamento.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/reglamento.pdf', operacion: 'reglamento_rifador_rifador_rifas__codigo__reglamento_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/afiche.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/afiche.pdf', operacion: 'afiche_rifador_rifas__codigo__afiche_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/numeros-disponibles.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/numeros-disponibles.pdf', operacion: 'numeros_disponibles_rifador_rifas__codigo__numeros_disponibles_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/comprobante-publicacion.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/comprobante-publicacion.pdf', operacion: 'comprobante_publicacion_rifador_rifas__codigo__comprobante_publicacion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/reporte-ventas.{formato}': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/reporte-ventas.{formato}', operacion: 'reporte_ventas_rifador_rifas__codigo__reporte_ventas__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/reporte-previo.{formato}': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/reporte-previo.{formato}', operacion: 'reporte_previo_rifador_rifas__codigo__reporte_previo__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/liquidacion.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/liquidacion.pdf', operacion: 'liquidacion_rifador_rifas__codigo__liquidacion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/acta-entrega.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/acta-entrega.pdf', operacion: 'acta_entrega_rifador_rifador_rifas__codigo__acta_entrega_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/transferencia.pdf': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/transferencia.pdf', operacion: 'transferencia_rifador_rifas__codigo__transferencia_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/extracto': { metodo: 'GET', ruta: '/rifador/extracto', operacion: 'extracto_datos_rifador_extracto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/extracto.{formato}': { metodo: 'GET', ruta: '/rifador/extracto.{formato}', operacion: 'extracto_rifador_extracto__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/soporte/{numero}/respuesta.pdf': { metodo: 'GET', ruta: '/rifador/soporte/{numero}/respuesta.pdf', operacion: 'respuesta_soporte_rifador_soporte__numero__respuesta_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/documentos': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/documentos', operacion: 'documentos_panel_admin_rifas__codigo__documentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/solicitud-autorizacion.pdf': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/solicitud-autorizacion.pdf', operacion: 'solicitud_admin_rifas__codigo__solicitud_autorizacion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/derechos.pdf': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/derechos.pdf', operacion: 'derechos_admin_rifas__codigo__derechos_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/reporte-previo-autoridad.{formato}': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/reporte-previo-autoridad.{formato}', operacion: 'reporte_previo_autoridad_admin_rifas__codigo__reporte_previo_autoridad__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/acta-entrega.pdf': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/acta-entrega.pdf', operacion: 'acta_entrega_panel_admin_rifas__codigo__acta_entrega_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/rifas/{codigo}/declaracion.pdf': { metodo: 'GET', ruta: '/admin/rifas/{codigo}/declaracion.pdf', operacion: 'declaracion_panel_admin_rifas__codigo__declaracion_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/corte.{formato}': { metodo: 'GET', ruta: '/admin/finanzas/corte.{formato}', operacion: 'corte_pasarela_admin_finanzas_corte__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/derechos.{formato}': { metodo: 'GET', ruta: '/admin/finanzas/derechos.{formato}', operacion: 'reporte_derechos_admin_finanzas_derechos__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/comisiones.{formato}': { metodo: 'GET', ruta: '/admin/finanzas/comisiones.{formato}', operacion: 'reporte_comisiones_admin_finanzas_comisiones__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/compradores.{formato}': { metodo: 'GET', ruta: '/admin/finanzas/compradores.{formato}', operacion: 'reporte_compradores_admin_finanzas_compradores__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/conciliacion/{codigo}/partidas.{formato}': { metodo: 'GET', ruta: '/admin/finanzas/conciliacion/{codigo}/partidas.{formato}', operacion: 'partidas_admin_finanzas_conciliacion__codigo__partidas__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/aprobaciones/{ident}/acta.pdf': { metodo: 'GET', ruta: '/admin/aprobaciones/{ident}/acta.pdf', operacion: 'acta_control_admin_aprobaciones__ident__acta_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/prueba-sorteo.{formato}': { metodo: 'GET', ruta: '/rifas/{codigo}/prueba-sorteo.{formato}', operacion: 'prueba_sorteo_rifas__codigo__prueba_sorteo__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}/prueba-sello.pdf': { metodo: 'GET', ruta: '/boletos/{boleto_id}/prueba-sello.pdf', operacion: 'prueba_sello_boletos__boleto_id__prueba_sello_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /respaldos/{codigo}/documento.pdf': { metodo: 'GET', ruta: '/respaldos/{codigo}/documento.pdf', operacion: 'respaldo_respaldos__codigo__documento_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/respaldos/reporte.{formato}': { metodo: 'GET', ruta: '/admin/respaldos/reporte.{formato}', operacion: 'reporte_respaldos_admin_respaldos_reporte__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /regalos/{codigo}/documento.pdf': { metodo: 'GET', ruta: '/regalos/{codigo}/documento.pdf', operacion: 'prueba_regalo_regalos__codigo__documento_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/control/constancia.pdf': { metodo: 'GET', ruta: '/cuenta/control/constancia.pdf', operacion: 'constancia_cuenta_control_constancia_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/autoexclusiones/{codigo}/constancia.pdf': { metodo: 'GET', ruta: '/admin/juego/autoexclusiones/{codigo}/constancia.pdf', operacion: 'constancia_panel_admin_juego_autoexclusiones__codigo__constancia_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/informe.{formato}': { metodo: 'GET', ruta: '/admin/juego/informe.{formato}', operacion: 'informe_juego_admin_juego_informe__formato__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /verificador/{codigo}/sello': { metodo: 'GET', ruta: '/verificador/{codigo}/sello', operacion: 'verificar_codigo_verificador__codigo__sello_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /verificador/pdf': { metodo: 'POST', ruta: '/verificador/pdf', operacion: 'verificar_pdf_verificador_pdf_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /verificador/reportes': { metodo: 'POST', ruta: '/verificador/reportes', operacion: 'reportar_verificador_reportes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /verificador/{codigo}/datos.json': { metodo: 'GET', ruta: '/verificador/{codigo}/datos.json', operacion: 'datos_boleto_verificador__codigo__datos_json_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /verificador/{codigo}/prueba.ots': { metodo: 'GET', ruta: '/verificador/{codigo}/prueba.ots', operacion: 'ots_boleto_verificador__codigo__prueba_ots_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/sorteo-en-vivo': { metodo: 'GET', ruta: '/rifas/{codigo}/sorteo-en-vivo', operacion: 'pagina_sorteo_rifas__codigo__sorteo_en_vivo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifas/{codigo}/sorteo-en-vivo/presencia': { metodo: 'POST', ruta: '/rifas/{codigo}/sorteo-en-vivo/presencia', operacion: 'presente_rifas__codigo__sorteo_en_vivo_presencia_post', estado: 'listo', exitos: [204], cuerpoRequerido: true },
  'POST /transmisiones/avisos/mux': { metodo: 'POST', ruta: '/transmisiones/avisos/mux', operacion: 'aviso_mux_transmisiones_avisos_mux_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifas/{codigo}/prueba-sorteo': { metodo: 'GET', ruta: '/rifas/{codigo}/prueba-sorteo', operacion: 'prueba_sorteo_rifas__codigo__prueba_sorteo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/lista-vendidos': { metodo: 'GET', ruta: '/rifas/{codigo}/lista-vendidos', operacion: 'lista_vendidos_rifas__codigo__lista_vendidos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/lista-vendidos.json': { metodo: 'GET', ruta: '/rifas/{codigo}/lista-vendidos.json', operacion: 'lista_vendidos_json_rifas__codigo__lista_vendidos_json_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}/sello': { metodo: 'GET', ruta: '/boletos/{boleto_id}/sello', operacion: 'sello_boleto_boletos__boleto_id__sello_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}/comprobante.pdf': { metodo: 'GET', ruta: '/boletos/{boleto_id}/comprobante.pdf', operacion: 'pdf_boleto_boletos__boleto_id__comprobante_pdf_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /boletos/{boleto_id}/sello/prueba.ots': { metodo: 'GET', ruta: '/boletos/{boleto_id}/sello/prueba.ots', operacion: 'ots_mio_boletos__boleto_id__sello_prueba_ots_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/tipo-sorteo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/tipo-sorteo', operacion: 'tipo_sorteo_rifador_rifas__codigo__tipo_sorteo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/tipo-sorteo': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/tipo-sorteo', operacion: 'fijar_tipo_rifador_rifas__codigo__tipo_sorteo_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/dia-sorteo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/dia-sorteo', operacion: 'dia_sorteo_rifador_rifas__codigo__dia_sorteo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/reprogramaciones': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/reprogramaciones', operacion: 'pedir_reprogramacion_rifador_rifas__codigo__reprogramaciones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/sellos': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/sellos', operacion: 'sellos_rifador_rifas__codigo__sellos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/sellos.csv': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/sellos.csv', operacion: 'sellos_csv_rifador_rifas__codigo__sellos_csv_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/sorteos': { metodo: 'GET', ruta: '/admin/transparencia/sorteos', operacion: 'lista_sorteos_admin_transparencia_sorteos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/avisos-autoridad': { metodo: 'GET', ruta: '/admin/transparencia/avisos-autoridad', operacion: 'avisos_autoridad_admin_transparencia_avisos_autoridad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/sorteos/{codigo}': { metodo: 'GET', ruta: '/admin/transparencia/sorteos/{codigo}', operacion: 'ver_sorteo_admin_transparencia_sorteos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/sorteos/{codigo}/armado': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/armado', operacion: 'armar_admin_transparencia_sorteos__codigo__armado_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/sorteos/{codigo}/confirmacion': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/confirmacion', operacion: 'confirmar_admin_transparencia_sorteos__codigo__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/sorteos/{codigo}/decisiones': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/decisiones', operacion: 'proponer_admin_transparencia_sorteos__codigo__decisiones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion', operacion: 'aprobar_decision_admin_transparencia_sorteos__codigo__decisiones__decision_id__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo', operacion: 'rechazar_decision_admin_transparencia_sorteos__codigo__decisiones__decision_id__rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/sorteos/{codigo}/acta/firmas': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/acta/firmas', operacion: 'firmar_acta_admin_transparencia_sorteos__codigo__acta_firmas_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/transparencia/sorteos/{codigo}/reprogramaciones': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/reprogramaciones', operacion: 'registrar_reprogramacion_admin_transparencia_sorteos__codigo__reprogramaciones_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion': { metodo: 'POST', ruta: '/admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion', operacion: 'aprobar_reprogramacion_admin_transparencia_sorteos__codigo__reprogramaciones__reprogramacion_id__aprobacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/transmisiones/{codigo}': { metodo: 'GET', ruta: '/admin/transparencia/transmisiones/{codigo}', operacion: 'ver_transmision_admin_transparencia_transmisiones__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/transparencia/transmisiones/{codigo}/prueba': { metodo: 'PUT', ruta: '/admin/transparencia/transmisiones/{codigo}/prueba', operacion: 'guardar_prueba_admin_transparencia_transmisiones__codigo__prueba_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/transparencia/transmisiones/{codigo}/senales': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/senales', operacion: 'crear_senales_admin_transparencia_transmisiones__codigo__senales_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/transmisiones/{codigo}/claves': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/claves', operacion: 'ver_claves_admin_transparencia_transmisiones__codigo__claves_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/transmisiones/{codigo}/inicio': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/inicio', operacion: 'iniciar_admin_transparencia_transmisiones__codigo__inicio_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/transmisiones/{codigo}/senal': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/senal', operacion: 'cambiar_senal_admin_transparencia_transmisiones__codigo__senal_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/transparencia/transmisiones/{codigo}/aviso': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/aviso', operacion: 'aviso_admin_transparencia_transmisiones__codigo__aviso_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/transparencia/transmisiones/{codigo}/fin': { metodo: 'POST', ruta: '/admin/transparencia/transmisiones/{codigo}/fin', operacion: 'finalizar_admin_transparencia_transmisiones__codigo__fin_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/lotes': { metodo: 'GET', ruta: '/admin/transparencia/lotes', operacion: 'lotes_admin_transparencia_lotes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/lotes/{codigo}': { metodo: 'GET', ruta: '/admin/transparencia/lotes/{codigo}', operacion: 'lote_admin_transparencia_lotes__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/lotes/{codigo}/reintento': { metodo: 'POST', ruta: '/admin/transparencia/lotes/{codigo}/reintento', operacion: 'reintentar_admin_transparencia_lotes__codigo__reintento_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/lotes/{codigo}/revision': { metodo: 'POST', ruta: '/admin/transparencia/lotes/{codigo}/revision', operacion: 'revision_lote_admin_transparencia_lotes__codigo__revision_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/sorteos/{codigo}/comprobacion': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/sorteos/{codigo}/comprobacion', operacion: 'comprobar_sorteo_admin_transparencia_autoridad_sorteos__codigo__comprobacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/boletos': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/boletos', operacion: 'boletos_sellados_admin_transparencia_autoridad_boletos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/boletos/{codigo}': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/boletos/{codigo}', operacion: 'boleto_sellado_admin_transparencia_autoridad_boletos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/boletos-blockchain.csv': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/boletos-blockchain.csv', operacion: 'exportar_15_2_11_admin_transparencia_autoridad_boletos_blockchain_csv_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/transmisiones': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/transmisiones', operacion: 'transmisiones_admin_transparencia_autoridad_transmisiones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/transparencia/autoridad/transmisiones/{codigo}': { metodo: 'GET', ruta: '/admin/transparencia/autoridad/transmisiones/{codigo}', operacion: 'reporte_transmision_admin_transparencia_autoridad_transmisiones__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/transparencia/ensayo/simular': { metodo: 'POST', ruta: '/admin/transparencia/ensayo/simular', operacion: 'simular_admin_transparencia_ensayo_simular_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /avisos/navegador': { metodo: 'GET', ruta: '/avisos/navegador', operacion: 'llave_del_navegador_avisos_navegador_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'GET /avisos': { metodo: 'GET', ruta: '/avisos', operacion: 'listar_avisos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /avisos/no-leidos': { metodo: 'GET', ruta: '/avisos/no-leidos', operacion: 'contar_avisos_no_leidos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /avisos/lectura': { metodo: 'POST', ruta: '/avisos/lectura', operacion: 'leer_todos_avisos_lectura_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /avisos/{aviso_id}/lectura': { metodo: 'POST', ruta: '/avisos/{aviso_id}/lectura', operacion: 'leer_avisos__aviso_id__lectura_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /avisos/correo/ses': { metodo: 'POST', ruta: '/avisos/correo/ses', operacion: 'rebote_de_correo_avisos_correo_ses_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/avisos/correos-bloqueados/liberacion': { metodo: 'POST', ruta: '/admin/avisos/correos-bloqueados/liberacion', operacion: 'liberar_correo_admin_avisos_correos_bloqueados_liberacion_post', estado: 'listo', exitos: [204], cuerpoRequerido: true },
  'GET /rifas/{codigo}/recordatorio': { metodo: 'GET', ruta: '/rifas/{codigo}/recordatorio', operacion: 'ver_recordatorio_rifas__codigo__recordatorio_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifas/{codigo}/recordatorio': { metodo: 'PUT', ruta: '/rifas/{codigo}/recordatorio', operacion: 'activar_recordatorio_rifas__codigo__recordatorio_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifas/{codigo}/recordatorio': { metodo: 'DELETE', ruta: '/rifas/{codigo}/recordatorio', operacion: 'quitar_recordatorio_rifas__codigo__recordatorio_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/avisos/sorteo-aleatorio': { metodo: 'PUT', ruta: '/rifador/avisos/sorteo-aleatorio', operacion: 'pedir_aviso_sorteo_aleatorio_rifador_avisos_sorteo_aleatorio_put', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /respaldos/{codigo}': { metodo: 'GET', ruta: '/respaldos/{codigo}', operacion: 'verificar_respaldos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /premios/{boleto_id}/respaldo': { metodo: 'GET', ruta: '/premios/{boleto_id}/respaldo', operacion: 'ver_mi_caso_premios__boleto_id__respaldo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /premios/{boleto_id}/respaldo': { metodo: 'POST', ruta: '/premios/{boleto_id}/respaldo', operacion: 'pedir_respaldo_premios__boleto_id__respaldo_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/respaldo/respuesta': { metodo: 'POST', ruta: '/premios/{boleto_id}/respaldo/respuesta', operacion: 'responder_premios__boleto_id__respaldo_respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /premios/{boleto_id}/respaldo/recibido': { metodo: 'POST', ruta: '/premios/{boleto_id}/respaldo/recibido', operacion: 'recibido_premios__boleto_id__respaldo_recibido_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/respaldo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/respaldo', operacion: 'ver_mi_respaldo_rifador_rifas__codigo__respaldo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/respaldo/codigo': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/respaldo/codigo', operacion: 'codigo_de_firma_rifador_rifas__codigo__respaldo_codigo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/respaldo/firma': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/respaldo/firma', operacion: 'firmar_rifador_rifas__codigo__respaldo_firma_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/respaldo/poliza': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/respaldo/poliza', operacion: 'poliza_rifador_rifas__codigo__respaldo_poliza_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/respaldo/tope': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/respaldo/tope', operacion: 'hablar_rifador_rifas__codigo__respaldo_tope_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/respaldos': { metodo: 'GET', ruta: '/admin/respaldos', operacion: 'listar_admin_respaldos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/respaldos/fondo': { metodo: 'GET', ruta: '/admin/respaldos/fondo', operacion: 'ver_fondo_admin_respaldos_fondo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/respaldos/fondo/aportes': { metodo: 'POST', ruta: '/admin/respaldos/fondo/aportes', operacion: 'aportar_admin_respaldos_fondo_aportes_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/respaldos/casos/{caso}': { metodo: 'GET', ruta: '/admin/respaldos/casos/{caso}', operacion: 'ver_caso_admin_respaldos_casos__caso__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/respaldos/casos/{caso}/llamadas': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/llamadas', operacion: 'llamar_admin_respaldos_casos__caso__llamadas_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/respaldos/casos/{caso}/rifador-entrego': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/rifador-entrego', operacion: 'ya_entrego_admin_respaldos_casos__caso__rifador_entrego_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/respaldos/casos/{caso}/cotizacion': { metodo: 'PUT', ruta: '/admin/respaldos/casos/{caso}/cotizacion', operacion: 'cotizar_admin_respaldos_casos__caso__cotizacion_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/casos/{caso}/compra': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/compra', operacion: 'comprar_admin_respaldos_casos__caso__compra_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/casos/{caso}/compra/rechazo': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/compra/rechazo', operacion: 'rechazar_admin_respaldos_casos__caso__compra_rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /admin/respaldos/casos/{caso}/cita': { metodo: 'PUT', ruta: '/admin/respaldos/casos/{caso}/cita', operacion: 'agendar_admin_respaldos_casos__caso__cita_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/casos/{caso}/entrega': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/entrega', operacion: 'entregar_admin_respaldos_casos__caso__entrega_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/casos/{caso}/cobros': { metodo: 'POST', ruta: '/admin/respaldos/casos/{caso}/cobros', operacion: 'cobrar_admin_respaldos_casos__caso__cobros_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/respaldos/{codigo}': { metodo: 'GET', ruta: '/admin/respaldos/{codigo}', operacion: 'ver_admin_respaldos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/respaldos/{codigo}/tope': { metodo: 'POST', ruta: '/admin/respaldos/{codigo}/tope', operacion: 'tope_admin_respaldos__codigo__tope_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/respaldos/{codigo}/tope/rechazo': { metodo: 'POST', ruta: '/admin/respaldos/{codigo}/tope/rechazo', operacion: 'sin_tope_admin_respaldos__codigo__tope_rechazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/{codigo}/poliza': { metodo: 'POST', ruta: '/admin/respaldos/{codigo}/poliza', operacion: 'revisar_admin_respaldos__codigo__poliza_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/respaldos/{codigo}/anulacion': { metodo: 'POST', ruta: '/admin/respaldos/{codigo}/anulacion', operacion: 'anular_admin_respaldos__codigo__anulacion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /pagos/{referencia}/transferencia': { metodo: 'GET', ruta: '/pagos/{referencia}/transferencia', operacion: 'ver_transferencia_pagos__referencia__transferencia_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /pagos/{referencia}/transferencia/aviso': { metodo: 'POST', ruta: '/pagos/{referencia}/transferencia/aviso', operacion: 'ya_transferi_pagos__referencia__transferencia_aviso_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /pagos/{referencia}/transferencia/devolucion': { metodo: 'POST', ruta: '/pagos/{referencia}/transferencia/devolucion', operacion: 'pedir_devolucion_pagos__referencia__transferencia_devolucion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/resumen': { metodo: 'GET', ruta: '/admin/finanzas/breb/resumen', operacion: 'ver_resumen_admin_finanzas_breb_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/breb/transferencias/buscar': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/buscar', operacion: 'buscar_admin_finanzas_breb_transferencias_buscar_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/transferencias/{transferencia_id}': { metodo: 'GET', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}', operacion: 'ver_una_admin_finanzas_breb_transferencias__transferencia_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/unir': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}/unir', operacion: 'unir_admin_finanzas_breb_transferencias__transferencia_id__unir_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/devolver': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}/devolver', operacion: 'devolver_admin_finanzas_breb_transferencias__transferencia_id__devolver_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/descartar': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}/descartar', operacion: 'descartar_admin_finanzas_breb_transferencias__transferencia_id__descartar_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/caso': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}/caso', operacion: 'abrir_caso_admin_finanzas_breb_transferencias__transferencia_id__caso_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/transferencias/{transferencia_id}/encontrada': { metodo: 'POST', ruta: '/admin/finanzas/breb/transferencias/{transferencia_id}/encontrada', operacion: 'ya_la_encontre_admin_finanzas_breb_transferencias__transferencia_id__encontrada_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/por-aprobar': { metodo: 'GET', ruta: '/admin/finanzas/breb/por-aprobar', operacion: 'ver_por_aprobar_admin_finanzas_breb_por_aprobar_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/breb/por-transferir': { metodo: 'GET', ruta: '/admin/finanzas/breb/por-transferir', operacion: 'ver_por_transferir_admin_finanzas_breb_por_transferir_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/breb/extracto': { metodo: 'GET', ruta: '/admin/finanzas/breb/extracto', operacion: 'ver_noches_admin_finanzas_breb_extracto_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/breb/extracto': { metodo: 'POST', ruta: '/admin/finanzas/breb/extracto', operacion: 'subir_extracto_admin_finanzas_breb_extracto_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/extracto/{dia}': { metodo: 'GET', ruta: '/admin/finanzas/breb/extracto/{dia}', operacion: 'ver_noche_admin_finanzas_breb_extracto__dia__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/finanzas/breb/correos': { metodo: 'GET', ruta: '/admin/finanzas/breb/correos', operacion: 'ver_correos_admin_finanzas_breb_correos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/breb/correos': { metodo: 'POST', ruta: '/admin/finanzas/breb/correos', operacion: 'conectar_correo_admin_finanzas_breb_correos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/correos/{correo_id}': { metodo: 'GET', ruta: '/admin/finanzas/breb/correos/{correo_id}', operacion: 'ver_correo_admin_finanzas_breb_correos__correo_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/finanzas/breb/correos/{correo_id}/aprobacion': { metodo: 'POST', ruta: '/admin/finanzas/breb/correos/{correo_id}/aprobacion', operacion: 'aprobar_correo_admin_finanzas_breb_correos__correo_id__aprobacion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/correos/{correo_id}/desconectar': { metodo: 'POST', ruta: '/admin/finanzas/breb/correos/{correo_id}/desconectar', operacion: 'desconectar_correo_admin_finanzas_breb_correos__correo_id__desconectar_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/finanzas/breb/ajustes': { metodo: 'GET', ruta: '/admin/finanzas/breb/ajustes', operacion: 'ver_ajustes_admin_finanzas_breb_ajustes_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /admin/finanzas/breb/ajustes': { metodo: 'PUT', ruta: '/admin/finanzas/breb/ajustes', operacion: 'guardar_ajustes_admin_finanzas_breb_ajustes_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/llave/qr': { metodo: 'POST', ruta: '/admin/finanzas/breb/llave/qr', operacion: 'leer_qr_admin_finanzas_breb_llave_qr_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/finanzas/breb/llave': { metodo: 'POST', ruta: '/admin/finanzas/breb/llave', operacion: 'cambiar_llave_admin_finanzas_breb_llave_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /regalos/{codigo}/prueba': { metodo: 'GET', ruta: '/regalos/{codigo}/prueba', operacion: 'ver_prueba_regalos__codigo__prueba_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /regalos/{codigo}/lista.json': { metodo: 'GET', ruta: '/regalos/{codigo}/lista.json', operacion: 'bajar_lista_regalos__codigo__lista_json_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /regalos': { metodo: 'GET', ruta: '/regalos', operacion: 'mis_regalos_regalos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifas/{codigo}/regalos': { metodo: 'GET', ruta: '/rifas/{codigo}/regalos', operacion: 'regalos_de_rifa_rifas__codigo__regalos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /regalos/{codigo}': { metodo: 'GET', ruta: '/regalos/{codigo}', operacion: 'ver_regalo_regalos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /regalos/{codigo}/datos': { metodo: 'PUT', ruta: '/regalos/{codigo}/datos', operacion: 'dejar_datos_regalos__codigo__datos_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /regalos/{codigo}/confirmacion': { metodo: 'POST', ruta: '/regalos/{codigo}/confirmacion', operacion: 'confirmar_regalos__codigo__confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /regalos/{codigo}/no-llego': { metodo: 'POST', ruta: '/regalos/{codigo}/no-llego', operacion: 'no_llego_regalos__codigo__no_llego_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /regalos/{codigo}/informacion': { metodo: 'POST', ruta: '/regalos/{codigo}/informacion', operacion: 'agregar_informacion_regalos__codigo__informacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'PUT /regalos/{codigo}/aviso': { metodo: 'PUT', ruta: '/regalos/{codigo}/aviso', operacion: 'pedir_aviso_regalos__codigo__aviso_put', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /regalos/{codigo}/aviso': { metodo: 'DELETE', ruta: '/regalos/{codigo}/aviso', operacion: 'quitar_aviso_regalos__codigo__aviso_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /regalos/{codigo}/ganadores/{ganador_id}/archivo': { metodo: 'GET', ruta: '/regalos/{codigo}/ganadores/{ganador_id}/archivo', operacion: 'ver_archivo_regalos__codigo__ganadores__ganador_id__archivo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/rifas/{codigo}/regalos': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/regalos', operacion: 'regalos_del_rifador_rifador_rifas__codigo__regalos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/regalos': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/regalos', operacion: 'programar_rifador_rifas__codigo__regalos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /rifador/regalos/{codigo}': { metodo: 'GET', ruta: '/rifador/regalos/{codigo}', operacion: 'ver_ronda_rifador_regalos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/regalos/{codigo}/fecha': { metodo: 'PUT', ruta: '/rifador/regalos/{codigo}/fecha', operacion: 'cambiar_fecha_rifador_regalos__codigo__fecha_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/regalos/{codigo}/eleccion': { metodo: 'POST', ruta: '/rifador/regalos/{codigo}/eleccion', operacion: 'elegir_ahora_rifador_regalos__codigo__eleccion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/regalos/{codigo}/cancelacion': { metodo: 'POST', ruta: '/rifador/regalos/{codigo}/cancelacion', operacion: 'cancelar_rifador_regalos__codigo__cancelacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /rifador/regalos/{codigo}/ganadores/{ganador_id}/datos': { metodo: 'GET', ruta: '/rifador/regalos/{codigo}/ganadores/{ganador_id}/datos', operacion: 'ver_datos_rifador_regalos__codigo__ganadores__ganador_id__datos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/lectura': { metodo: 'POST', ruta: '/rifador/regalos/{codigo}/ganadores/{ganador_id}/lectura', operacion: 'leer_prueba_rifador_regalos__codigo__ganadores__ganador_id__lectura_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/prueba': { metodo: 'POST', ruta: '/rifador/regalos/{codigo}/ganadores/{ganador_id}/prueba', operacion: 'subir_prueba_rifador_regalos__codigo__ganadores__ganador_id__prueba_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/respuesta': { metodo: 'POST', ruta: '/rifador/regalos/{codigo}/ganadores/{ganador_id}/respuesta', operacion: 'responder_rifador_regalos__codigo__ganadores__ganador_id__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/regalos': { metodo: 'GET', ruta: '/admin/regalos', operacion: 'lista_admin_regalos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/regalos/metricas': { metodo: 'GET', ruta: '/admin/regalos/metricas', operacion: 'metricas_admin_regalos_metricas_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/regalos/{codigo}': { metodo: 'GET', ruta: '/admin/regalos/{codigo}', operacion: 'ver_admin_regalos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/regalos/{codigo}/comprobacion': { metodo: 'GET', ruta: '/admin/regalos/{codigo}/comprobacion', operacion: 'comprobar_admin_regalos__codigo__comprobacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/regalos/{codigo}/detencion': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/detencion', operacion: 'detener_admin_regalos__codigo__detencion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/resolucion': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/resolucion', operacion: 'resolver_admin_regalos__codigo__ganadores__ganador_id__resolucion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/aceptacion': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/aceptacion', operacion: 'aceptar_prueba_admin_regalos__codigo__ganadores__ganador_id__prueba_aceptacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/pedido': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/pedido', operacion: 'pedir_prueba_admin_regalos__codigo__ganadores__ganador_id__prueba_pedido_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/ultimo-plazo': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/ultimo-plazo', operacion: 'ultimo_plazo_admin_regalos__codigo__ganadores__ganador_id__ultimo_plazo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/mensaje': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/mensaje', operacion: 'escribir_admin_regalos__codigo__ganadores__ganador_id__mensaje_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/freno/levantamiento': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/freno/levantamiento', operacion: 'levantar_freno_admin_regalos__codigo__ganadores__ganador_id__freno_levantamiento_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/regalos/{codigo}/ganadores/{ganador_id}/sancion': { metodo: 'POST', ruta: '/admin/regalos/{codigo}/ganadores/{ganador_id}/sancion', operacion: 'sancionar_admin_regalos__codigo__ganadores__ganador_id__sancion_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'GET /admin/revision-automatica': { metodo: 'GET', ruta: '/admin/revision-automatica', operacion: 'resumen_admin_revision_automatica_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/revision-automatica/areas/{area}': { metodo: 'GET', ruta: '/admin/revision-automatica/areas/{area}', operacion: 'ver_area_admin_revision_automatica_areas__area__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/revision-automatica/areas/{area}/simulacion': { metodo: 'GET', ruta: '/admin/revision-automatica/areas/{area}/simulacion', operacion: 'simular_admin_revision_automatica_areas__area__simulacion_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/revision-automatica/areas/{area}/apagado': { metodo: 'POST', ruta: '/admin/revision-automatica/areas/{area}/apagado', operacion: 'apagar_admin_revision_automatica_areas__area__apagado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/revision-automatica/areas/{area}/encendido': { metodo: 'POST', ruta: '/admin/revision-automatica/areas/{area}/encendido', operacion: 'encender_admin_revision_automatica_areas__area__encendido_post', estado: 'listo', exitos: [202], cuerpoRequerido: true },
  'POST /admin/revision-automatica/areas/{area}/reintento': { metodo: 'POST', ruta: '/admin/revision-automatica/areas/{area}/reintento', operacion: 'reintentar_admin_revision_automatica_areas__area__reintento_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/revision-automatica/casos': { metodo: 'GET', ruta: '/admin/revision-automatica/casos', operacion: 'casos_admin_revision_automatica_casos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/revision-automatica/casos/{codigo}': { metodo: 'GET', ruta: '/admin/revision-automatica/casos/{codigo}', operacion: 'caso_admin_revision_automatica_casos__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/revision-automatica/muestra': { metodo: 'GET', ruta: '/admin/revision-automatica/muestra', operacion: 'muestra_admin_revision_automatica_muestra_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/revision-automatica/muestra/{codigo}/respuesta': { metodo: 'POST', ruta: '/admin/revision-automatica/muestra/{codigo}/respuesta', operacion: 'responder_admin_revision_automatica_muestra__codigo__respuesta_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /cuenta/control': { metodo: 'GET', ruta: '/cuenta/control', operacion: 'ver_control_cuenta_control_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /cuenta/control/actividad': { metodo: 'GET', ruta: '/cuenta/control/actividad', operacion: 'actividad_cuenta_control_actividad_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /cuenta/control/limites/{periodo}': { metodo: 'PUT', ruta: '/cuenta/control/limites/{periodo}', operacion: 'poner_limite_cuenta_control_limites__periodo__put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /cuenta/control/limites/{periodo}': { metodo: 'DELETE', ruta: '/cuenta/control/limites/{periodo}', operacion: 'quitar_limite_cuenta_control_limites__periodo__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/control/limites/{periodo}/cambio/confirmacion': { metodo: 'POST', ruta: '/cuenta/control/limites/{periodo}/cambio/confirmacion', operacion: 'confirmar_cambio_cuenta_control_limites__periodo__cambio_confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /cuenta/control/limites/{periodo}/cambio': { metodo: 'DELETE', ruta: '/cuenta/control/limites/{periodo}/cambio', operacion: 'cancelar_cambio_cuenta_control_limites__periodo__cambio_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/control/pregunta/vista': { metodo: 'POST', ruta: '/cuenta/control/pregunta/vista', operacion: 'pregunta_vista_cuenta_control_pregunta_vista_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/control/pausa': { metodo: 'POST', ruta: '/cuenta/control/pausa', operacion: 'pausar_cuenta_control_pausa_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /cuenta/control/autoexclusion/codigo': { metodo: 'POST', ruta: '/cuenta/control/autoexclusion/codigo', operacion: 'codigo_autoexclusion_cuenta_control_autoexclusion_codigo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /cuenta/control/autoexclusion': { metodo: 'POST', ruta: '/cuenta/control/autoexclusion', operacion: 'autoexcluirse_cuenta_control_autoexclusion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /cuenta/control/regreso/codigo': { metodo: 'POST', ruta: '/cuenta/control/regreso/codigo', operacion: 'codigo_regreso_cuenta_control_regreso_codigo_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/control/regreso': { metodo: 'POST', ruta: '/cuenta/control/regreso', operacion: 'pedir_regreso_cuenta_control_regreso_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /cuenta/control/regreso': { metodo: 'DELETE', ruta: '/cuenta/control/regreso', operacion: 'seguir_sin_comprar_cuenta_control_regreso_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /cuenta/control/regreso/confirmacion': { metodo: 'POST', ruta: '/cuenta/control/regreso/confirmacion', operacion: 'confirmar_regreso_cuenta_control_regreso_confirmacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/resumen': { metodo: 'GET', ruta: '/admin/juego/resumen', operacion: 'resumen_admin_juego_resumen_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/autoexclusiones': { metodo: 'GET', ruta: '/admin/juego/autoexclusiones', operacion: 'autoexclusiones_admin_juego_autoexclusiones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/autoexclusiones/{codigo}': { metodo: 'GET', ruta: '/admin/juego/autoexclusiones/{codigo}', operacion: 'autoexclusion_admin_juego_autoexclusiones__codigo__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/juego/autoexclusiones/{codigo}/datos': { metodo: 'POST', ruta: '/admin/juego/autoexclusiones/{codigo}/datos', operacion: 'ver_datos_admin_juego_autoexclusiones__codigo__datos_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/juego/pedidos': { metodo: 'GET', ruta: '/admin/juego/pedidos', operacion: 'pedidos_admin_juego_pedidos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/juego/pedidos': { metodo: 'POST', ruta: '/admin/juego/pedidos', operacion: 'anotar_pedido_admin_juego_pedidos_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/juego/pedidos/{pedido_id}/codigo': { metodo: 'POST', ruta: '/admin/juego/pedidos/{pedido_id}/codigo', operacion: 'codigo_pedido_admin_juego_pedidos__pedido_id__codigo_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/juego/pedidos/{pedido_id}/aplicacion': { metodo: 'POST', ruta: '/admin/juego/pedidos/{pedido_id}/aplicacion', operacion: 'aplicar_pedido_admin_juego_pedidos__pedido_id__aplicacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /admin/juego/pedidos/{pedido_id}/descarte': { metodo: 'POST', ruta: '/admin/juego/pedidos/{pedido_id}/descarte', operacion: 'descartar_pedido_admin_juego_pedidos__pedido_id__descarte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /admin/juego/devoluciones': { metodo: 'GET', ruta: '/admin/juego/devoluciones', operacion: 'devoluciones_admin_juego_devoluciones_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/intentos': { metodo: 'GET', ruta: '/admin/juego/intentos', operacion: 'intentos_admin_juego_intentos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/juego/intentos/{intento_id}': { metodo: 'GET', ruta: '/admin/juego/intentos/{intento_id}', operacion: 'intento_admin_juego_intentos__intento_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/juego/intentos/{intento_id}/verificacion': { metodo: 'POST', ruta: '/admin/juego/intentos/{intento_id}/verificacion', operacion: 'pedir_verificacion_admin_juego_intentos__intento_id__verificacion_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/juego/intentos/{intento_id}/decision': { metodo: 'POST', ruta: '/admin/juego/intentos/{intento_id}/decision', operacion: 'decidir_intento_admin_juego_intentos__intento_id__decision_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /identidad/documento/lado': { metodo: 'POST', ruta: '/identidad/documento/lado', operacion: 'revisar_lado_identidad_documento_lado_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /identidad/avance': { metodo: 'GET', ruta: '/identidad/avance', operacion: 'avance_identidad_avance_get', estado: 'fuera_del_plan', exitos: [200], cuerpoRequerido: false },
  'POST /identidad/rostro': { metodo: 'POST', ruta: '/identidad/rostro', operacion: 'empezar_identidad_rostro_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /identidad/rostro/{prueba_id}/pasos': { metodo: 'POST', ruta: '/identidad/rostro/{prueba_id}/pasos', operacion: 'dar_paso_identidad_rostro__prueba_id__pasos_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/en-vivo': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/en-vivo', operacion: 'mi_en_vivo_rifador_rifas__codigo__en_vivo_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'DELETE /rifador/rifas/{codigo}/en-vivo': { metodo: 'DELETE', ruta: '/rifador/rifas/{codigo}/en-vivo', operacion: 'cancelar_rifador_rifas__codigo__en_vivo_delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/en-vivo/programado': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/en-vivo/programado', operacion: 'programar_rifador_rifas__codigo__en_vivo_programado_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/en-vivo/sala': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/en-vivo/sala', operacion: 'sala_rifador_rifas__codigo__en_vivo_sala_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/en-vivo/salir': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/en-vivo/salir', operacion: 'salir_rifador_rifas__codigo__en_vivo_salir_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'POST /rifador/rifas/{codigo}/en-vivo/latido': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/en-vivo/latido', operacion: 'latido_rifador_rifas__codigo__en_vivo_latido_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/en-vivo/terminar': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/en-vivo/terminar', operacion: 'terminar_rifador_rifas__codigo__en_vivo_terminar_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'PUT /rifador/rifas/{codigo}/en-vivo/fijado': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/en-vivo/fijado', operacion: 'fijar_rifador_rifas__codigo__en_vivo_fijado_put', estado: 'listo', exitos: [204], cuerpoRequerido: true },
  'PUT /rifador/rifas/{codigo}/en-vivo/grabacion': { metodo: 'PUT', ruta: '/rifador/rifas/{codigo}/en-vivo/grabacion', operacion: 'grabacion_rifador_rifas__codigo__en_vivo_grabacion_put', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'GET /rifador/rifas/{codigo}/en-vivo/comentarios': { metodo: 'GET', ruta: '/rifador/rifas/{codigo}/en-vivo/comentarios', operacion: 'comentarios_rifador_rifas__codigo__en_vivo_comentarios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /rifador/rifas/{codigo}/en-vivo/comentarios/{comentario_id}/callar': { metodo: 'POST', ruta: '/rifador/rifas/{codigo}/en-vivo/comentarios/{comentario_id}/callar', operacion: 'callar_rifador_rifas__codigo__en_vivo_comentarios__comentario_id__callar_post', estado: 'listo', exitos: [204], cuerpoRequerido: false },
  'GET /admin/en-vivos': { metodo: 'GET', ruta: '/admin/en-vivos', operacion: 'del_panel_admin_en_vivos_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/en-vivos/{en_vivo_id}': { metodo: 'GET', ruta: '/admin/en-vivos/{en_vivo_id}', operacion: 'uno_admin_en_vivos__en_vivo_id__get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'GET /admin/en-vivos/{en_vivo_id}/comentarios': { metodo: 'GET', ruta: '/admin/en-vivos/{en_vivo_id}/comentarios', operacion: 'comentarios_del_panel_admin_en_vivos__en_vivo_id__comentarios_get', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/en-vivos/{en_vivo_id}/comentarios': { metodo: 'POST', ruta: '/admin/en-vivos/{en_vivo_id}/comentarios', operacion: 'como_clover_admin_en_vivos__en_vivo_id__comentarios_post', estado: 'listo', exitos: [201], cuerpoRequerido: true },
  'POST /admin/en-vivos/{en_vivo_id}/corte': { metodo: 'POST', ruta: '/admin/en-vivos/{en_vivo_id}/corte', operacion: 'cortar_admin_en_vivos__en_vivo_id__corte_post', estado: 'listo', exitos: [200], cuerpoRequerido: true },
  'DELETE /admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}': { metodo: 'DELETE', ruta: '/admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}', operacion: 'quitar_desde_el_panel_admin_en_vivos__en_vivo_id__comentarios__comentario_id__delete', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/en-vivos/{en_vivo_id}/sin-falta': { metodo: 'POST', ruta: '/admin/en-vivos/{en_vivo_id}/sin-falta', operacion: 'sin_falta_admin_en_vivos__en_vivo_id__sin_falta_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
  'POST /admin/en-vivos/{en_vivo_id}/levantar': { metodo: 'POST', ruta: '/admin/en-vivos/{en_vivo_id}/levantar', operacion: 'levantar_admin_en_vivos__en_vivo_id__levantar_post', estado: 'listo', exitos: [200], cuerpoRequerido: false },
};

/** Rutas que ESTADO.md anuncia como pendientes y que todavía no están en el contrato. */
export const RUTAS_PENDIENTES: readonly { id: string; pantalla: string; que: string }[] = [
];
