/**
 * GENERADO, no editar. Sale de docs/api/openapi.json con herramientas/generar-tipos-api.mjs.
 * Para regenerar (desde apps/panel): npm run api:tipos
 *
 * Contrato: Clover API 0.1.0 · OpenAPI 3.1.0
 * Esquemas: 612 · Rutas: 704
 */

export interface AbrirConversacion {
  /** uuid o código «US-100214» de la otra persona */
  usuario_id?: string | null;
  /** Rifa de la que hablan; sin usuario_id, la contraparte es su rifador */
  rifa_codigo?: string | null;
}

export type Accion = "pendiente" | "solo_anotada" | "aprobada_sola" | "lista_para_aprobar" | "a_una_persona" | "frenada" | "descartada";

export interface AccionesSalida {
  puede_editar: boolean;
  puede_pagar: boolean;
  /** «Enviar a revisión» sin pago (nivel verificada) */
  puede_enviar: boolean;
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
  aceptado_en: string;
}

export interface AceptarConsentimiento {
  correo: string;
  version: string;
  canal: "web_compradores" | "web_rifadores" | "movil_compradores" | "movil_rifadores" | "panel";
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
  clave: "terminos" | "terminos-rifadores" | "politica-datos";
  /** La que leyó: si ya hay otra, responde 409 */
  version: string;
  /** En el que la leyó. Sin él, el de la petición */
  idioma?: "es" | "en" | "pt" | null;
}

export interface ActaDeClover {
  /** Acta firmada por los dos (PDF, propósito «acta_entrega») */
  acta_ref: string;
  /** Foto del premio entregado (propósito «foto_entrega») */
  foto_ref: string;
  serial?: string | null;
  lugar?: string | null;
  /** Si quien ganó la firmó en papel */
  declaracion_ref?: string | null;
  /** Factura (propósito «cotizacion_respaldo») */
  factura_ref?: string | null;
}

export interface ActaEntrada {
  /** Código único que el ganador le da al rifador al recibir el premio (A-18) */
  codigo_verificacion?: string | null;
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
  /** Con zona horaria; sin ella se toma la hora de Colombia */
  cuando: string;
  /** Enlace https de la sala */
  enlace: string;
}

export interface AjusteReloj {
  /** Instante al que se lleva el reloj */
  adelantar_hasta?: string | null;
  /** true: vuelve a la hora real */
  reiniciar?: boolean;
}

export interface Ajustes {
  silenciada?: boolean | null;
  archivada?: boolean | null;
  no_leida?: boolean | null;
  /** Solo grupos: que salga en mi perfil, si muestro mis grupos */
  en_perfil?: boolean | null;
}

/** Solo lo que cambia. */
export interface AjustesPagos {
  /** Por medio, cuántos de cada 100 a cada pasarela. `null` en un medio: vuelve a la configuración */
  reparto?: Record<string, Record<string, number> | null> | null;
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

/** PersonaPanel */
export interface app__modulos__acceso__esquemas__PersonaPanel {
  id: string;
  codigo: string;
  nombre: string;
  clave: string | null;
}

/** AccionSalida */
export interface app__modulos__aprobaciones__esquemas__AccionSalida {
  accion: string;
  titulo: string;
  objeto_tipo: string;
  permiso_pedir: string;
  permiso_aprobar: string;
  lista_motivos: string;
  lista_rechazo: string | null;
}

/** AccionSalida */
export interface app__modulos__asistente__esquemas__AccionSalida {
  id: string;
  tipo: string;
  estado: string;
  datos: Record<string, unknown>;
  resultado: Record<string, unknown> | null;
  vence_en: string;
  creada_en: string | null;
  resuelta_en: string | null;
}

/** Cierre */
export interface app__modulos__asistente__esquemas__Cierre {
  motivo_codigo: string;
  detalle?: string | null;
}

/** Confirmacion */
export interface app__modulos__asistente__esquemas__Confirmacion {
  /** Debe ser true: la persona tocó el botón de confirmar. */
  confirmo: boolean;
  /** Para «reservar»: el MISMO objeto que POST /rifas/{codigo}/reservas (latitud, longitud, precisión y hora del dispositivo). Obligatoria donde la compra normal la exige; si no, queda la marca «sin ubicación». */
  ubicacion?: UbicacionCompra | null;
}

/** Escalamiento */
export interface app__modulos__asistente__esquemas__Escalamiento {
  destino: "cumplimiento" | "superadministrador" | "reportes";
  motivo_codigo: string;
  detalle: string;
}

/** NuevoMensaje */
export interface app__modulos__asistente__esquemas__NuevoMensaje {
  /** Lo que escribe la persona. Si parece un número de tarjeta, responde 422 DATOS_DE_TARJETA y no se guarda. */
  texto: string;
  /** Referencias ARC-… subidas a /archivos */
  adjuntos?: string[];
}

/** PedidoExportacion */
export interface app__modulos__auditoria__rutas__PedidoExportacion {
  formato?: string;
  desde?: string | null;
  hasta?: string | null;
  filtros?: FiltrosExportacion;
}

/** LoteriaSalida */
export interface app__modulos__catalogo__rutas__LoteriaSalida {
  codigo: string;
  nombre: string;
  dia_semana: number;
  dia: string;
  hora_sorteo: string;
  primera_fecha_posible: string;
  /** Página de la lotería con sus resultados */
  resultados_url?: string | null;
}

/** Cierre */
export interface app__modulos__dinero_entrega__rutas__Cierre {
  /** «Revisé el acta, la declaración juramentada y la foto.» */
  revisado: boolean;
  /** Casillas de la lista de revisión */
  revision?: Record<string, boolean>;
}

/** DecisionVerificacion */
export interface app__modulos__dinero_entrega__rutas__DecisionVerificacion {
  decision: "aprobar" | "rechazar";
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  nota?: string | null;
}

/** Motivo */
export interface app__modulos__dinero_entrega__rutas__Motivo {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

/** CuerpoPresencia */
export interface app__modulos__en_vivo__rutas__CuerpoPresencia {
  /** Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie. */
  sesion: string;
}

/** CuerpoReporte */
export interface app__modulos__en_vivo__rutas__CuerpoReporte {
  motivo: string;
  detalle?: string | null;
  comentario_id?: number | null;
}

/** Confirmacion */
export interface app__modulos__regalos__rutas__Confirmacion {
  mensaje?: string | null;
  /** Mostrar el mensaje en el perfil del rifador, sin el valor */
  mostrar?: boolean;
}

/** Resolucion */
export interface app__modulos__regalos__rutas__Resolucion {
  respuesta: "entregar_otra_vez" | "si_se_entrego" | "bono_mismo_valor";
  /** La ven los dos */
  explicacion: string;
}

/** Motivo */
export interface app__modulos__respaldo__rutas__Motivo {
  motivo: string;
}

/** Respuesta */
export interface app__modulos__respaldo__rutas__Respuesta {
  /** true: acepto el equivalente · false: prefiero esperar el original */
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
  /** «Comparé las fotos: se parecen, pero son dos personas». No se vuelve a avisar */
  personas_distintas?: boolean | null;
}

/** LoteriaSalida */
export interface app__modulos__rifas__esquemas__LoteriaSalida {
  codigo: string;
  nombre: string;
  /** «Juega los viernes · 23:00» */
  juega: string;
}

/** Motivo */
export interface app__modulos__social_mensajes__esquemas__Motivo {
  motivo_codigo: string;
  motivo_detalle?: string | null;
}

/** NuevoMensaje */
export interface app__modulos__social_mensajes__esquemas__NuevoMensaje {
  texto?: string | null;
  /** Referencias «ARC-…» (propósito adjunto_mensaje) */
  adjuntos?: string[];
  /** Compartir una rifa (tarjeta) */
  rifa_codigo?: string | null;
  /** Para reintentar sin duplicar */
  id_cliente?: string | null;
}

/** Respuesta */
export interface app__modulos__social_mensajes__esquemas__Respuesta {
  motivo_codigo: string;
  /** La ve el usuario tal cual */
  respuesta: string;
}

/** Escalamiento */
export interface app__modulos__soporte_control__esquemas__Escalamiento {
  /** finanzas | cumplimiento | operaciones */
  area: string;
  /** Lista «sop_escalar_caso» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

/** PedidoExportacion */
export interface app__modulos__soporte_control__esquemas__PedidoExportacion {
  /** rifas | ventas | resultados | derechos | bitacora | ficha; con Transparencia activa, también sorteos-y-pruebas | boletos-sellados | transmisiones (sus fechas filtran por el sorteo, la compra o la transmisión) */
  reporte: string;
  /** pdf | xlsx | csv */
  formato?: string;
  desde?: string | null;
  hasta?: string | null;
  loteria?: string | null;
  estado?: string | null;
  rifador?: string | null;
  q?: string | null;
  /** Para la ficha completa de una rifa */
  rifa_codigo?: string | null;
}

/** Resolucion */
export interface app__modulos__soporte_control__esquemas__Resolucion {
  /** accion_tomada | sin_accion */
  resultado: string;
  /** Respuesta para el usuario (obligatoria con acción) */
  respuesta?: string | null;
  accion?: string | null;
  /** Lista «cerrar_sin_accion» (si es sin acción) */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

/** PersonaPanel */
export interface app__modulos__sorteos__esquemas__PersonaPanel {
  id: string;
  nombre: string;
}

/** CuerpoPresencia */
export interface app__modulos__transparencia__rutas__CuerpoPresencia {
  /** Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie. */
  sesion: string;
  destino: "pagina" | "app";
  dispositivo: "android" | "iphone" | "computador" | "otros";
}

/** CuerpoReporte */
export interface app__modulos__transparencia__rutas__CuerpoReporte {
  codigo: string;
  hash_archivo: string;
  diferencias?: Record<string, unknown>[];
  nota?: string | null;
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

export interface AprobarPremioEntrada {
  /** Obligatorias en una rifa «verificada»: las de ese premio */
  comprobaciones?: ComprobacionPremioEntrada[] | null;
  /** Obligatoria (20 caracteres) si la revisión automática lo frenó */
  explicacion?: string | null;
}

export interface ArchivoDePrueba {
  /** Foto, video o comprobante (propósito «prueba_regalo») */
  archivo_ref: string;
  /** Al recibirse, Clover lo cuenta en el canal: alias y qué fue, sin el comprobante */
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
  creado_en: string;
  url_contenido: string;
}

export type Area = "identidad" | "papeles" | "videos" | "rifas" | "fotos";

export interface ArregloSalida {
  clave: "bajar_precio" | "agregar_premio" | "menos_boletos";
  texto: string;
  valor: number;
}

export interface Asignacion {
  /** Código US-… o usuario del panel; vacío = tomarlo tú */
  responsable?: string | null;
}

export interface AutoexclusionNueva {
  plazo: "6_meses" | "1_ano" | "sin_fecha";
  /** El que llegó al correo */
  codigo: string;
  origen?: "app" | "web" | "asistente";
}

export interface AutoexclusionSalida {
  codigo: string;
  plazo: "6_meses" | "1_ano" | "sin_fecha";
  plazo_texto: string;
  desde: string;
  /** Vacío: sin fecha */
  hasta: string | null;
  hasta_texto: string | null;
  dias_restantes: number | null;
  /** Se cumplió el plazo. Sigue activa hasta que la persona pida volver */
  cumplida: boolean;
  puede_pedir_volver: boolean;
  volver_desde: string;
  regreso: RegresoSalida | null;
  constancia: string;
}

export interface Autor {
  tipo: "inteligencia_artificial" | "persona" | "equipo";
  nombre: string;
  etiqueta: string | null;
}

/** A quién le corresponde autorizar la rifa según dónde se vende. */
export interface AutoridadSalida {
  clave: "alcaldia" | "loteria_bogota" | "sociedad_departamental" | "coljuegos";
  /** «Alcaldía de Medellín» */
  nombre: string;
  /** Para una frase: «la Alcaldía de Medellín» */
  texto: string;
}

/** Referencias de lo que ya sirvió y falta enviar; null en lo que hay que tomar. */
export interface AvanceSalida {
  frente: string | null;
  respaldo: string | null;
  /** Solo mientras se pueda usar: una hora desde que se terminó la prueba */
  selfie: string | null;
}

export interface AvisoInicio {
  codigo: string;
  texto: string;
  enlace: string;
  pantalla: string;
}

export interface AvisoSalida {
  id: string;
  /** compra_aprobada, ganaste, resultado, mensaje, venta, revision_rifa… */
  tipo: string;
  /** boleto, regalo, corona, reloj, cadena, persona, campana, chat, video, plata, escudo o alerta */
  icono: string;
  titulo: string;
  detalle: string;
  enlace: EnlaceAviso | null;
  leido: boolean;
  creado_en: string;
}

export interface AvisosDePaises {
  /** Los países que pidió, por código ISO */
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
  /** Código CS-… de la alerta que origina el bloqueo */
  alerta?: string | null;
  /** Código CS-… del caso que origina el bloqueo */
  caso?: string | null;
}

export interface Body_leer_qr_admin_finanzas_breb_llave_qr_post {
  /** JPG o PNG */
  archivo: string;
}

export interface Body_subir_extracto_admin_finanzas_breb_extracto_post {
  /** Como lo entrega el banco. No se guarda */
  archivo: string;
  /** Primer día que trae */
  desde: string;
  /** Último día completo que trae */
  hasta: string;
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
  /** Mi reserva sin pagar que lo tiene apartado */
  reserva_id?: string | null;
  mensaje: string;
  cercanos_disponibles: number[];
  cercanos_texto: string[];
  bloque_desde: number;
}

/** Los totales de las dos listas van siempre, también con `solo`. */
export interface BusquedaSalida {
  /** Lo que se resalta en cada resultado, sin tildes y en minúsculas */
  palabras: string[];
  /** Lo que de verdad se buscó: «labadora» → «lavadora» */
  corregido: string | null;
  rifadores: Pagina_RifadorHallado_;
  rifas: Pagina_RifaHallada_;
  /** Solo cuando no hay rifas con lo buscado */
  parecidas: Parecidas | null;
  tu_lugar: LugarPersonaSalida;
  oculto: OcultoSalida | null;
}

export interface BusquedaTransferencias {
  pestana?: "recibidas" | "por_identificar" | "valor_distinto" | "sospechosas";
  /** Valor, nombre, comprobante o referencia del pago */
  texto?: string | null;
  desde?: string | null;
  hasta?: string | null;
}

export interface Cambio {
  nueva_sancion: "advertencia" | "suspension";
  dias?: number | null;
  motivo_codigo: string;
  respuesta: string;
}

export interface CambioConfiguracion {
  /** parametro | loteria | tamano | categoria | permiso | rol_persona | pais */
  seccion: string;
  /** Clave, código de lotería, categoría o país, cantidad, rol o código US-… */
  objeto: string;
  /** parametro {valor} · loteria {habilitada?, dia_semana?, hora_sorteo?, nombre?} · tamano {estado} · categoria {estado?, nombre?, grupo?, grupo_nombre?} · permiso {permiso, dar} · rol_persona {rol} · pais {autoridad?, idioma_legal?, activo?} */
  cambio: Record<string, unknown>;
  /** Si es futura, el cambio rige desde ese día */
  vigente_desde?: string | null;
  /** Lista «configuracion»; parámetros de ley: «norma_autoridad» */
  motivo_codigo: string;
  motivo_detalle?: string;
}

export interface CambioFecha {
  antes: string;
  despues: string | null;
  motivo: string | null;
  enlace: string | null;
  acto: string | null;
  pedido_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  hecho_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  hecho_en: string;
  avisos: AvisosEnviados | null;
}

/** El sorteo pasó a otro día: la fecha que decía y por qué cambió. */
export interface CambioFechaPublico {
  antes: string;
  motivo: string;
  /** El aviso de la lotería, si lo hay */
  enlace: string | null;
}

export interface CambioLimite {
  /** Pesos al mes */
  limite: number;
  motivo_codigo: string;
  detalle?: string | null;
}

export interface CambioRol {
  rol: "administrador" | "miembro";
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
  /** es, en o pt; null quita la preferencia */
  idioma?: string | null;
  /** Uno activo de `GET /paises` */
  pais?: string | null;
}

export interface CambiosGrupo {
  nombre?: string | null;
  descripcion?: string | null;
  foto_ref?: string | null;
  enlace_activo?: boolean | null;
  entrada?: "invitacion" | "seguidores" | null;
  publico?: boolean | null;
  categoria?: string | null;
}

export interface CampoLeidoSalida {
  campo: string;
  valor: string | null;
  confianza: number;
  fuente: "codigo_barras" | "zona_lectura_mecanica" | "texto_impreso" | "no_leido";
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
  fecha_sorteo_loteria?: string | null;
  capturado_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  capturado_en: string | null;
  reemplazada_en: string;
  reemplazada_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  motivo: "nueva_captura" | "nueva_lectura" | "correccion";
}

export interface CapturaSalida {
  fuente: number;
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string | null;
  evidencia_ref: string;
  /** «clover»: la leyó Clover en la página */
  origen?: "persona" | "clover";
  /** Para ver la copia guardada de la página */
  lectura_id?: string | null;
  /** Vacío si la leyó Clover */
  capturado_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  capturado_en: string;
  numero_sorteo_loteria?: string | null;
  fecha_sorteo_loteria?: string | null;
  /** Si se pidió capturarla de nuevo: no cuenta para confirmar hasta reemplazarla */
  nueva_captura?: NuevaCapturaPedida | null;
}

export interface CargarTexto {
  clave: "terminos" | "terminos-rifadores" | "politica-datos";
  idioma: "es" | "en" | "pt";
  titulo: string;
  /** «Lo importante, en corto» */
  corto: PuntoCarga[];
  puntos: PuntoCarga[];
  /** Sin ella, hoy. Una traducción lleva la del texto que vale */
  vigente_desde?: string | null;
}

export interface CasoAnterior {
  tocaba: string;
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
  /** El lugar con que se armó la lista */
  tu_lugar: LugarPersonaSalida;
  /** La persona está en pausa o con autoexclusión: la lista sale vacía a propósito */
  oculto?: OcultoSalida | null;
  /** Rifas con estos filtros que no se venden ahí (se ven con todas=true) */
  fuera_de_tu_lugar: number;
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

/** El certificado nuevo de una empresa, junto al vigente, para quien lo revisa. */
export interface CertificadoPanel {
  id: string;
  estado: "en_revision" | "aprobada" | "devuelta";
  estado_visible: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  nit: string | null;
  representante_nombre: string | null;
  /** null si no es un archivo subido */
  certificado_url: string | null;
  /** El vigente del perfil; null si es este o no hay archivo */
  certificado_actual_url: string | null;
  /** null: este certificado no se leyó */
  lectura?: LecturaPapel[] | null;
  enviada_en: string;
  resuelta_en: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
  revisada_por: string | null;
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

export interface Cita {
  fecha: string;
  franja: string;
}

/** R19 · Para proponer la ciudad: la persona la deja o la cambia. */
export interface CiudadSugerida {
  /** Donde se expidió la cédula. null: no se leyó */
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
  /** La de la transferencia: repetirla no cobra dos veces */
  referencia: string;
}

export interface CodigoCuentaEnviado {
  canal: string;
  /** Tapado: «la***@ejemplo.com» o «*** 4567» */
  destino: string;
  /** Por dónde más se puede pedir */
  otros_canales: string[];
  cifras: number;
  vence_en: string;
  reenviar_en_segundos: number;
  /** «terminada en 4321» */
  cuenta: string;
}

export interface CodigoDeControl {
  canal: string;
  /** Tapado: la***@ejemplo.com */
  destino: string;
  otros_canales: string[];
  cifras: number;
  vence_en: unknown;
  reenviar_en_segundos: number;
}

export interface CodigoEnviado {
  canal: string;
  destino: string;
  expira_en: string;
  reenviar_desde: string;
}

export interface CodigoPago {
  /** El que llegó por mensaje de texto */
  codigo: string;
}

export type Color = "verde" | "amarillo" | "rojo";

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
  /** Pesos por esos boletos */
  pagado: number;
  primera_compra_en: string;
}

/** Nunca lleva nombre, teléfono, documento ni correo: el rifador solo conoce el alias. */
export interface CompradorDelChat {
  conversacion_id: string;
  /** US-… para bloquear (`PUT /bloqueos/{codigo}`) o reportar */
  codigo: string;
  alias: string;
  /** Solo si la persona la muestra */
  foto_url: string | null;
  /** Año */
  en_clover_desde: number;
  te_sigue: boolean;
  te_sigue_desde: string | null;
  /** «Te sigue desde el 14/11/2026» */
  te_sigue_desde_texto: string | null;
  /** Solo de tus rifas, la más reciente primero */
  compras: CompraAlRifador[];
  boletos: number;
  pagado: number;
  primera_compra_en: string | null;
  /** «Te compró por primera vez el 02/12/2026» */
  primera_compra_texto: string | null;
  vacio: string | null;
  nota: string;
}

/** Una persona que compró en mi rifa. Sin nombre, documento ni contacto. */
export interface CompradorDeRifa {
  /** Para distinguir las filas (varias personas pueden no tener alias) */
  clave: string;
  /** Su alias, o «Comprador» si no tiene */
  alias: string;
  /** Ruta de su foto; null si no tiene o no la muestra */
  foto_url: string | null;
  /** Todos sus boletos vigentes en esta rifa */
  boletos: number;
  /** Su número, solo si tiene un boleto */
  numero: number | null;
  ultima_compra: string;
}

export interface CompradorPanel {
  codigo: string;
  alias: string | null;
}

/** Bajar la compra mínima con la rifa en venta. */
export interface CompraMinimaEntrada {
  /** El mínimo nuevo, menor que el de ahora. 1: se quita */
  cantidad: number;
}

/** La compra mínima y sus topes, con el texto listo para mostrar. */
export interface CompraMinimaSalida {
  /** Boletos por compra como mínimo. 1: sin mínimo */
  cantidad: number;
  /** Hasta cuántos boletos puede pedir con este precio. 1: no se puede poner mínimo */
  maximo: number;
  /** Lo que cuesta la compra mínima, en pesos */
  pago_minimo: number | null;
  /** «Desde 5 boletos: $ 10.000» o «Sin compra mínima» */
  texto: string;
  cumple: boolean;
  /** Por qué no cumple */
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
  grupo: "rifador" | "premio";
  texto: string;
  /** Referencias de las evidencias de la rifa que la respaldan */
  evidencias: string[];
  exige_nota: boolean;
  nota_minima: number;
  /** En un combo, de cuál premio es */
  premio_id?: string | null;
  premio?: string | null;
  /** Ya se hizo al aprobar ese premio: no se vuelve a pedir */
  hecha?: boolean;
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
  modo?: "espera" | "al_instante";
  temas?: ("fecha" | "precio" | "ganador" | "autorizacion" | "entrega")[];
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

export interface ConfirmacionPedida {
  responsable: app__modulos__sorteos__esquemas__PersonaPanel | null;
  pedido_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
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

export interface ConMotivo {
  motivo_codigo: string;
  motivo_detalle?: string | null;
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

export interface ContactoPedido {
  /** Correo o celular */
  contacto: string;
}

export interface ContenidoEntrada {
  texto?: string;
  subtitulos?: string[];
  /** Rifa del video: revisa que no afirme garantías que no tiene */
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
  fecha: string;
  franja: string;
  comentario?: string | null;
  /** Solo la ve el rifador, para esta entrega */
  direccion?: string | null;
}

export interface ControlSalida {
  estado: "libre" | "pausa" | "autoexclusion";
  /** La del país de la cuenta. Los límites, el gasto y los valores rápidos van en ella */
  moneda: string;
  gastado: GastadoSalida;
  /** Lo de los últimos 30 días, para elegir un límite sabiendo cuánto gasta */
  ultimo_mes: number;
  en_reserva: number;
  mes: MesSalida;
  /** Vacío: no tiene. Toda cuenta empieza sin límites */
  limites: LimiteSalida[];
  /** Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta */
  falta_en_esta_moneda: boolean;
  pausa: PausaSalida | null;
  autoexclusion: AutoexclusionSalida | null;
  opciones: OpcionesSalida;
  /** Gasta más de cierta cifra y no tiene límite */
  preguntar_limite: PreguntaSalida | null;
  linea_ayuda: string;
  /** Boletos que siguen en juego */
  por_sortear: number;
}

export interface ConversacionSalida {
  id: string;
  app: string;
  /** Lo primero que preguntó la persona, o «Conversación nueva» */
  titulo: string;
  contexto: Record<string, unknown>;
  creada_en: string | null;
  actividad_en: string | null;
  linea_fija: string;
  mensajes: MensajeSalida[];
  hay_mas: boolean;
  cursor_antes: number | null;
}

export interface CopiaGuardada {
  nombre_fuente: string;
  url: string;
  fecha_sorteo: string;
  leida_en: string;
  /** El pedazo de la página con el resultado */
  resultado: string;
  sha256: string;
  /** La página como texto, tal como estaba. No se abre como página */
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
  pedida_en: string;
  motivo_codigo: string;
  motivo_detalle: string;
}

export interface CorreoBloqueado {
  correo: string;
}

export interface CorreoNuevo {
  correo: string;
  proveedor: "gmail" | "outlook";
  /** De quién es ese correo */
  dueno?: string | null;
  /** `clave` de uno de `bancos` */
  banco: string;
  destino_tipo: "llave" | "cuenta";
  /** La llave, o los últimos 4 números de la cuenta */
  destino: string;
}

export interface CorreoPedido {
  correo: string;
}

export interface CorteSimulado {
  fecha?: string | null;
  /** Referencias de pago que la pasarela cobró dos veces */
  duplicados?: string[];
}

export interface Cotizacion {
  proveedor: string;
  descripcion: string;
  /** Pesos enteros, hasta el valor declarado del premio */
  valor: number;
  /** false: es un equivalente y quien ganó debe aceptarlo */
  mismo_premio: boolean;
  por_que?: string | null;
  /** Lo que vale el equivalente en el mercado. Obligatorio si no es el mismo: nunca menos que el valor declarado, aunque Clover lo consiga más barato */
  valor_comercial?: number | null;
  /** Cotización (propósito «cotizacion_respaldo») */
  archivo_ref: string;
}

/** La cuenta para quien la confirma: titular y últimos 4, nunca el número completo. */
export interface CuentaBancariaPanel {
  id: string;
  estado: "por_confirmar" | "confirmada" | "devuelta";
  estado_visible: string;
  activa: boolean;
  rifador_id: string;
  usuario_codigo: string | null;
  /** Titular verificado del perfil */
  nombre_titular: string;
  /** El titular de la cuenta es el del perfil */
  titular_coincide: boolean;
  banco: string;
  tipo: string;
  tipo_visible: string;
  ultimos4: string;
  titular: string;
  certificacion_ref: string;
  /** null si no es un archivo subido (datos de ensayo) */
  certificacion_url: string | null;
  /** null: esta certificación no se leyó */
  lectura?: LecturaPapel[] | null;
  registrada_en: string;
  verificada_en: string | null;
  devuelta_en: string | null;
  motivo_codigo: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
  revisada_por: string | null;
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
  estado: "por_confirmar" | "confirmada" | "devuelta";
  estado_visible: string;
  devuelta_en?: string | null;
  /** Qué debe corregir; solo si se devolvió */
  motivo_devolucion?: string | null;
  creada_en: string;
  verificada_en?: string | null;
  /** Los pagos automáticos esperan unos días a una cuenta nueva. null: sin confirmar */
  pagos_automaticos_desde?: string | null;
  /** Para mostrar mientras dura la espera */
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
  eliminado_en: string;
  texto: string;
  /** Los boletos emitidos conservan la copia nominativa */
  boletos_conservan_titular: boolean;
}

/** Una cuenta de la gente para el panel: desde que se crea, aunque no haya enviado nada. Sin datos completos. */
export interface CuentaRegistrada {
  usuario_codigo: string;
  /** null si todavía no lo ha escrito */
  nombre: string | null;
  tipo: "comprador" | "rifador";
  estado: "comprador" | "sin_enviar" | "en_revision_manual" | "aprobada" | "rechazada";
  estado_visible: string;
  /** Ya envió su identidad: tiene ficha en Perfiles */
  con_documentos: boolean;
  /** Enmascarado */
  correo: string | null;
  correo_confirmado: boolean;
  /** Enmascarado */
  celular: string | null;
  celular_confirmado: boolean;
  ciudad: string | null;
  creada_en: string;
  ultimo_ingreso: string | null;
  boletos: number;
  /** Todas, también las que tiene en borrador */
  rifas: number;
  rifas_en_borrador: number;
  bloqueada: boolean;
}

/** Otra cuenta con la que coincide. El documento va enmascarado, como en la cola. */
export interface CuentaRepetida {
  rifador_id: string;
  usuario_codigo: string;
  nombre_titular: string | null;
  tipo: "rifador" | "empresa" | "comprador";
  documento: string | null;
  ciudad: string | null;
  creada_en: string;
  /** Su último envío, para abrirlo; null si no ha enviado */
  verificacion_id: string | null;
  estado: string | null;
  estado_visible: string;
  rifas: number;
  bloqueada: boolean;
  sancionada: boolean;
  coincide: ("documento" | "cara" | "cuenta_bancaria")[];
  /** «otra» con el mismo documento: alguien usa la cédula de otra persona */
  cara: "misma" | "otra" | "sin_comparar";
  /** Quién dijo que se parecen y no son la misma persona */
  distintas: PersonasDistintas | null;
  imagenes: ImagenVerificacion[];
}

/** Lo que el comprador ve de su cuenta en C16. El documento sale enmascarado, nunca completo. */
export interface CuentaSalida {
  id: string;
  codigo: string;
  correo: string | null;
  /** Confirmado con un código: el único con el que se ingresa */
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
  /** Códigos de categoría o de grupo de /categorias/catalogo */
  intereses: string[];
  preferencias: Preferencias;
  mayor_de_edad_declarado_en: string | null;
  mayor_de_edad: boolean;
  /** false si ya tiene boletos emitidos (el boleto es nominativo) */
  puede_cambiar_nombre: boolean;
  documento_texto: string | null;
  creado_en: string | null;
  /** es, en o pt. null: el del teléfono o navegador */
  idioma: string | null;
  /** Donde compra o rifa. No depende del idioma */
  pais: string;
}

export interface CuerpoAjuste {
  ajuste?: "mas" | "normal" | "menos" | "nunca" | null;
  /** Agregarla a mis intereses o quitarla */
  elegida?: boolean | null;
}

export interface CuerpoApagar {
  /** Lista revision_apagar */
  motivo_codigo: string;
  /** Mínimo 20 caracteres */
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
  /** Solo lo usa el rifador */
  responde_a?: number | null;
}

export interface CuerpoCorte {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface CuerpoDecision {
  accion: "detener" | "seguir_esperando" | "reenviar" | "suspender";
  motivo: string;
  /** Solo para «seguir_esperando» */
  hasta?: string | null;
}

export interface CuerpoEjemplo {
  /** Códigos de categoría que le gustan */
  categorias?: string[];
  municipio?: string | null;
  departamento?: string | null;
}

export interface CuerpoEncender {
  modo?: "encendida" | "observacion";
  /** Lista revision_encender */
  motivo_codigo: string;
  /** Qué se corrigió (mínimo 20 caracteres) */
  explicacion: string;
}

export interface CuerpoFijar {
  /** Vacío: ninguno */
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
  /** Opcional: hasta 80 caracteres, sin teléfonos ni enlaces */
  titulo_video?: string | null;
  /** 1 a 150 caracteres, sin teléfonos ni enlaces */
  texto: string;
  /** 15 a 60 segundos */
  duracion_segundos: number;
  /** Ancho en píxeles (vertical 9:16) */
  ancho: number;
  /** Alto en píxeles */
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
  /** 3 a 20 caracteres: letras, números, espacios, punto o guion; único */
  alias?: string | null;
  /** Referencia ARC-… de POST /archivos (propósito foto_perfil); vacío quita */
  foto_ref?: string | null;
}

export interface CuerpoPesos {
  gusto: number;
  cierra_pronto: number;
  interesa: number;
  nueva: number;
  /** Sigue al rifador. Si falta, queda el de hoy */
  siguiendo?: number | null;
  variedad: number;
  /** Lista configuracion */
  motivo_codigo: string;
  motivo_detalle?: string | null;
}

export interface CuerpoPreferencias {
  /** Aprender de lo que hago */
  aprender?: boolean | null;
  cierran_pronto?: boolean | null;
  nuevas?: boolean | null;
  /** Uno de cada diez, de algo distinto a lo de siempre */
  distinto?: boolean | null;
}

export interface CuerpoPregunta {
  /** 10 a 280 caracteres, sin teléfonos, correos ni enlaces */
  texto: string;
}

export interface CuerpoPremios {
  /** Puede ir vacío si solo cambia el tipo de video */
  premios?: PartePremio[];
  /** Tipo de video. Si no viene, no se toca */
  formato?: string | null;
}

export interface CuerpoPrivacidad {
  mostrar_foto?: boolean | null;
  mostrar_intereses?: boolean | null;
  mostrar_siguiendo?: boolean | null;
  mostrar_premios?: boolean | null;
  /** La ciudad de tu cuenta, en tu perfil */
  mostrar_ciudad?: boolean | null;
  /** Tus grupos; cuáles, con PATCH /conversaciones/{id}/ajustes */
  mostrar_grupos?: boolean | null;
  /** Las rifas en las que vas, nunca tus números ni cuánto gastas */
  mostrar_rifas?: boolean | null;
  quien_escribe?: "todos" | "seguidos" | "nadie" | null;
}

export interface CuerpoPrograma {
  /** Con zona horaria */
  para: string;
}

export interface CuerpoPropuesta {
  respuesta: "si" | "no" | "ignorada";
}

export interface CuerpoPrueba {
  items: Record<string, boolean>;
  notas?: string | null;
}

export interface CuerpoRechazo {
  /** Uno o más códigos de la lista rechazo_video */
  motivos: string[];
  /** La ve el rifador tal cual (mínimo 20 caracteres) */
  nota_rifador: string;
  /** Solo el equipo */
  nota_interna?: string | null;
}

export interface CuerpoReprogramacion {
  /** Acto de la autoridad que autoriza la nueva fecha. Obligatorio en rifas autorizadas; no va en las «Verificada por Clover» */
  acto?: string | null;
  /** Dentro de la franja horaria del sorteo, hora de Colombia */
  nueva_fecha: string;
  /** Obligatorio en las «Verificada por Clover» (mínimo 10 caracteres) */
  motivo?: string | null;
}

export interface CuerpoRespuesta {
  /** 1 a 500 caracteres, sin teléfonos ni enlaces */
  texto: string;
}

export interface CuerpoSalir {
  /** Avisarles a los seguidores */
  avisar?: boolean;
}

export interface CuerpoSenal {
  hacia: "principal" | "alterna";
}

export interface CuerpoSimular {
  pieza: "sello" | "gna" | "senal";
  falla?: "sin_respuesta" | "caida" | "vuelve";
  /** Sello: cuántos envíos fallan */
  veces?: number;
  /** Señal: rifa del sorteo */
  rifa?: string | null;
  senal?: "principal" | "alterna";
}

export interface CuerpoSolicitudReprogramacion {
  /** Nueva fecha y hora, dentro de la franja del sorteo */
  fecha_propuesta?: string | null;
  motivo?: string | null;
}

export interface CuerpoTerritorio {
  alcance: "nacional" | "departamental" | "municipal";
  /** Códigos DANE de 2 cifras */
  departamentos?: string[];
  /** Códigos DANE de 5 cifras (alcance municipal) */
  municipios?: string[];
  /** De dónde sale (resolución, operador…) */
  fuente?: string | null;
}

export interface CuerpoTipo {
  tipo_sorteo: "loteria" | "gna";
}

export interface CuerpoVideo {
  /** Rifa propia en venta (RF-…) */
  rifa_codigo: string;
  /** Opcional: hasta 80 caracteres, sin teléfonos ni enlaces */
  titulo_video?: string | null;
  /** 1 a 150 caracteres, sin teléfonos ni enlaces */
  texto: string;
  /** 15 a 60 segundos */
  duracion_segundos: number;
  /** Ancho en píxeles (vertical 9:16) */
  ancho: number;
  /** Alto en píxeles */
  alto: number;
  /** Referencia ARC-… de POST /archivos con propósito video_contenido */
  archivo_ref: string;
  /** ARC-… con propósito portada_video (opcional) */
  portada_ref?: string | null;
  /** Segundo del video elegido como portada (opcional) */
  portada_segundo?: number | null;
  /** En un combo, los premios que salen (`plan_premios.premios[].id`). Vacía: sale otra cosa de la rifa. Lo confirma quien revisa el video */
  premios?: string[] | null;
}

export interface CuerpoVista {
  /** Hasta qué segundo del video llegó (se guarda el mayor) */
  segundos?: number;
  /** «deslizo»: pasó al siguiente video. Con menos de 3 segundos, baja un poco ese tema */
  salida?: "deslizo" | "otra" | null;
  /** En un combo, el premio al que saltó: de los intereses, la vista cuenta solo para ese */
  premio_id?: string | null;
}

export interface CuerpoVistas {
  /** En el orden en que los vio */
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
  /** La que dijo `GET /reservas/{reserva_id}/pagos/formulario` */
  pasarela: string;
  /** Aceptó los términos de la pasarela y el uso de sus datos */
  acepta: true;
  /** Tarjeta: el código */
  token?: string | null;
  cuotas?: number;
  /** Nequi */
  celular?: string | null;
  /** PSE: `codigo` del banco */
  banco?: string | null;
  persona?: "natural" | "juridica";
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
  medio?: "nequi" | "daviplata" | "llave" | "cuenta" | null;
  numero?: string | null;
  llave?: string | null;
  banco?: string | null;
  tipo_cuenta?: "ahorros" | "corriente" | null;
  titular?: string | null;
  /** Del titular; solo con cuenta de banco */
  documento?: string | null;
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
  /** Dirección de residencia */
  direccion?: string | null;
  /** La persona declara si es (o fue hace poco) expuesta políticamente */
  expuesta_politicamente?: boolean | null;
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
  /** Dirección de residencia. Solo la ve la persona */
  direccion?: string | null;
  /** null: no lo ha declarado */
  expuesta_politicamente?: boolean | null;
}

/** Lo propio de cada tipo de premio. Lo que no aplica se deja vacío. */
export interface DatosPremioEntrada {
  area_m2?: number | null;
  habitaciones?: number | null;
  barrio?: string | null;
  ciudad?: string | null;
  /** No la ven los compradores */
  matricula_inmobiliaria?: string | null;
  /** «No tiene hipoteca, embargos ni deudas» */
  sin_deudas?: boolean | null;
  /** No paga administración: solo pide el predial */
  sin_administracion?: boolean | null;
  color?: string | null;
  /** Los premios son nuevos: false no se acepta */
  nuevo?: boolean | null;
  incluye?: ("matricula" | "soat" | "impuesto_rodamiento")[] | null;
}

export interface Decision {
  /** Fraude: descartar | bloquear | escalar. Chat: mantener_bloqueo | levantar_bloqueo | escalar */
  decision: string;
  /** Cuentas a bloquear (códigos US-…); solo de la alerta */
  usuarios?: string[];
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** Al escalar: cumplimiento | finanzas | operaciones */
  area?: string | null;
  pausar_entrega_rifa?: string | null;
  mensaje_al_usuario?: string | null;
  /** Código US-… de quien recibe el mensaje */
  mensaje_para?: string | null;
  /** Queda en Sanciones hasta que la apruebe otra persona: `decision_datos.advertencia` */
  proponer_advertencia?: boolean;
  /** Código US-… de la alerta. En un chat, sin él va a quien escribió el mensaje */
  advertencia_para?: string | null;
  nota?: string | null;
}

/** Aprobar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_certificado`. */
export interface DecisionCertificado {
  decision: "aprobar" | "devolver";
  motivo_codigo?: string | null;
  /** Lo lee el rifador */
  motivo_detalle?: string | null;
}

export interface DecisionCertificadoRespuesta {
  mensaje: string;
  certificado: CertificadoPanel;
}

/** Confirmar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_cuenta_bancaria`. */
export interface DecisionCuenta {
  decision: "confirmar" | "devolver";
  motivo_codigo?: string | null;
  /** Lo lee el rifador */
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
  decision: "aprobar" | "devolver" | "rechazar";
  motivo?: string | null;
  /** Lo que ve el rifador en R13 «Qué corregir» */
  observaciones?: string | null;
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** Al devolver */
  motivos?: string[] | null;
  /** Obligatorias al aprobar una rifa «verificada»: las de `comprobaciones` en el detalle */
  comprobaciones?: ComprobacionEntrada[] | null;
}

/** Rechazar pide un motivo de `GET /admin/motivos?lista=rechazar_foto`. */
export interface DecisionFoto {
  decision: "aprobar" | "rechazar";
  motivo_codigo?: string | null;
  /** Solo lo lee el equipo. Obligatorio si la revisión automática frenó */
  motivo_detalle?: string | null;
}

export interface DecisionIntento {
  nota: string;
  decision: "otra_persona" | "misma_persona";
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
  expira_en: string;
  segundos_restantes: number;
  temporizador_texto: string;
  con_dueno: boolean;
  compra: ResumenCompra;
  medios_pago: MedioPago[];
  pago: PagoResumido | null;
  creada_en?: string | null;
}

export interface DevolucionTransferencia {
  estado: "falta_llave" | "en_tramite" | "devuelta";
  valor: number;
  valor_texto: string;
  /** Tapada, como «300•••567»: a cuál se le devuelve */
  llave?: string | null;
}

/** A4 · «Devolver un premio»: el rifador corrige solo esos. Motivos de la lista `devolver_rifa`. */
export interface DevolverPremiosEntrada {
  /** Los `id` de los premios que se devuelven */
  premios: string[];
  motivos: string[];
  /** El mensaje para el rifador */
  motivo_detalle: string;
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
  /** Con «web»: ver GET /avisos/navegador */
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

export interface DocumentoCompleto {
  tipo: string;
  numero: string;
  terminado_en: string;
  visto_en: string;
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
  /** Lo que subiste: se baja con GET /archivos/{archivo_ref}/contenido. null si no hay */
  archivo_ref?: string | null;
  /** Lo último que mandaste para reemplazarlo. null si ya se aprobó o no has mandado */
  renovacion?: RenovacionDocumento | null;
}

export interface DocumentoSalida {
  clave: string;
  titulo: string;
  /** Qué trae o, si todavía no se puede bajar, por qué */
  detalle: string;
  formatos: string[];
  disponible: boolean;
  /** En el primer formato. Los otros: la misma ruta con otra extensión */
  ruta: string;
}

export interface DocumentosRespuesta {
  items: DocumentoRifador[];
  total: number;
}

export interface EnlaceAviso {
  /** Nombre estable de la pantalla (para las apps del celular) */
  pantalla: string;
  /** Ruta de la web de esa app, lista para usar */
  ruta: string;
  /** Códigos e ids que pide la pantalla: boleto, rifa, conversacion… */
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
  /** Comisión que sale de lo vendido (verificada) */
  comision_descontada?: number;
  /** Impuesto del premio, si lo paga el rifador */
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
  creado_en: string;
  resuelto_en: string | null;
  url_pasarela: string | null;
}

export type EstadoMuestra = "pendiente" | "bien" | "error";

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
  videollamada?: VideollamadaRifador | null;
  intento: number;
  enviada_en: string | null;
  resuelta_en: string | null;
}

export type Evento = "ingreso" | "cierre" | "bloqueo" | "cambio_datos" | "reserva" | "compra" | "anulacion" | "premio";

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
  tipo: Tipo;
  /** Lo que hizo quien compra; null en lo demás */
  evento: Evento | null;
  origen: Origen;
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
  tipo: Tipo;
  /** Lo que hizo quien compra; null en lo demás */
  evento: Evento | null;
  origen: Origen;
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

export interface EvidenciaGarantia {
  texto: string | null;
  fecha: string | null;
}

/**
 * Un papel de un premio. `datos` según el tipo: factura (a_nombre_de, valor, fecha, numero_factura), serial (vin
 * de 17 caracteres en carros y motos; serial o imei en lo demás), tradicion (fecha, a_nombre_de, sin_limitaciones),
 * avaluo (fecha, valor, registro_avaluador) y paz_y_salvo (cubre: administracion, predial; vigente_hasta).
 */
export interface EvidenciaPremioEntrada {
  tipo: "factura" | "serial" | "propiedad" | "tradicion" | "avaluo" | "paz_y_salvo";
  archivo_ref: string;
  datos?: Record<string, unknown>;
}

export interface EvidenciaSalida {
  id: string;
  /** De qué premio es. null en el video */
  premio_id?: string | null;
  tipo: string;
  archivo_ref: string;
  datos: Record<string, unknown>;
  /** Solo en la factura. null: nadie la ha leído */
  lectura?: LecturaFactura | null;
  orden: number;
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
  /** En un combo, de cuál premio es */
  premio_id?: string | null;
}

export interface Fecha {
  elegir_en: string;
}

/** La fecha de una rifa con lotería: lo que propone Clover, lo pedido y lo que ya cambió. */
export interface FechaDelSorteo {
  vigente: string | null;
  cierre_ventas_en: string | null;
  /** Con autorización, el cambio lleva acto y dos firmas */
  con_autorizacion: boolean;
  propuesta: PropuestaFecha | null;
  pendiente: AprobacionSalida | null;
  puedes_cambiar: boolean;
  razon: string | null;
  compradores: number;
  /** Los días en que juega la lotería, ya corridos por los festivos. Otro día se puede, con advertencia */
  dias_de_juego: string[];
  cambios: CambioFecha[];
}

export interface FechaSalida {
  fecha: string;
  sorteo_en: string;
  cierre_ventas_en: string;
  /** El día de siempre, si un festivo lo movió: la lotería juega en `fecha` */
  en_vez_de?: string | null;
  /** El festivo que lo movió («Año Nuevo») */
  festivo?: string | null;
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
  /** Ruta de cada foto, en el orden de `fotos` */
  fotos_url?: string[];
  /** Solo dice si subió video. Para verlo, `video_premio` */
  video: string | null;
  /** null: no hay video, o se está preparando */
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
  nivel_garantias: "verificada" | "cinco_garantias";
  /** null en «verificada» */
  numero_autorizacion: string | null;
  rifador: RifadorFicha;
  reglas: Regla[];
  juego_responsable: string;
  /** Varios premios para la misma persona */
  es_combo?: boolean;
  /** Uno por uno; el primero es la portada */
  premios?: PremioPublico[];
  /** En un combo: «3 premios por $ 220.000.000» */
  suma_texto?: string | null;
  /** En un combo: «Una persona gana los 3» */
  quien_gana_texto?: string | null;
  /** Si la rifa dice quién paga los gastos */
  gastos?: GastosPublicos | null;
  /** Código público del rifador («US-100214») */
  rifador_id?: string | null;
  /** Cifras con que se muestra un número: 0427 → 4 */
  ancho_numero?: number | null;
  /** La regla del tamaño usa la serie del premio mayor */
  usa_serie?: boolean;
  /** Cifras del resultado que cuentan para ganar */
  cifras_ganadoras?: number | null;
  /** Preguntas visibles de la rifa (C20; 0 sin la capa social) */
  preguntas?: number;
  categoria_codigo?: string | null;
  grupo?: string | null;
  /** Boletos por compra como mínimo. 1: sin mínimo */
  compra_minima?: number;
  /** El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima` */
  compra_minima_vigente?: number;
  /** Lo que cuesta la compra mínima, en pesos */
  pago_minimo?: number | null;
  lugar: LugarSalida;
  /** Si se vende donde está la persona. null: no sabemos dónde está */
  puede_comprar_aqui?: boolean | null;
  tu_lugar: LugarPersonaSalida;
  /** En pausa (o con autoexclusión y un boleto de esta rifa) se puede leer, pero no comprar. Con autoexclusión y sin boleto: 403 RIFAS_OCULTAS */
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
  /** al_liquidar: se descuenta de lo vendido, no se paga ahora */
  momento?: "por_adelantado" | "al_liquidar";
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
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: "loteria" | "gna";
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
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades */
  autoriza?: AutoridadSalida | null;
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
  tipo?: Tipo[];
  evento?: Evento[];
  origen?: Origen[];
}

export interface Firma {
  /** El código de 4 dígitos */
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
  /** Tarjeta: con ella la app le pide el código */
  llave_publica?: string | null;
  /** Tarjeta: a dónde la manda la app */
  tarjetas_url?: string | null;
  bancos?: BancoPse[];
  /** Daviplata: «C.C. *4821», la cédula que paga */
  documento?: string | null;
}

export interface FotosDocumento {
  /** Referencias ARC-… de POST /archivos con proposito=documento_registro (frente y, si hay, reverso) */
  archivos: string[];
}

export interface FuenteDeLectura {
  fuente: number;
  nombre: string;
  /** La dirección que abre una persona */
  pagina: string | null;
  /** Falso: falta el permiso por escrito o no hay cómo leerla */
  lee_sola: boolean;
  ultimo_intento_en: string | null;
  falla: string | null;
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
  /** El alias, hasta que se verifica su identidad */
  nombre_publico: string;
  /** Titular nominativo del boleto; null hasta que se verifica */
  nombre_completo: string | null;
  ciudad: string | null;
  /** En qué va la identidad de quien ganó. «pendiente» también si está en revisión o si muestra su cédula el día de la entrega: lo dice `verificacion_identidad_texto` */
  verificacion_identidad: "pendiente" | "verificada" | "rechazada";
  verificacion_identidad_texto: string;
  resultado_publicado_en: string | null;
  /** Cuándo le avisamos que ganó */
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
  /** cumplida (con evidencia) · pendiente (llega cuando avance el trámite) · no_aplica (su nivel no la tiene) */
  estado: "cumplida" | "pendiente" | "no_aplica";
}

/** C3 · Garantías: siempre las cinco, cada una con su estado real. */
export interface GarantiasSalida {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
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
  clave: "impuesto" | "escritura" | "traspasos";
  titulo: string;
  detalle: string;
  monto: number | null;
}

export interface GastosEntrada {
  quien_paga: "rifador" | "ganador";
}

/** «Gastos e impuestos»: quién los paga y cuánto es el impuesto. */
export interface GastosPublicos {
  quien_paga: "rifador" | "ganador";
  texto: string;
  impuesto: number;
}

export interface GastosSalida {
  quien_paga: "rifador" | "ganador" | null;
  impuesto_pb: number;
  impuesto: number;
  filas: GastoFila[];
  /** «Los paga el rifador: escritura, registro, traspasos e impuesto del premio.» */
  texto: string | null;
  nota: string;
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
  /** La foto del premio (ARC-…), por GET /archivos/{referencia}/contenido */
  portada: string | null;
  estado: string;
  estado_visible: string;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias: string | null;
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

export interface IdiomaSalida {
  codigo: string;
  /** En su propio idioma: «Português» */
  nombre: string;
}

export interface ImagenVerificacion {
  codigo: "cedula_frente" | "cedula_reverso" | "selfie";
  /** «borrada»: pasó el plazo para guardarla; «reservada»: existe, pero no te toca verla */
  estado: "disponible" | "borrada" | "sin_foto" | "reservada";
  /** Solo si está disponible: se abre en `/archivos/{ref}/contenido` */
  referencia: string | null;
  tomada: string | null;
}

export interface ImpuestoSimulado {
  quien_paga: "rifador" | "ganador";
  porcentaje_pb: number;
  monto: number;
  nota: string;
}

export interface InfoEntorno {
  entorno: string;
  es_ensayo: boolean;
  banda: Banda;
  modo_operador: string;
  hora_servidor: string;
  reloj_desplazado: boolean;
  version: string;
  /** false cuando no hay quien mande SMS: esconder el ingreso por celular */
  ingreso_celular?: boolean;
  /** Nivel con que se envían las rifas nuevas: «verificada» o «cinco_garantias» */
  nivel_garantias_defecto: string;
  /** false: la plataforma todavía no tiene operador que autorice */
  hay_operador: boolean;
  /** El país donde se vende hoy */
  pais?: string;
  /** La moneda de todos los montos (ISO) */
  moneda?: string;
  zona_horaria?: string;
  /** Idiomas que se pueden elegir */
  idiomas?: string[];
  /** true: reservar y pagar responden VENTAS_SUSPENDIDAS */
  ventas_suspendidas?: boolean;
  /** Texto para mostrar mientras estén suspendidas */
  aviso_ventas?: string | null;
  /** true: se paga en la página de la pasarela (url_pasarela) */
  pago_externo?: boolean;
}

export interface IngresoPanel {
  /** Usuario del panel («agomez») o correo */
  usuario: string;
  contrasena: string;
}

/** R6 · Inicio del rifador. */
export interface InicioRespuesta {
  /** La del país de la cuenta (ISO): en la que ve sus montos */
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
  /** Correo o celular con indicativo: +573000000000 */
  contacto: string;
  nota: string | null;
  invitado_en: string;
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
  lado: "frente" | "respaldo";
}

export interface LadoSalida {
  archivo: string;
  lado: "frente" | "respaldo";
  /** Siempre true: si no sirve, responde 422 DOCUMENTO_NO_SIRVE y borra la foto */
  sirve: boolean;
}

export interface Lectura {
  /** Secuencia hasta la que leyó; vacío = todo */
  hasta?: number | null;
}

/** Lo que dice la certificación, para llenar el formulario. Lo que no se leyó con seguridad va en null. */
export interface LecturaCertificacion {
  /** Falso si el servidor no lee documentos (entorno de pruebas) */
  leida: boolean;
  /** Tal como está en la lista de bancos */
  banco: string | null;
  tipo: "ahorros" | "corriente" | null;
  /** Completo: lo acaba de subir su dueño. No se guarda */
  numero: string | null;
  expedida: string | null;
}

export interface LecturaCorte {
  fecha?: string | null;
}

export interface LecturaDelSorteo {
  duda: "no_coinciden" | "una_fuente" | "sin_lectura" | "otro_dia" | "por_confirmar" | null;
  titulo: string | null;
  decidir_antes: string | null;
  /** El día en que jugó la lotería, si no es el de la rifa */
  jugo_el: string | null;
  fuentes: FuenteDeLectura[];
  opciones: OpcionDeResultado[];
}

/** Lo que dice la factura. `revisiones`: comprador, valor, producto y serial frente a lo que escribiste. */
export interface LecturaFactura {
  numero: string | null;
  fecha: string | null;
  vendedor: string | null;
  vendedor_nit: string | null;
  total: number | null;
  /** El que trae la factura, para no copiarlo a mano. null si no es claro */
  serial: string | null;
  motor: string | null;
  /** Para comprobarla en la página de la DIAN, con su CUFE */
  enlace_dian: string | null;
  revisiones: LecturaPapel[];
  /** Por qué no se pudo leer; null si se leyó */
  motivo?: string | null;
}

/** Una línea de lo que se leyó del certificado frente a lo que escribió el rifador. */
export interface LecturaPapel {
  clave: string;
  texto: string;
  estado: "coincide" | "no_coincide" | "sin_leer";
  /** Lo que dice el papel, si hace falta mostrarlo */
  dice?: string | null;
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

export interface LecturaSerial {
  /** IMEI, chasis o número de serie. null: no se alcanzó a leer */
  serial: string | null;
  /** Solo en motos y carros, si sale en la foto */
  motor: string | null;
  /** null: no hay factura, o no trae serial */
  en_factura: "coincide" | "no_coincide" | "sin_leer" | null;
}

export interface LeerFacturaEntrada {
  archivo_ref: string;
  /** En un combo, de qué premio es */
  premio_id?: string | null;
  /** El que ya escribiste, si lo hay */
  serial?: string | null;
}

export interface LeerFacturaSalida {
  /** null: no se leyó y la mira una persona */
  lectura: LecturaFactura | null;
}

export interface LeerSerialEntrada {
  archivo_ref: string;
  /** En un combo, de qué premio es */
  premio_id?: string | null;
  /** La factura ya subida, para comparar */
  factura_ref?: string | null;
}

export interface LeerSerialSalida {
  /** null: nadie la leyó */
  lectura: LecturaSerial | null;
}

export interface LimitePuesto {
  estado: "libre" | "pausa" | "autoexclusion";
  /** La del país de la cuenta. Los límites, el gasto y los valores rápidos van en ella */
  moneda: string;
  gastado: GastadoSalida;
  /** Lo de los últimos 30 días, para elegir un límite sabiendo cuánto gasta */
  ultimo_mes: number;
  en_reserva: number;
  mes: MesSalida;
  /** Vacío: no tiene. Toda cuenta empieza sin límites */
  limites: LimiteSalida[];
  /** Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta */
  falta_en_esta_moneda: boolean;
  pausa: PausaSalida | null;
  autoexclusion: AutoexclusionSalida | null;
  opciones: OpcionesSalida;
  /** Gasta más de cierta cifra y no tiene límite */
  preguntar_limite: PreguntaSalida | null;
  linea_ayuda: string;
  /** Boletos que siguen en juego */
  por_sortear: number;
  resultado: "puesto" | "bajado" | "en_espera";
  /** Los más cortos que quedaban por encima y bajaron con él */
  tambien_bajaron: ("dia" | "semana" | "mes")[];
}

export interface LimiteSalida {
  periodo: "dia" | "semana" | "mes";
  moneda: string;
  valor: number;
  /** Pagado más lo que está en reserva */
  lleva: number;
  en_reserva: number;
  queda: number;
  porcentaje: number;
  renueva_en: string;
  renueva_texto: string;
  desde: string;
  /** Hasta entonces se puede bajar, pero no subir ni quitar */
  obligatorio_hasta: string | null;
  /** Subirlo o quitarlo, en espera */
  cambio: CambioSalida | null;
}

export interface LiquidacionSalida {
  rifa_codigo: string;
  rifa_nombre: string | null;
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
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
  calculada_en: string;
  linea_desembolso?: HitoSorteo[];
  doble_aprobacion?: DobleAprobacion | null;
  cuenta_destino?: CuentaDestino | null;
}

export interface ListaDocumentos {
  documentos: DocumentoSalida[];
}

export interface Llamada {
  resultado: "va_a_entregar" | "no_va_a_entregar" | "no_contesto";
  /** Qué dijo. Obligatoria si contestó */
  nota?: string | null;
}

export interface LlaveDeLaPersona {
  /** A qué llave suya se le devuelve: celular, correo, documento o la que empieza por @ */
  llave?: string | null;
}

export interface LlaveNavegador {
  /** `applicationServerKey` para `pushManager.subscribe`. null: las webs no reciben notificaciones */
  llave: string | null;
}

export interface LlaveNueva {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  llave: string;
  titular: string;
  banco: string;
  /** Últimos 4 de la cuenta, si el banco avisa con ella */
  cuenta_final?: string | null;
  /** Lo que trae el QR del banco, tal cual */
  qr?: string | null;
}

/** Dónde se vende la rifa. Queda fijo al publicar. */
export interface LugarEntrada {
  tipo: "municipio" | "departamento" | "pais";
  /** Códigos DANE: 5 cifras por municipio o 2 por departamento. Vacío en todo el país */
  codigos?: string[];
  /** Por ahora solo Colombia */
  pais?: string;
}

export interface LugarNombre {
  /** Código DANE: 5 cifras el municipio, 2 el departamento */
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
  /** consulta, registro, dispositivo, reserva o desconocido */
  origen: string;
}

/** Dónde se vende la rifa. */
export interface LugarSalida {
  tipo: "municipio" | "departamento" | "pais";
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
  /** Hasta 2.000 caracteres */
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
  creado_en: string;
}

export interface MensajeComprador {
  rifa_codigo: string;
  texto: string;
}

export interface MensajeHilo {
  autor: "comprador" | "rifador";
  texto: string;
}

export interface MensajePanel {
  texto: string;
  /** Nota del equipo: el usuario no la ve */
  interno?: boolean;
  /** Deja el caso «esperando al usuario» */
  esperar_usuario?: boolean;
}

export interface MensajeSalida {
  id: string;
  orden: number;
  rol: "usuario" | "asistente" | "equipo";
  autor: Autor;
  texto: string;
  /** Tarjetas armadas por el servidor; ver ENTREGA.md */
  bloques: Record<string, unknown>[];
  sugerencias: string[];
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
  /** Versiones vigentes que esta persona no ha aceptado */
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
  /** Por qué, con al menos 10 caracteres */
  motivo: string;
}

export interface MotivoParaVer {
  motivo_codigo: string;
  /** Qué va a hacer con los datos: mínimo 20 caracteres */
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
  /** Municipio, Área no municipalizada o Isla */
  tipo: string;
  /** Cabecera municipal */
  latitud: number;
  longitud: number;
}

export interface NoLlego {
  motivo: "no_veo" | "llego_menos" | "datos_mal" | "otra";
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
  pedida_en: string;
  pedida_por: app__modulos__sorteos__esquemas__PersonaPanel | null;
  nota: string | null;
}

export interface NuevaConversacion {
  app: "compradores" | "rifadores";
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
  dias?: 1 | 7 | 30 | null;
}

export interface NuevoGrupo {
  nombre: string;
  descripcion?: string | null;
  foto_ref?: string | null;
  /** uuid o código de las personas a invitar */
  invitar?: string[];
  enlace_activo?: boolean;
  entrada?: "invitacion" | "seguidores";
  /** Sale en la búsqueda y cualquiera puede pedir entrar */
  publico?: boolean;
  /** Grupo de interés del catálogo; obligatoria si es público */
  categoria?: string | null;
}

export interface NuevoInvitado {
  /** Correo, o celular de 10 cifras */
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
  /** Mi reserva sin pagar que lo tiene apartado */
  reserva_id?: string | null;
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
  /** Optativa: boletos que hay que llevar como mínimo en una compra. null o 1: sin mínimo */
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
  /** Dónde abrir: el primer bloque con números disponibles. null si no queda ninguno */
  bloque_sugerido?: Bloque | null;
  mios: number[];
  max_numeros_por_compra: number;
  /** Boletos por compra como mínimo. 1: sin mínimo */
  compra_minima?: number;
  /** El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima` */
  compra_minima_vigente?: number;
  /** Lo que cuesta la compra mínima, en pesos */
  pago_minimo?: number;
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
  /** Boletos por compra como mínimo. 1: sin mínimo */
  compra_minima?: number;
  compra_minima_detalle: CompraMinimaSalida;
}

/** Un número de mi rifa. Sin nombre, documento ni contacto de quien lo compró. */
export interface NumeroVendido {
  numero: number;
  /** «0427», con el ancho del tamaño de la rifa */
  texto: string;
  /** disponible | reservado | vendido */
  estado: string;
  /** Alias de quien lo compró, o «Comprador» si no tiene. null si no se vendió */
  alias: string | null;
  comprado_en: string | null;
}

export interface OcultoSalida {
  motivo: "pausa" | "autoexclusion";
  /** Vacío: sin fecha */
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
  /** Vacío: ese número no se vendió */
  titular: string | null;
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

export interface OpcionPausa {
  horas: number;
  nombre: string;
  hasta: string;
  texto: string;
}

export interface OpcionPlazo {
  plazo: "6_meses" | "1_ano" | "sin_fecha";
  nombre: string;
  hasta: string | null;
  minimo_hasta: string;
  texto: string;
}

/** El orden de los premios. El primero es la portada. */
export interface OrdenPremiosEntrada {
  /** Los `id` de todos los premios, en orden */
  premios: string[];
}

export type Origen = "persona" | "rifador" | "comprador" | "asistente" | "regla" | "sistema";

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

/** Pagina[AvisoSalida] */
export interface Pagina_AvisoSalida_ {
  items: AvisoSalida[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[CertificadoPanel] */
export interface Pagina_CertificadoPanel_ {
  items: CertificadoPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[CompradorDeRifa] */
export interface Pagina_CompradorDeRifa_ {
  items: CompradorDeRifa[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[CuentaBancariaPanel] */
export interface Pagina_CuentaBancariaPanel_ {
  items: CuentaBancariaPanel[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[CuentaRegistrada] */
export interface Pagina_CuentaRegistrada_ {
  items: CuentaRegistrada[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[dict[str, Any]] */
export interface Pagina_dict_str__Any__ {
  items: Record<string, unknown>[];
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

/** Pagina[ProximoSorteo] */
export interface Pagina_ProximoSorteo_ {
  items: ProximoSorteo[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

/** Pagina[RifadorHallado] */
export interface Pagina_RifadorHallado_ {
  items: RifadorHallado[];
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

/** Pagina[RifaHallada] */
export interface Pagina_RifaHallada_ {
  items: RifaHallada[];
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

/** Pagina[VideollamadaPanel] */
export interface Pagina_VideollamadaPanel_ {
  items: VideollamadaPanel[];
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
  /** Solo con `medio: bre_b` */
  transferencia?: Transferencia | null;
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

/** Solo para el panel: en público, nombrar a la autoridad sugiere que respalda las rifas «Verificada por Clover». */
export interface PaisPanel {
  /** ISO de 2 letras */
  codigo: string;
  nombre: string;
  /** false: todavía no se puede elegir */
  activo: boolean;
  /** ISO de 3 letras */
  moneda: string;
  moneda_simbolo: string;
  moneda_decimales: number;
  zona_horaria: string;
  indicativo: string;
  /** El idioma en que valen los textos legales y el reglamento */
  idioma_legal: string;
  /** Línea pública de salud mental de ese país */
  linea_ayuda: string;
  /** Quien vigila las rifas en ese país. null: sin definir */
  autoridad: string | null;
  /** Cuántas personas pidieron «Avísame cuando abran» */
  interesados: number;
}

export interface PaisSalida {
  /** ISO de 2 letras */
  codigo: string;
  nombre: string;
  /** false: todavía no se puede elegir */
  activo: boolean;
  /** ISO de 3 letras */
  moneda: string;
  moneda_simbolo: string;
  moneda_decimales: number;
  zona_horaria: string;
  indicativo: string;
  /** El idioma en que valen los textos legales y el reglamento */
  idioma_legal: string;
  /** Línea pública de salud mental de ese país */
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
  /** Solo en la factura. null: nadie la ha leído */
  lectura?: LecturaFactura | null;
  subido_en: string | null;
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
  /** De los de `medios_pago`, los que hoy cobra alguna pasarela: los que se le ofrecen a quien compra */
  medios_que_se_cobran: string[];
  tamanos_rifa: TamanoSalida[];
}

export interface Parecidas {
  /** otras: nada se parece; van las del sorteo más cercano y no se les dice parecidas */
  son: "parecidas" | "otras";
  rifas: RifaHallada[];
  rifadores: RifadorHallado[];
}

export interface PartePremio {
  premio_id: string;
  aparece?: boolean;
  desde?: number | null;
  hasta?: number | null;
  /** Código. Si no viene, no se toca; null: no se sabe */
  producto?: string | null;
  /** Código. Si no viene, no se toca; null: no se sabe */
  marca?: string | null;
}

export interface PasarCaso {
  /** Usuario del panel o código US-…. Sin él, queda a tu nombre */
  responsable?: string | null;
  /** Lista «pasar_caso» */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
}

export interface Paso {
  quien: PersonaRef | null;
  cuando: string | null;
}

export interface PasoDeHistorial {
  cuando: string;
  /** Vacío: lo hizo Clover */
  quien: app__modulos__sorteos__esquemas__PersonaPanel | null;
  que: string;
}

export interface PasoEntrada {
  paso: "frente" | "izquierda" | "derecha" | "cerca";
  /** Referencia ARC-… con proposito=identidad, sin espejo */
  archivo: string;
}

export interface PasoLineaTiempo {
  clave: string;
  titulo: string;
  texto: string;
  estado: "hecho" | "actual" | "pendiente";
  progreso?: Record<string, unknown> | null;
  /** Fecha del paso (ISO), cuando la hay */
  fecha?: string | null;
  /** El paso ya empezó y sigue: «En venta» mientras se vende */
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
  cuando: string | null;
  nota?: string | null;
}

export interface PasoVivienda {
  /** La del documento; en `cita`, la de la notaría */
  fecha: string;
  /** ARC-… en PDF (propósito «acta_entrega»); no va en `cita` */
  archivo_ref?: string | null;
  notaria?: string | null;
  /** Solo en `cita` */
  hora?: string | null;
  /** Número de la escritura o del radicado */
  numero?: string | null;
  /** Obligatorio en `certificado` */
  a_nombre_de_quien_gano?: boolean;
}

export interface Pausa {
  motivo: string;
}

export interface PausaNueva {
  /** Una de `opciones.pausas`. Si ya está en pausa, se suman */
  horas: number;
  origen?: "app" | "web" | "asistente";
}

export interface PausaSalida {
  desde: string;
  hasta: string;
  texto: string;
}

export interface Pedido {
  motivo: "no_entregado" | "otra_cosa" | "danado";
  detalle?: string | null;
  /** Solo la ve el equipo que entrega */
  direccion: string;
}

export interface PedidoAplicar {
  plazo: "6_meses" | "1_ano" | "sin_fecha";
  /** El que la persona le dicta a quien la atiende */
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

export interface PedidoConfirmacion {
  /** Id, código o usuario del panel; de `pueden_confirmar` */
  responsable: string;
  nota?: string | null;
}

export interface PedidoConMotivo {
  motivo_codigo: string;
  motivo_detalle: string;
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

/** A6 · Pedir que una fuente se capture de nuevo. La captura marcada no cuenta para confirmar. */
export interface PedidoNuevaCaptura {
  fuente: 1 | 2;
  nota: string;
}

export interface PedidoNuevo {
  /** Código del usuario (US-100214), correo, celular o cédula */
  usuario: string;
  canal: "correo" | "telefono" | "chat" | "otro";
  /** Lo que dijo la persona, con sus palabras */
  mensaje: string;
  /** Escribió o llamó desde el correo o el celular de la cuenta */
  desde_la_cuenta: boolean;
}

export interface PedidoSugerencias {
  rifa_codigo: string;
  /** Id del módulo de mensajes */
  conversacion_id?: string | null;
  /** Sustituto: últimos mensajes */
  mensajes?: MensajeHilo[];
}

export interface Pendientes {
  A3: ResumenCola;
  A4: ResumenCola;
  A5: ResumenCola;
  A6: ResumenCola;
  /** Finanzas: la misma cifra de `pendientes` de `/admin/finanzas/resumen` */
  A7: ResumenCola;
  aprobaciones: ResumenCola;
  segunda_aprobacion: SegundaAprobacion_Output;
  calculado_en: string;
}

export interface PendienteSalida {
  clave: string;
  titulo: string;
  version: string;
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
  /** Premios entregados dentro del plazo de su rifa. null: aún no ha entregado */
  entregas_a_tiempo?: Cumplimiento | null;
  /** Reclamos de quienes compraron que ya tienen respuesta. null: no ha tenido */
  reclamos_resueltos?: Cumplimiento | null;
  /** null: no ha hecho regalos */
  regalos?: RegalosCumplidos | null;
  /** «03/2025» */
  en_clover_desde: string;
  en_clover_desde_en: string;
  /** «Cali · En Clover desde 03/2025» */
  linea: string;
  cifras_pie: string;
  /** Cuántas personas con cuenta activa lo siguen */
  seguidores: number | null;
  editables: string[];
  mensaje?: string | null;
}

export interface PerfilRifadorRespuesta {
  usuario_id: string;
  /** La del país de la cuenta (ISO): en la que ve sus montos */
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
  verificado_en: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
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
  ultimo_ingreso: string | null;
  segundo_factor: "activo" | "inactivo";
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
  /** Qué cambiar si los premios no llegan al mínimo */
  arreglos: ArregloSalida[];
  entrega_texto: string | null;
}

export interface Plazo {
  hasta: string;
  /** Qué te dijo el rifador */
  que_dijo: string;
}

export interface PlazoElegido {
  plazo: "6_meses" | "1_ano" | "sin_fecha";
}

export interface PolizaDeAseguradora {
  aseguradora: string;
  numero: string;
  valor_asegurado: number;
  vigente_hasta: string;
  /** Referencia ARC-… (propósito «poliza») */
  documento_ref: string;
}

/**
 * R11 · Entrega respaldada: póliza con la aseguradora aliada (se cotiza y se paga en R12), póliza propia o, sin
 * aseguradora, el respaldo de entrega Clover (hasta el tope; se firma en `/rifador/rifas/{codigo}/respaldo`).
 */
export interface PolizaEntrada {
  modo: "aliada" | "propia" | "respaldo";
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
  /** false en «verificada»: el paso R11 no se pide */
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
  /** Recordatorio el día del sorteo */
  sorteos: boolean;
  /** Resultados de mis sorteos (fija: siempre activa) */
  resultados: boolean;
  /** Rifas nuevas según tus intereses */
  novedades_rifas: boolean;
  /** Mensajes nuevos */
  mensajes: boolean;
  /** Premios y entregas (fija: siempre activa) */
  premios?: boolean;
  /** Rifas nuevas de quienes sigo */
  seguidos?: boolean;
  /** Recibir también por correo las rifas nuevas */
  correo?: boolean;
  /** Quien rifa: preguntas en sus rifas */
  preguntas?: boolean;
  /** Quien rifa: respuestas de las revisiones */
  revisiones?: boolean;
  /** Quien rifa: sorteo y entrega */
  sorteo_entrega?: boolean;
  /** Quien rifa: resumen de ventas, cada día a las 20:00 */
  resumen_ventas?: boolean;
  /** Las que no se pueden apagar */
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
  /** 1 es la portada */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene */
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
  /** Valor del premio en pesos */
  valor?: number | null;
  /** Referencias de 3 a 8 fotos; la primera es la portada */
  fotos?: string[] | null;
  /** Referencia del video (opcional) */
  video?: string | null;
}

/** Un premio con todo lo suyo: datos, papeles, reglas y revisión. */
export interface PremioPlan {
  id: string;
  /** 1 es la portada */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene */
  portada_url?: string | null;
  tipo: "vivienda" | "vehiculo" | "articulo";
  descripcion: string | null;
  datos: Record<string, unknown>;
  fotos: string[];
  portada: string | null;
  papeles: PapelPremio[];
  /** «Listo», «Falta el paz y salvo» o «2 de 3» */
  papeles_texto: string;
  /** Nada de este premio impide enviar la rifa */
  listo: boolean;
  estado: "por_revisar" | "aprobado" | "devuelto";
  estado_texto: string;
  revisado_en: string | null;
  motivos: string[];
  /** Qué debe corregir el rifador en este premio */
  observacion: string | null;
  puede_editar: boolean;
  chequeo: ReglaPremio[];
  /** Todas sus reglas cumplen o se aceptaron */
  cumple: boolean;
  /** Días para entregarlo desde que se verifica a quien ganó */
  plazo_dias: number;
}

/** Un premio del combo. Con `?parcial=true` se guarda lo que llegue. */
export interface PremioPlanEntrada {
  nombre?: string | null;
  categoria?: string | null;
  descripcion?: string | null;
  /** En pesos */
  valor?: number | null;
  datos?: DatosPremioEntrada | null;
  /** Referencias de 3 a 8 fotos */
  fotos?: string[] | null;
}

/** Un premio para quien compra. */
export interface PremioPublico {
  id: string;
  /** 1 es la portada */
  orden: number;
  nombre: string | null;
  /** «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT» */
  detalle: string | null;
  categoria: string | null;
  categoria_codigo: string | null;
  valor: number | null;
  valor_texto: string | null;
  /** Ruta de su primera foto; null si no tiene */
  portada_url?: string | null;
  tipo: "vivienda" | "vehiculo" | "articulo";
  descripcion: string | null;
  /** Área, habitaciones, barrio, ciudad, color y qué incluye */
  datos: Record<string, unknown>;
  fotos: string[];
  portada: string | null;
  /** Ruta de cada foto, en el orden de `fotos` */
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
  /** Código estable de la categoría */
  categoria_codigo?: string | null;
  descripcion: string | null;
  valor: number | null;
  fotos: string[];
  portada: string | null;
  /** El archivo como lo subió el rifador */
  video: string | null;
  /** El video listo para verse. null: no hay, o la rifa no se ha enviado a revisión */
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
  fecha: string;
  franja?: string | null;
  hora?: string | null;
  lugar: string;
  quien_entrega: string;
  telefono: string;
  comentario?: string | null;
}

export interface PropuestaFecha {
  antes: string;
  /** Vacío: no se sabe qué hace esa lotería en festivo */
  despues: string | null;
  festivo: string | null;
  loteria: string;
  numero_sorteo: string | null;
  /** La página oficial ya dice que su próximo sorteo es ese día */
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
  /** La persona autorizó comparar su rostro con la cédula */
  biometria_autorizada: boolean;
}

export interface PruebaSalida {
  id: string;
  estado: "abierta" | "completa" | "fallida" | "vencida";
  /** En el orden en que hay que hacerlos; cambia cada vez */
  pasos: ("frente" | "izquierda" | "derecha" | "cerca")[];
  hechos: number;
  siguiente: "frente" | "izquierda" | "derecha" | "cerca" | null;
  /** Al completar: la que se manda como selfie en la verificación */
  selfie_ref: string | null;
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

export interface ReclamoNuevo {
  /** Código de la lista de GET …/tipos (pago, boleto, sorteo, entrega, cuenta, otro…) */
  tipo: string;
  /** Qué pasó: de 20 a 1.000 caracteres */
  descripcion: string;
  rifa_codigo?: string | null;
  /** Pago, boleto o reserva relacionados */
  referencia?: string | null;
  /** Opcional; si falta se toma de la descripción */
  asunto?: string | null;
  /** Hasta 3 referencias ARC-… (propósito adjunto_reclamo) */
  adjuntos?: string[];
}

export interface Recordatorio {
  rifa_codigo: string;
  activo: boolean;
  fecha_sorteo: string | null;
  /** Cuándo sale el aviso; null si no está activo o ya salió */
  avisa_en: string | null;
  texto: string | null;
}

export interface RecordatorioBanco {
  /** Tapado. null: no tiene correo, el enlace queda en la app */
  enviado_a: string | null;
  /** Cuándo le volvemos a recordar, si no la registra antes */
  proximo_en: string | null;
  texto: string;
}

export interface RegaloNuevo {
  /** Si «dinero» se apaga en el panel: 409 REGALO_DINERO_APAGADO */
  tipo: "bono" | "producto" | "dinero";
  nombre?: string | null;
  /** La tienda del bono, o el producto */
  descripcion?: string | null;
  /** Pesos enteros para cada persona */
  valor: number;
  /** Ganadores, hasta 20 */
  cantidad: number;
  /** Foto (propósito «foto_regalo») */
  foto_ref?: string | null;
  /** Hasta cuándo sirve el bono */
  vence_bono?: string | null;
  /** Elegir al confirmar; entonces sobra `elegir_en` */
  ahora_mismo?: boolean;
  /** Antes del cierre de ventas, hora de Colombia */
  elegir_en?: string | null;
  /** «Me comprometo a entregarlo en 3 días y a subir la prueba» */
  acepta: boolean;
  /** Una por intento: repetir el envío no crea dos regalos */
  clave_cliente?: string | null;
}

export interface RegalosCumplidos {
  cumplidos: number;
  total: number;
  /** «5 de 5 a tiempo» */
  texto: string;
}

export interface RegistroGiro {
  /** Pesos enteros: todo lo que falta por girar de esa rifa */
  valor: number;
  /** Día en que salió del banco */
  fecha: string;
  /** La que dio el banco */
  referencia: string;
  /** Referencia ARC-… (propósito «soporte_giro»: PDF, JPG o PNG) */
  soporte_ref: string;
  nota?: string | null;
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
  /** No se alcanzó a leer: lo confirma una persona */
  por_confirmar?: boolean;
}

export interface ReglaPremio {
  clave: string;
  /** Tipo de evidencia de la que sale */
  papel: string | null;
  regla: string;
  dato: string;
  cumple: boolean;
  /** No cumplía y se aceptó con doble aprobación */
  aceptada: boolean;
  /** Se puede pedir que se acepte aunque no cumpla */
  aceptable: boolean;
  /** No se alcanzó a leer: lo confirma una persona */
  por_confirmar?: boolean;
}

export interface Regreso {
  periodo?: "dia" | "semana" | "mes";
  /** Con qué límite vuelve: es obligatorio los primeros meses */
  limite: number;
  codigo: string;
}

export interface RegresoSalida {
  pedido_en: string;
  confirmar_desde: string;
  confirmar_hasta: string;
  se_puede_confirmar: boolean;
  periodo: "dia" | "semana" | "mes";
  limite: number;
  moneda: string;
}

export interface Reloj {
  hora_real: string;
  hora_sistema: string;
  desplazamiento_segundos: number;
}

export interface RenovacionDocumento {
  estado: "en_revision" | "devuelta";
  enviada_en: string;
  /** Por qué se devolvió y qué corregir */
  motivo: string | null;
}

export interface Reporte {
  motivo_codigo: string;
  detalle?: string | null;
}

export interface ReporteAutomatica {
  /** Id en el registro (rifador) */
  registro_id?: string | null;
  /** Id del mensaje automático en el chat, si no tienes el del registro */
  mensaje_id?: string | null;
  motivo_codigo: string;
  detalle?: string | null;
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
  /** PSE y Bancolombia: la página del banco donde se aprueba el pago */
  url_banco?: string | null;
  /** Si se está pagando con la llave Bre-B */
  transferencia?: Transferencia | null;
  /** Daviplata: falta el código del mensaje (`POST /reservas/{id}/pagos/codigo`) */
  pide_codigo?: boolean;
  hubo_cobro?: boolean;
  cobro_texto?: string | null;
  reclamo?: string | null;
  accion?: string | null;
}

export interface ResultadoDevolucion {
  resultado?: "hecha" | "fallida";
  motivo?: string | null;
}

/** Lo que ve una persona en la página, el acta o el video del sorteo. */
export interface ResultadoEscrito {
  nombre_fuente: string;
  numero_premio_mayor: string;
  serie: string;
  evidencia_ref: string;
  /** La página donde lo vio; queda en la bitácora */
  enlace?: string | null;
  numero_sorteo_loteria?: string | null;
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
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
  premios?: PremioBreve[];
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: "loteria" | "gna";
  /** Con número aleatorio: la transacción que trajo el número (GET /rifas/{codigo}/prueba-sorteo tiene la prueba completa) */
  transaccion?: string | null;
  loteria: string;
  /** Página de la lotería con sus resultados; null si no se conoce o no hay lotería */
  resultados_url?: string | null;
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

/**
 * Aprobar o rechazar pide lo mismo que `POST /admin/verificaciones/{id}/decision`. «No asistió» la deja otra vez
 * por agendar.
 */
export interface ResultadoVideollamada {
  resultado: "aprobada" | "rechazada" | "no_asistio";
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  permitir_nuevo_intento?: boolean | null;
  nota?: string | null;
  confirma_revision?: boolean | null;
  personas_distintas?: boolean | null;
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
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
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
  /** «loteria» o «gna» (número aleatorio) */
  tipo_sorteo?: string;
  /** Con número aleatorio dice «Número aleatorio» */
  loteria: string | null;
  loteria_corta: string | null;
  fecha_sorteo: string | null;
  sorteo_texto: string | null;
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
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
  premios?: PremioBreve[];
  /** Solo si el sorteo pasó a otro día */
  cambio_fecha?: CambioFechaPublico | null;
}

/** R12 · Revisa y paga (cinco garantías) o Revisa y envía (verificada). */
export interface ResumenSalida {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
  nivel_nombre: string;
  /** false: se envía con POST …/envio, sin pasarela */
  requiere_pago: boolean;
  /** Solo en «verificada»: todo listo para POST …/envio */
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
  /** O su equivalente en ese país */
  tarjeta_profesional: string;
}

export interface Revision {
  texto?: string;
}

/** Quién aprobó, cuándo y qué comprobó. */
export interface RevisionPanel {
  revisada_por: string | null;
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
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias». En borrador, el que rige hoy */
  nivel_garantias: "verificada" | "cinco_garantias";
  nivel_nombre: string;
  estado: string;
  estado_visible: string;
  modo_operador: string;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  creada_en: string;
  actualizada_en: string;
  enviada_en: string | null;
  publicada_en: string | null;
  premio: PremioSalida;
  /** Los premios de la rifa: uno, o de 2 a 5 en un combo */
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
  autorizada_en: string | null;
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades */
  autoriza?: AutoridadSalida | null;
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
  /** Ruta de su foto; null si no tiene o no la muestra */
  foto_url?: string | null;
  ciudad: string | null;
  en_clover_desde: string | null;
  rifas_realizadas: number;
  premios_entregados: number;
  /** Cuántas personas lo siguen, con cuenta activa */
  seguidores?: number;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

export interface RifadorHallado {
  /** Código público del rifador («US-100214») */
  codigo: string;
  nombre: string;
  /** Vacío si no eligió uno */
  alias: string | null;
  ciudad: string | null;
  verificado: boolean;
  foto_url: string | null;
  /** 0: hoy no tiene rifas, pero se le puede seguir */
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
  verificado_en: string | null;
  rifas_realizadas: number;
  rifas_en_el_mes: number;
  /** El certificado de Cámara que subió (ARC-…) */
  certificado_ref?: string | null;
}

export interface RifadorTarjeta {
  nombre: string;
  verificado: boolean;
  /** Ruta de su foto; null si no tiene o no la muestra */
  foto_url?: string | null;
  /** Código público y estable del rifador («US-100214») */
  id?: string | null;
}

/** Una fila de «Mis rifas». */
export interface RifaFila {
  codigo: string;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
  nombre: string | null;
  es_combo?: boolean;
  /** En un combo: «3 premios por $ 220.000.000» */
  suma_texto?: string | null;
  estado: string;
  estado_visible: string;
  fecha_sorteo: string | null;
  cantidad_boletos: number | null;
  vendidos: number;
  actualizada_en: string;
  /** Lo mismo de `GET /rifador/rifas/{codigo}`; solo si se pide `con_detalle` */
  detalle?: RifaDetalle | null;
}

export interface RifaHallada {
  codigo: string;
  nombre: string | null;
  categoria: string | null;
  /** Código del grupo: con él se pone el dibujo si no hay foto */
  grupo: string | null;
  es_combo: boolean;
  portada_url: string | null;
  rifador: RifadorTarjeta;
  precio: number | null;
  moneda: string;
  fecha_sorteo: string | null;
  /** El nombre de la lotería con que juega */
  loteria: string | null;
  /** Dónde se vende */
  lugar: string;
  puede_comprar_aqui: boolean | null;
  /** Solo al buscar un código sale una que ya no está en venta */
  estado: string;
  estado_texto: string;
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
  /** «verificada» o «cinco_garantias» */
  nivel_garantias: string;
}

/** A4 y A5: todo para revisar y radicar. */
export interface RifaPanelDetalle {
  codigo: string;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
  /** A quién se le pasó la revisión o el trámite, si se le pasó a alguien */
  responsable?: Record<string, unknown> | null;
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
  nivel_nombre: string;
  sello: SelloSalida;
  /** Lo que hay que confirmar para aprobar una rifa «verificada». Vacío en cinco garantías */
  comprobaciones: ComprobacionRequerida[];
  revision: RevisionPanel | null;
  estado: string;
  modo_operador: string;
  premio: PremioSalida;
  /** Cada premio con sus papeles, sus reglas y su revisión */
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
  autorizada_en: string | null;
  /** A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades */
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
  tipo_sorteo?: "loteria" | "gna";
  loteria: string | null;
  fecha_sorteo: string | null;
  creada_en?: string | null;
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
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
}

export interface Sancion {
  motivo_codigo: string;
  motivo_detalle?: string | null;
  /** La suspensión es de 7 días */
  tipo: "advertencia" | "suspension";
}

export interface Sancionar {
  tipo: "advertencia" | "suspension" | "expulsion";
  /** Solo suspensión: 7, 30 o 90 */
  dias?: number | null;
  /** Lista «sancion» */
  motivo_codigo: string;
  /** Lo ve el usuario tal cual */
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

/** SegundaAprobacion */
export interface SegundaAprobacion_Input {
  nota?: string | null;
}

/** Si hay con quién aprobar los cambios de configuración. La regla de dos personas no cambia. */
export interface SegundaAprobacion_Output {
  /** Personas activas que pueden aprobar */
  personas: number;
  /** True si hay menos de dos: mostrar `texto` */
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
  expira_en: string;
  /** Intentos para escribir el código */
  intentos_restantes: number;
}

export interface SelloFila {
  clave: string;
  titulo: string;
  cumple: boolean;
  dato: string | null;
  /** cumplida (con evidencia) · pendiente (llega cuando avance el trámite) · no_aplica (su nivel no la tiene) */
  estado: "cumplida" | "pendiente" | "no_aplica";
  /** «Esta rifa no tiene todavía autorización de operador.» */
  explicacion: string;
  /** Solo si está cumplida */
  evidencia: EvidenciaGarantia | null;
}

export interface SelloSalida {
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel: "verificada" | "cinco_garantias";
  nivel_nombre: string;
  /** Las cinco garantías cumplidas */
  completo: boolean;
  /** Sello compacto: «5 garantías · Res. …» o «Verificada por Clover» */
  resumen: string;
  /** Lo que esta rifa no tiene todavía. null con cinco garantías */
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
  poliza?: "aliada" | "propia" | "respaldo";
  /** Por omisión, el nivel de las rifas nuevas (GET /entorno) */
  nivel_garantias?: "verificada" | "cinco_garantias" | null;
  /** Optativa; si no cumple el tope, lo dice */
  compra_minima?: number | null;
  /** «rifador»: el impuesto del premio se descuenta de lo que le queda */
  quien_paga_gastos?: "rifador" | "ganador" | null;
}

export interface SimulacionSalida {
  /** Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias» */
  nivel_garantias: "verificada" | "cinco_garantias";
  tamano_por_validar: boolean;
  aviso_tamano: string | null;
  regla_40: Regla40Salida;
  compra_minima: CompraMinimaSalida;
  /** Si se mandó `quien_paga_gastos` */
  impuesto_premio?: ImpuestoSimulado | null;
  pago_previo: PagoPrevioSimulado;
  conceptos: ConceptoSimulacion[];
  /** false: el premio no llega al mínimo del nivel y así no se puede enviar */
  cumple: boolean;
  /** Para mostrar junto a las cuentas cuando `cumple` es false */
  aviso_no_cumple: string | null;
  /** Siempre salen, también si no cumple */
  escenarios: EscenarioSalida[];
  numeracion: string;
  ayuda: string;
  ayuda_precio: string;
  /** Siempre null: las cuentas ya no se ocultan. Usa `aviso_no_cumple` */
  cuentas_ocultas?: string | null;
  nota: string;
}

export interface SolicitudCambioFecha {
  fecha: string;
  /** Lo leen los compradores */
  motivo: string;
  /** El aviso de la lotería */
  enlace?: string | null;
  /** Solo en rifas con autorización */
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
  fecha_sorteo_loteria?: string | null;
}

export interface SolicitudCertificado {
  /** De `POST /archivos` con propósito `certificado_camara` */
  archivo_ref: string;
}

export interface SolicitudCodigo {
  canal: "correo" | "celular";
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
  /** Obligatorio: el de `POST /rifador/cuenta-bancaria/codigo` */
  codigo?: string | null;
  /** Sin él, lo elige Clover */
  canal?: "correo" | "celular" | null;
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
  /** Obligatorio: el de `POST /rifador/cuenta-bancaria/codigo` */
  codigo?: string | null;
}

/** Una persona resuelve la duda: elige una fuente o escribe lo que ve. */
export interface SolicitudDecision {
  /** 3: el que escribió otra persona */
  fuente?: 1 | 2 | 3 | null;
  escrito?: ResultadoEscrito | null;
  /** «Abrí las dos copias y comparé con el video del sorteo» */
  revise?: boolean;
  /** Acepta que la rifa pase al día en que jugó la lotería */
  pasar_fecha?: boolean;
  motivo?: string | null;
  enlace?: string | null;
}

export interface SolicitudIngreso {
  canal: "correo" | "celular";
  destino: string;
  codigo: string;
  app?: "compradores" | "rifadores" | "panel";
}

export interface SolicitudLectura {
  /** ARC-… con proposito=certificacion_bancaria */
  certificacion_ref: string;
}

/** C6 «Pagar»: medio elegido en la hoja «Elige cómo pagar». */
export interface SolicitudPago {
  medio: string;
  /** Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación» */
  ubicacion?: UbicacionCompra | null;
  /** Para pagar sin salir de la app; sin él, `url_pasarela` */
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
  tipo_persona: "natural" | "juridica";
  /** Solo jurídica */
  nit?: string | null;
  /** La de la persona o, en jurídica, la del representante legal */
  cedula?: string | null;
  /** Por dónde quiere recibir el código */
  canal: "correo" | "celular";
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
  escenario?: "aprobada" | "revision_manual" | "rechazada" | null;
  motivo_codigo?: string | null;
}

export interface SorteoDetalle {
  id: string;
  rifa_codigo: string;
  rifa_nombre: string | null;
  rifa_estado: string;
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: "loteria" | "gna";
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
  /** Por qué Clover no confirmó solo y espera a una persona */
  duda?: "no_coinciden" | "una_fuente" | "sin_lectura" | "otro_dia" | "por_confirmar" | null;
  confirmado_como?: "clover" | "una_persona" | "personas" | null;
  /** Hasta cuándo se puede decidir la duda sin demora */
  decidir_antes?: string | null;
  numero_premio_mayor: string | null;
  /** Vacío si lo confirmó Clover */
  confirmo?: app__modulos__sorteos__esquemas__PersonaPanel | null;
  regla: string;
  capturas: CapturaSalida[];
  diferencias: Diferencia[];
  /** Con número aleatorio: la que trajo el número */
  transaccion?: string | null;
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
  /** A quiénes se les puede pedir que confirmen; vacía si todavía no se puede */
  pueden_confirmar?: app__modulos__sorteos__esquemas__PersonaPanel[];
  pedido_confirmacion?: ConfirmacionPedida | null;
  /** Vacío con número aleatorio */
  lectura?: LecturaDelSorteo | null;
  fecha?: FechaDelSorteo | null;
}

/** R9 · Sorteo. */
export interface SorteoEntrada {
  loteria?: string | null;
  fecha?: string | null;
  /** Solo con número aleatorio: hora de Colombia. Sin ella, la que tenía o 20:00 */
  hora?: string | null;
  /** Dónde se vende. Sin este campo queda como estaba (al crear: todo el país) */
  lugar?: LugarEntrada | null;
}

export interface SorteoFicha {
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: "loteria" | "gna";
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
  /** Solo si el sorteo pasó a otro día */
  cambio_fecha?: CambioFechaPublico | null;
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
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: "loteria" | "gna";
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
  /** Por qué Clover no confirmó solo y espera a una persona */
  duda?: "no_coinciden" | "una_fuente" | "sin_lectura" | "otro_dia" | "por_confirmar" | null;
  confirmado_como?: "clover" | "una_persona" | "personas" | null;
  /** Hasta cuándo se puede decidir la duda sin demora */
  decidir_antes?: string | null;
  /** El confirmado */
  numero_premio_mayor?: string | null;
  /** Vacío si lo confirmó Clover */
  confirmo?: app__modulos__sorteos__esquemas__PersonaPanel | null;
}

export interface SorteoRifador {
  rifa_codigo: string;
  rifa_nombre: string | null;
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
  premios?: PremioBreve[];
  estado: string;
  estado_visible: string;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
  /** «gna»: número aleatorio verificable; `loteria` dice «Número aleatorio» */
  tipo_sorteo?: "loteria" | "gna";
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
  /** Cuándo se sortea otra vez, si salió un número sin vender y la regla es repetir */
  siguiente_intento?: SorteoProgramado | null;
}

export interface SorteoSalida {
  /** «loteria» o «gna» (número aleatorio verificable: no hay lotería) */
  tipo_sorteo?: "loteria" | "gna";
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
  lugar: LugarSalida;
  /** Falso en un borrador en el que todavía nadie eligió dónde se vende: `lugar` trae el de omisión */
  lugar_elegido: boolean;
}

/** «Sugerencia del asistente» (proveedor `riesgo_rifas`, dueño: asistente). Nunca decide: sugiere. */
export interface SugerenciaPanel {
  /** Código de la acción sugerida: revisar_primero, revisar_con_cuidado o sin_alertas */
  accion: string;
  motivo: string;
  confianza: number;
  senales?: string[];
  modelo?: string | null;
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
  comprado_en?: string | null;
  /** Valor pagado por el boleto, en pesos */
  valor?: number | null;
  /** «Laura R.» */
  titular?: string | null;
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
  premios?: PremioBreve[];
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
  /** Ruta de la foto; null si no tiene */
  portada_url?: string | null;
  rifador: RifadorTarjeta;
  precio: number | null;
  /** En qué moneda van los montos (ISO) */
  moneda?: string;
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
  nivel_garantias: "verificada" | "cinco_garantias";
  /** null en «verificada»: nunca un número de relleno */
  numero_autorizacion: string | null;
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
  /** Boletos por compra como mínimo. 1: sin mínimo */
  compra_minima?: number;
  /** Lo que cuesta la compra mínima, en pesos */
  pago_minimo?: number | null;
  lugar: LugarSalida;
  /** Si se vende donde está la persona. null: no sabemos dónde está */
  puede_comprar_aqui?: boolean | null;
  /** Varios premios para la misma persona */
  es_combo?: boolean;
  /** Solo en un combo */
  premios?: PremioBreve[];
}

export interface TextoLegalSalida {
  clave: string;
  pais: string;
  /** En el que viene. Si no hay traducción, es el del país */
  idioma: string;
  version: string;
  vigente_desde: string;
  titulo: string;
  /** «Lo importante, en corto» */
  corto: Punto[];
  puntos: Punto[];
  /** false: es una traducción para leer; vale la del `idioma_legal` del país */
  vale: boolean;
  /** Para mostrar arriba de una traducción */
  aviso: string | null;
  revision: "por_revisar" | "revisado";
  /** «Por revisar por abogado» */
  revision_texto: string;
  /** SHA-256 del texto exacto */
  huella: string;
}

export interface TextoPanel {
  id: string;
  clave: "terminos" | "terminos-rifadores" | "politica-datos";
  nombre: string;
  idioma: "es" | "en" | "pt";
  /** false: es una traducción para leer */
  vale: boolean;
  version: string;
  vigente_desde: string;
  titulo: string;
  corto: Punto[];
  puntos: Punto[];
  revision: "por_revisar" | "revisado";
  /** false: espera que otra persona anote la revisión */
  publicado: boolean;
  abogado: string | null;
  /** false si lo cargaste tú, ya está publicado o es un texto de base */
  puedo_revisar: boolean;
  huella: string;
}

export type Tipo = "aprobacion" | "rechazo_rifa" | "desembolso" | "devolucion" | "bloqueo_sancion" | "configuracion" | "sorteo" | "entrega" | "caso_alerta" | "ingreso" | "exportacion" | "consulta" | "compra" | "otro";

export type TipoAsignacion = "perfil" | "rifa" | "autorizacion";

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
  creado_en: string;
  /** Lo que adjuntó el equipo al registrar la respuesta (ARC-…). null: no adjuntó nada */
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
  creado_en: string;
  respondido_en: string | null;
}

/**
 * Pagar con la llave Bre-B. `estado`: esperando (falta que transfiera) · buscando (ya avisó) · valor_distinto ·
 * vencida · dejada (pagó de otra forma o canceló) · por_devolver · devuelta · pagada.
 */
export interface Transferencia {
  estado: "esperando" | "buscando" | "valor_distinto" | "vencida" | "dejada" | "por_devolver" | "devuelta" | "pagada";
  titulo: string;
  textos: string[];
  llave: string;
  /** A nombre de quién sale en el banco */
  titular: string;
  /** Exacto: con otro valor no se reconoce el pago */
  valor: number;
  valor_texto: string;
  precio: number;
  /** Lo que pone Clover: precio menos valor */
  aporte: number;
  aporte_texto: string;
  moneda?: string;
  /** Lo que dice el QR del banco, para pintarlo. null: solo la llave */
  qr?: string | null;
  vence_en: string;
  segundos_restantes: number;
  /** Cuándo tocó «Ya transferí» */
  avisaste_en?: string | null;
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
  /** Radio de precisión en metros */
  precision_m?: number | null;
  /** Hora del dispositivo al tomarla, con zona */
  capturada_en?: string | null;
}

export interface UbicacionSalida {
  municipio: MunicipioSalida | null;
  /** limite_oficial | cabecera_mas_cercana | fuera_de_cobertura | sin_datos */
  metodo: string;
  /** null = no se puede asegurar con el método aproximado */
  en_colombia: boolean | null;
  /** Distancia a la cabecera (método aproximado) */
  distancia_km: number | null;
  aproximado: boolean;
}

export interface UnaVista {
  /** Hasta qué segundo del video llegó (se guarda el mayor) */
  segundos?: number;
  /** «deslizo»: pasó al siguiente video. Con menos de 3 segundos, baja un poco ese tema */
  salida?: "deslizo" | "otra" | null;
  /** En un combo, el premio al que saltó: de los intereses, la vista cuenta solo para ese */
  premio_id?: string | null;
  /** Código del video */
  codigo: string;
}

export interface UnirConPago {
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
  /** El pago, `PG-…` */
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
  /** es, en o pt. null: el del teléfono o navegador */
  idioma?: string | null;
  /** Donde compra o rifa. No depende del idioma */
  pais?: string;
}

export interface ValidacionRegistro {
  /** true: pide el código con `POST /acceso/codigos` */
  puede_seguir: boolean;
  /** Lo que hay que corregir, junto al campo */
  campos: CampoPorCorregir[];
  /** Frase fija para mostrar siempre: no dice si ya hay una cuenta */
  aviso: string;
}

export interface Valoracion {
  util: boolean;
}

export interface ValorLimite {
  /** Pesos enteros */
  valor: number;
}

export interface ValorRecibido {
  valor: number;
  valor_texto: string;
  /** Lo que llegó menos lo que se pidió: negativo si faltó */
  diferencia: number;
  diferencia_texto: string;
}

/** Una compra. Sin documento ni contacto del comprador. */
export interface VentaReciente {
  /** Alias del comprador, o «Comprador» si no tiene */
  alias: string;
  /** «Laura R.» */
  nombre_publico: string;
  /** Ruta de su foto; null si no tiene o no la muestra */
  foto_url?: string | null;
  /** «0427, 0428» con el ancho del tamaño */
  numeros: string;
  cantidad: number;
  total: number;
  /** pse | tarjeta | nequi | daviplata (null si no hubo pago en línea) */
  medio: string | null;
  medio_visible: string | null;
  hora: string;
}

export interface VentasDepartamento {
  /** «Antioquia»; «Otros o sin dato» junta los de pocos compradores */
  nombre: string;
  boletos: number;
}

/** R6 · Las ventas de una rifa en venta y sus últimas compras, para el inicio. */
export interface VentasDeUnaRifa {
  ventas: VentasRifaRespuesta;
  /** Las tres últimas compras */
  recientes: VentaReciente[];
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
  /** El de la rifa en este momento: cambia al confirmarse el sorteo */
  estado: string;
  estado_visible: string;
  actualizado_en: string;
  emitidos: number;
  hoy: VentasRifaHoy;
  total: VentasRifaTotal;
  compradores_distintos: number;
  /** Cuántas compras, contadas igual que `/ventas/recientes` */
  compras: number;
  /** Boletos por departamento, sin la ubicación de nadie: solo se nombra desde 3 compradores */
  por_departamento: VentasDepartamento[];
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

export interface VerDocumento {
  /** Lista «ver_documento» */
  motivo_codigo?: string | null;
  motivo_detalle?: string | null;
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
  /** null en «verificada»: nunca un número de relleno */
  autorizacion: string | null;
  /** «verificada» o «cinco_garantias» */
  nivel_garantias?: string | null;
  sello: Record<string, unknown>;
  historial: PasoLineaTiempo[];
  anulado_en?: string | null;
  anulado_texto?: string | null;
  motivo_anulacion?: string | null;
  texto?: string | null;
  /** El mismo código (se conserva para las apps que ya lo leen) */
  codigo_corto?: string | null;
  rifa_codigo?: string | null;
  /** Quien gana se lleva todos los premios */
  es_combo?: boolean;
  /** Los premios, si es un combo; vacía si no */
  premios?: PremioBreve[];
  cantidad_boletos?: number | null;
  vendidos?: number | null;
  cierre_ventas_en?: string | null;
  fecha_sorteo?: string | null;
  /** «loteria» o «gna» (número aleatorio) */
  tipo_sorteo?: string;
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

export interface VerificacionDetalle {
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
  /** Semáforo: `color` (verde, amarillo, rojo), `texto`, `accion` y `razones` */
  revision_automatica?: Record<string, unknown> | null;
  /** A quién se le pasó, si se le pasó a alguien */
  responsable?: app__modulos__acceso__esquemas__PersonaPanel | null;
  /** null si no ha dado su registro de jugador */
  nacimiento: string | null;
  /** Cuál de sus envíos es este */
  intento: number;
  intentos: number;
  compras: ComprasPersona;
  reportes: ReportesPersona;
  puedes_ver_documento: boolean;
  imagenes: ImagenVerificacion[];
  /** El de Cámara de Comercio; solo empresas */
  certificado_url?: string | null;
  /** null: no se leyó */
  certificado_lectura?: LecturaPapel[] | null;
  /** Otras cuentas con su documento, cara o banco */
  repetidas?: CuentaRepetida[];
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
  /** Semáforo: `color` (verde, amarillo, rojo), `texto`, `accion` y `razones` */
  revision_automatica?: Record<string, unknown> | null;
  /** A quién se le pasó, si se le pasó a alguien */
  responsable?: app__modulos__acceso__esquemas__PersonaPanel | null;
}

export interface VideollamadaPanel {
  id: string;
  verificacion_id: string;
  rifador_id: string;
  usuario_codigo: string | null;
  nombre_titular: string;
  representante_nombre: string | null;
  tipo_persona: string;
  /** pedida, agendada o resuelta */
  estado: string;
  estado_visible: string;
  pedida_en: string;
  agendar_antes_de: string;
  /** Sigue sin agendar y ya pasó el plazo */
  vencida: boolean;
  agendada_para: string | null;
  agendada_por: string | null;
  enlace: string | null;
  inasistencias: number;
  /** aprobada o rechazada */
  resultado: string | null;
  resuelta_en: string | null;
  resuelta_por: string | null;
}

/** La videollamada de esta verificación. `estado`: pedida (por agendar), agendada o resuelta. */
export interface VideollamadaRifador {
  id: string;
  estado: "pedida" | "agendada" | "resuelta";
  pedida_en: string;
  /** A más tardar cuándo la agendamos */
  agendar_antes_de: string;
  agendada_para: string | null;
  /** Solo mientras está agendada */
  enlace: string | null;
  inasistencias: number;
}

export interface VideoPremio {
  /** Admite Range y no pide sesión */
  url: string;
  portada_url: string;
  duracion_segundos: number;
}

export interface VideoRevision {
  estado: "preparando" | "listo" | "no_se_pudo";
  /** El que se puede ver, por GET /archivos/{referencia}/contenido */
  archivo: string | null;
  portada: string | null;
  duracion_segundos: number | null;
}

/** Todos los esquemas del contrato, por nombre. */
export interface Esquemas {
  AbrirConversacion: AbrirConversacion;
  Accion: Accion;
  AccionesSalida: AccionesSalida;
  AccionPanelSalida: AccionPanelSalida;
  AccionTramiteSalida: AccionTramiteSalida;
  Aceptacion: Aceptacion;
  AceptacionRifador: AceptacionRifador;
  AceptacionSalida: AceptacionSalida;
  AceptarConsentimiento: AceptarConsentimiento;
  AceptarPapelEntrada: AceptarPapelEntrada;
  AceptarTexto: AceptarTexto;
  ActaDeClover: ActaDeClover;
  ActaEntrada: ActaEntrada;
  ActividadSalida: ActividadSalida;
  ActorEvento: ActorEvento;
  AgendaVideollamada: AgendaVideollamada;
  AjusteReloj: AjusteReloj;
  Ajustes: Ajustes;
  AjustesPagos: AjustesPagos;
  Ancho: Ancho;
  Apelar: Apelar;
  Aporte: Aporte;
  app__modulos__acceso__esquemas__PersonaPanel: app__modulos__acceso__esquemas__PersonaPanel;
  app__modulos__aprobaciones__esquemas__AccionSalida: app__modulos__aprobaciones__esquemas__AccionSalida;
  app__modulos__asistente__esquemas__AccionSalida: app__modulos__asistente__esquemas__AccionSalida;
  app__modulos__asistente__esquemas__Cierre: app__modulos__asistente__esquemas__Cierre;
  app__modulos__asistente__esquemas__Confirmacion: app__modulos__asistente__esquemas__Confirmacion;
  app__modulos__asistente__esquemas__Escalamiento: app__modulos__asistente__esquemas__Escalamiento;
  app__modulos__asistente__esquemas__NuevoMensaje: app__modulos__asistente__esquemas__NuevoMensaje;
  app__modulos__auditoria__rutas__PedidoExportacion: app__modulos__auditoria__rutas__PedidoExportacion;
  app__modulos__catalogo__rutas__LoteriaSalida: app__modulos__catalogo__rutas__LoteriaSalida;
  app__modulos__dinero_entrega__rutas__Cierre: app__modulos__dinero_entrega__rutas__Cierre;
  app__modulos__dinero_entrega__rutas__DecisionVerificacion: app__modulos__dinero_entrega__rutas__DecisionVerificacion;
  app__modulos__dinero_entrega__rutas__Motivo: app__modulos__dinero_entrega__rutas__Motivo;
  app__modulos__en_vivo__rutas__CuerpoPresencia: app__modulos__en_vivo__rutas__CuerpoPresencia;
  app__modulos__en_vivo__rutas__CuerpoReporte: app__modulos__en_vivo__rutas__CuerpoReporte;
  app__modulos__regalos__rutas__Confirmacion: app__modulos__regalos__rutas__Confirmacion;
  app__modulos__regalos__rutas__Resolucion: app__modulos__regalos__rutas__Resolucion;
  app__modulos__respaldo__rutas__Motivo: app__modulos__respaldo__rutas__Motivo;
  app__modulos__respaldo__rutas__Respuesta: app__modulos__respaldo__rutas__Respuesta;
  app__modulos__rifadores__esquemas__DecisionVerificacion: app__modulos__rifadores__esquemas__DecisionVerificacion;
  app__modulos__rifas__esquemas__LoteriaSalida: app__modulos__rifas__esquemas__LoteriaSalida;
  app__modulos__social_mensajes__esquemas__Motivo: app__modulos__social_mensajes__esquemas__Motivo;
  app__modulos__social_mensajes__esquemas__NuevoMensaje: app__modulos__social_mensajes__esquemas__NuevoMensaje;
  app__modulos__social_mensajes__esquemas__Respuesta: app__modulos__social_mensajes__esquemas__Respuesta;
  app__modulos__soporte_control__esquemas__Escalamiento: app__modulos__soporte_control__esquemas__Escalamiento;
  app__modulos__soporte_control__esquemas__PedidoExportacion: app__modulos__soporte_control__esquemas__PedidoExportacion;
  app__modulos__soporte_control__esquemas__Resolucion: app__modulos__soporte_control__esquemas__Resolucion;
  app__modulos__sorteos__esquemas__PersonaPanel: app__modulos__sorteos__esquemas__PersonaPanel;
  app__modulos__transparencia__rutas__CuerpoPresencia: app__modulos__transparencia__rutas__CuerpoPresencia;
  app__modulos__transparencia__rutas__CuerpoReporte: app__modulos__transparencia__rutas__CuerpoReporte;
  AprobacionCorreccion: AprobacionCorreccion;
  AprobacionDinero: AprobacionDinero;
  AprobacionSalida: AprobacionSalida;
  AprobarPremioEntrada: AprobarPremioEntrada;
  ArchivoDePrueba: ArchivoDePrueba;
  ArchivoSalida: ArchivoSalida;
  Area: Area;
  ArregloSalida: ArregloSalida;
  Asignacion: Asignacion;
  AutoexclusionNueva: AutoexclusionNueva;
  AutoexclusionSalida: AutoexclusionSalida;
  Autor: Autor;
  AutoridadSalida: AutoridadSalida;
  AvanceSalida: AvanceSalida;
  AvisoInicio: AvisoInicio;
  AvisoSalida: AvisoSalida;
  AvisosDePaises: AvisosDePaises;
  AvisosEnviados: AvisosEnviados;
  AvisosNoLeidos: AvisosNoLeidos;
  BancoPse: BancoPse;
  Banda: Banda;
  Bloque: Bloque;
  BloqueoCuenta: BloqueoCuenta;
  Body_leer_qr_admin_finanzas_breb_llave_qr_post: Body_leer_qr_admin_finanzas_breb_llave_qr_post;
  Body_subir_extracto_admin_finanzas_breb_extracto_post: Body_subir_extracto_admin_finanzas_breb_extracto_post;
  BoletoCompacto: BoletoCompacto;
  BoletoGanadorPanel: BoletoGanadorPanel;
  BotonesSalida: BotonesSalida;
  BusquedaNumero: BusquedaNumero;
  BusquedaSalida: BusquedaSalida;
  BusquedaTransferencias: BusquedaTransferencias;
  Cambio: Cambio;
  CambioConfiguracion: CambioConfiguracion;
  CambioFecha: CambioFecha;
  CambioFechaPublico: CambioFechaPublico;
  CambioLimite: CambioLimite;
  CambioRol: CambioRol;
  CambioSalida: CambioSalida;
  CambiosCuenta: CambiosCuenta;
  CambiosGrupo: CambiosGrupo;
  CampoLeidoSalida: CampoLeidoSalida;
  CampoPorCorregir: CampoPorCorregir;
  CapturaAnterior: CapturaAnterior;
  CapturaSalida: CapturaSalida;
  CargarTexto: CargarTexto;
  CasoAnterior: CasoAnterior;
  CasoAsignado: CasoAsignado;
  CasoPanelNuevo: CasoPanelNuevo;
  CatalogoCategorias: CatalogoCategorias;
  CatalogoSalida: CatalogoSalida;
  CategoriaSalida: CategoriaSalida;
  CertificadoPanel: CertificadoPanel;
  CierreRifador: CierreRifador;
  CierreSalida: CierreSalida;
  Cita: Cita;
  CiudadSugerida: CiudadSugerida;
  ClaveSenal: ClaveSenal;
  ClavesSenales: ClavesSenales;
  Cobro: Cobro;
  CodigoCuentaEnviado: CodigoCuentaEnviado;
  CodigoDeControl: CodigoDeControl;
  CodigoEnviado: CodigoEnviado;
  CodigoPago: CodigoPago;
  Color: Color;
  CompartirRifa: CompartirRifa;
  Compra: Compra;
  CompraAlRifador: CompraAlRifador;
  CompradorDelChat: CompradorDelChat;
  CompradorDeRifa: CompradorDeRifa;
  CompradorPanel: CompradorPanel;
  CompraMinimaEntrada: CompraMinimaEntrada;
  CompraMinimaSalida: CompraMinimaSalida;
  CompraSalida: CompraSalida;
  ComprasPersona: ComprasPersona;
  ComprobacionEntrada: ComprobacionEntrada;
  ComprobacionHecha: ComprobacionHecha;
  ComprobacionPremioEntrada: ComprobacionPremioEntrada;
  ComprobacionRequerida: ComprobacionRequerida;
  ConceptoSimulacion: ConceptoSimulacion;
  ConfigAutomaticas: ConfigAutomaticas;
  ConfirmacionCompra: ConfirmacionCompra;
  ConfirmacionContacto: ConfirmacionContacto;
  ConfirmacionPedida: ConfirmacionPedida;
  ConfirmacionSalida: ConfirmacionSalida;
  ConMotivo: ConMotivo;
  Consentimiento: Consentimiento;
  ConsentimientoDeCuenta: ConsentimientoDeCuenta;
  ConsentimientoRegistrado: ConsentimientoRegistrado;
  ContactoPedido: ContactoPedido;
  ContenidoEntrada: ContenidoEntrada;
  Conteos: Conteos;
  ConteosEnVivo: ConteosEnVivo;
  ConteosSalida: ConteosSalida;
  ContextoEntrada: ContextoEntrada;
  ContracargoSimulado: ContracargoSimulado;
  Contrapropuesta: Contrapropuesta;
  ControlSalida: ControlSalida;
  ConversacionSalida: ConversacionSalida;
  CopiaGuardada: CopiaGuardada;
  Correccion: Correccion;
  CorreccionResumen: CorreccionResumen;
  CorreoBloqueado: CorreoBloqueado;
  CorreoNuevo: CorreoNuevo;
  CorreoPedido: CorreoPedido;
  CorteSimulado: CorteSimulado;
  Cotizacion: Cotizacion;
  CuentaBancariaPanel: CuentaBancariaPanel;
  CuentaBancariaRespuesta: CuentaBancariaRespuesta;
  CuentaDestino: CuentaDestino;
  CuentaEliminada: CuentaEliminada;
  CuentaRegistrada: CuentaRegistrada;
  CuentaRepetida: CuentaRepetida;
  CuentaSalida: CuentaSalida;
  CuerpoAjuste: CuerpoAjuste;
  CuerpoApagar: CuerpoApagar;
  CuerpoAprobar: CuerpoAprobar;
  CuerpoAviso: CuerpoAviso;
  CuerpoClover: CuerpoClover;
  CuerpoComentario: CuerpoComentario;
  CuerpoCorte: CuerpoCorte;
  CuerpoDecision: CuerpoDecision;
  CuerpoEjemplo: CuerpoEjemplo;
  CuerpoEncender: CuerpoEncender;
  CuerpoFijar: CuerpoFijar;
  CuerpoFirma: CuerpoFirma;
  CuerpoGrabacion: CuerpoGrabacion;
  CuerpoMedidas: CuerpoMedidas;
  CuerpoMotivo: CuerpoMotivo;
  CuerpoMuestra: CuerpoMuestra;
  CuerpoOcultar: CuerpoOcultar;
  CuerpoPerfil: CuerpoPerfil;
  CuerpoPesos: CuerpoPesos;
  CuerpoPreferencias: CuerpoPreferencias;
  CuerpoPregunta: CuerpoPregunta;
  CuerpoPremios: CuerpoPremios;
  CuerpoPrivacidad: CuerpoPrivacidad;
  CuerpoPrograma: CuerpoPrograma;
  CuerpoPropuesta: CuerpoPropuesta;
  CuerpoPrueba: CuerpoPrueba;
  CuerpoRechazo: CuerpoRechazo;
  CuerpoReprogramacion: CuerpoReprogramacion;
  CuerpoRespuesta: CuerpoRespuesta;
  CuerpoSalir: CuerpoSalir;
  CuerpoSenal: CuerpoSenal;
  CuerpoSimular: CuerpoSimular;
  CuerpoSolicitudReprogramacion: CuerpoSolicitudReprogramacion;
  CuerpoTerritorio: CuerpoTerritorio;
  CuerpoTipo: CuerpoTipo;
  CuerpoVideo: CuerpoVideo;
  CuerpoVista: CuerpoVista;
  CuerpoVistas: CuerpoVistas;
  Cumplimiento: Cumplimiento;
  CupoInicio: CupoInicio;
  CupoSalida: CupoSalida;
  DatoComprobante: DatoComprobante;
  DatosCobro: DatosCobro;
  DatosComprador: DatosComprador;
  DatosDeEntrega: DatosDeEntrega;
  DatosJugadorEntrada: DatosJugadorEntrada;
  DatosJugadorSalida: DatosJugadorSalida;
  DatosPremioEntrada: DatosPremioEntrada;
  Decision: Decision;
  DecisionCertificado: DecisionCertificado;
  DecisionCertificadoRespuesta: DecisionCertificadoRespuesta;
  DecisionCuenta: DecisionCuenta;
  DecisionCuentaRespuesta: DecisionCuentaRespuesta;
  DecisionEntrada: DecisionEntrada;
  DecisionFoto: DecisionFoto;
  DecisionIntento: DecisionIntento;
  DecisionRespuesta: DecisionRespuesta;
  Declaracion: Declaracion;
  DepartamentoSalida: DepartamentoSalida;
  DesistimientoEntrada: DesistimientoEntrada;
  DetalleBoleto: DetalleBoleto;
  DetalleError: DetalleError;
  DetalleReserva: DetalleReserva;
  DevolucionTransferencia: DevolucionTransferencia;
  DevolverPremiosEntrada: DevolverPremiosEntrada;
  DiaCalendario: DiaCalendario;
  DiasHabiles: DiasHabiles;
  Diferencia: Diferencia;
  DispositivoEntrada: DispositivoEntrada;
  DispositivoSalida: DispositivoSalida;
  DobleAprobacion: DobleAprobacion;
  DocumentoCompleto: DocumentoCompleto;
  DocumentoRifador: DocumentoRifador;
  DocumentoSalida: DocumentoSalida;
  DocumentosRespuesta: DocumentosRespuesta;
  EnlaceAviso: EnlaceAviso;
  EnvioEntrada: EnvioEntrada;
  EnvioVerificacion: EnvioVerificacion;
  ErrorRespuesta: ErrorRespuesta;
  EscenarioSalida: EscenarioSalida;
  EstadoBoleto: EstadoBoleto;
  EstadoDePago: EstadoDePago;
  EstadoMuestra: EstadoMuestra;
  EstadoRifa: EstadoRifa;
  EstadoVacio: EstadoVacio;
  EstadoVerificacionRespuesta: EstadoVerificacionRespuesta;
  Evento: Evento;
  EventoDetalle: EventoDetalle;
  EventoPanel: EventoPanel;
  EventoSalida: EventoSalida;
  EvidenciaEntrada: EvidenciaEntrada;
  EvidenciaGarantia: EvidenciaGarantia;
  EvidenciaPremioEntrada: EvidenciaPremioEntrada;
  EvidenciaSalida: EvidenciaSalida;
  Explicacion: Explicacion;
  Faltante: Faltante;
  Fecha: Fecha;
  FechaDelSorteo: FechaDelSorteo;
  FechaSalida: FechaSalida;
  FestivoSalida: FestivoSalida;
  FichaSalida: FichaSalida;
  FilaDato: FilaDato;
  FilaPago: FilaPago;
  FilaTramite: FilaTramite;
  FiltrosExportacion: FiltrosExportacion;
  Firma: Firma;
  FormularioPago: FormularioPago;
  FotosDocumento: FotosDocumento;
  FuenteDeLectura: FuenteDeLectura;
  FuentePublica: FuentePublica;
  GanadorEntrega: GanadorEntrega;
  GanadorRifador: GanadorRifador;
  GarantiaFila: GarantiaFila;
  GarantiasSalida: GarantiasSalida;
  GastadoSalida: GastadoSalida;
  GastoFila: GastoFila;
  GastosEntrada: GastosEntrada;
  GastosPublicos: GastosPublicos;
  GastosSalida: GastosSalida;
  GrupoBoletos: GrupoBoletos;
  GrupoSalida: GrupoSalida;
  HistorialFila: HistorialFila;
  HistorialPanel: HistorialPanel;
  Hito: Hito;
  HitoSalida: HitoSalida;
  HitoSorteo: HitoSorteo;
  IdiomaSalida: IdiomaSalida;
  ImagenVerificacion: ImagenVerificacion;
  ImpuestoSimulado: ImpuestoSimulado;
  InfoEntorno: InfoEntorno;
  IngresoPanel: IngresoPanel;
  InicioRespuesta: InicioRespuesta;
  Insignia: Insignia;
  InsigniaPublica: InsigniaPublica;
  Invitado: Invitado;
  Invitar: Invitar;
  LadoEntrada: LadoEntrada;
  LadoSalida: LadoSalida;
  Lectura: Lectura;
  LecturaCertificacion: LecturaCertificacion;
  LecturaCorte: LecturaCorte;
  LecturaDelSorteo: LecturaDelSorteo;
  LecturaFactura: LecturaFactura;
  LecturaPapel: LecturaPapel;
  LecturaSalida: LecturaSalida;
  LecturaSerial: LecturaSerial;
  LeerFacturaEntrada: LeerFacturaEntrada;
  LeerFacturaSalida: LeerFacturaSalida;
  LeerSerialEntrada: LeerSerialEntrada;
  LeerSerialSalida: LeerSerialSalida;
  LimitePuesto: LimitePuesto;
  LimiteSalida: LimiteSalida;
  LiquidacionSalida: LiquidacionSalida;
  ListaDocumentos: ListaDocumentos;
  Llamada: Llamada;
  LlaveDeLaPersona: LlaveDeLaPersona;
  LlaveNavegador: LlaveNavegador;
  LlaveNueva: LlaveNueva;
  LugarEntrada: LugarEntrada;
  LugarNombre: LugarNombre;
  LugarPersonaSalida: LugarPersonaSalida;
  LugarSalida: LugarSalida;
  MasInformacion: MasInformacion;
  MatrizPermisos: MatrizPermisos;
  MedioPago: MedioPago;
  Mensaje: Mensaje;
  MensajeAlRifador: MensajeAlRifador;
  MensajeApp: MensajeApp;
  MensajeBuzon: MensajeBuzon;
  MensajeComprador: MensajeComprador;
  MensajeHilo: MensajeHilo;
  MensajePanel: MensajePanel;
  MensajeSalida: MensajeSalida;
  MesGastado: MesGastado;
  MesSalida: MesSalida;
  MisBoletos: MisBoletos;
  MisTextosLegales: MisTextosLegales;
  ModoPremioEntrada: ModoPremioEntrada;
  MotivoAprobacion: MotivoAprobacion;
  MotivoDePago: MotivoDePago;
  MotivoLibre: MotivoLibre;
  MotivoParaVer: MotivoParaVer;
  MotivoRechazoRespuesta: MotivoRechazoRespuesta;
  MotivoSalida: MotivoSalida;
  MotivoVentas: MotivoVentas;
  MunicipioSalida: MunicipioSalida;
  NoLlego: NoLlego;
  Nota: Nota;
  NotaDeControl: NotaDeControl;
  NotaDelCaso: NotaDelCaso;
  NotaRevision: NotaRevision;
  NuevaCapturaPedida: NuevaCapturaPedida;
  NuevaConversacion: NuevaConversacion;
  NuevaNovedad: NuevaNovedad;
  NuevoEnlace: NuevoEnlace;
  NuevoGrupo: NuevoGrupo;
  NuevoInvitado: NuevoInvitado;
  NuevoReporte: NuevoReporte;
  NumeroConEstado: NumeroConEstado;
  NumeroPropio: NumeroPropio;
  NumerosAlAzar: NumerosAlAzar;
  NumerosEnRango: NumerosEnRango;
  NumerosEntrada: NumerosEntrada;
  NumerosRifa: NumerosRifa;
  NumerosSalida: NumerosSalida;
  NumeroVendido: NumeroVendido;
  OcultoSalida: OcultoSalida;
  OpcionDeResultado: OpcionDeResultado;
  OpcionesSalida: OpcionesSalida;
  OpcionPausa: OpcionPausa;
  OpcionPlazo: OpcionPlazo;
  OrdenPremiosEntrada: OrdenPremiosEntrada;
  Origen: Origen;
  OrigenCampo: OrigenCampo;
  Pagina_AprobacionSalida_: Pagina_AprobacionSalida_;
  Pagina_AvisoSalida_: Pagina_AvisoSalida_;
  Pagina_CertificadoPanel_: Pagina_CertificadoPanel_;
  Pagina_CompradorDeRifa_: Pagina_CompradorDeRifa_;
  Pagina_CuentaBancariaPanel_: Pagina_CuentaBancariaPanel_;
  Pagina_CuentaRegistrada_: Pagina_CuentaRegistrada_;
  Pagina_dict_str__Any__: Pagina_dict_str__Any__;
  Pagina_EventoPanel_: Pagina_EventoPanel_;
  Pagina_FilaTramite_: Pagina_FilaTramite_;
  Pagina_HistorialFila_: Pagina_HistorialFila_;
  Pagina_MunicipioSalida_: Pagina_MunicipioSalida_;
  Pagina_ProximoSorteo_: Pagina_ProximoSorteo_;
  Pagina_RifadorHallado_: Pagina_RifadorHallado_;
  Pagina_RifaFila_: Pagina_RifaFila_;
  Pagina_RifaHallada_: Pagina_RifaHallada_;
  Pagina_RifaPanelFila_: Pagina_RifaPanelFila_;
  Pagina_SorteoResumen_: Pagina_SorteoResumen_;
  Pagina_VentaReciente_: Pagina_VentaReciente_;
  Pagina_VerificacionPanel_: Pagina_VerificacionPanel_;
  Pagina_VideollamadaPanel_: Pagina_VideollamadaPanel_;
  PagoIniciado: PagoIniciado;
  PagoPanel: PagoPanel;
  PagoPrevioCreado: PagoPrevioCreado;
  PagoPrevioEntrada: PagoPrevioEntrada;
  PagoPrevioInfo: PagoPrevioInfo;
  PagoPrevioResumen: PagoPrevioResumen;
  PagoPrevioSimulado: PagoPrevioSimulado;
  PagoResumido: PagoResumido;
  PaisPanel: PaisPanel;
  PaisSalida: PaisSalida;
  PapelPremio: PapelPremio;
  ParametroSalida: ParametroSalida;
  ParametrosSalida: ParametrosSalida;
  Parecidas: Parecidas;
  PartePremio: PartePremio;
  PasarCaso: PasarCaso;
  Paso: Paso;
  PasoDeHistorial: PasoDeHistorial;
  PasoEntrada: PasoEntrada;
  PasoLineaTiempo: PasoLineaTiempo;
  PasoSalida: PasoSalida;
  PasoSegunda: PasoSegunda;
  PasoVivienda: PasoVivienda;
  Pausa: Pausa;
  PausaNueva: PausaNueva;
  PausaSalida: PausaSalida;
  Pedido: Pedido;
  PedidoAplicar: PedidoAplicar;
  PedidoAprobacion: PedidoAprobacion;
  PedidoConfirmacion: PedidoConfirmacion;
  PedidoConMotivo: PedidoConMotivo;
  PedidoCorreccion: PedidoCorreccion;
  PedidoDevolucion: PedidoDevolucion;
  PedidoNuevaCaptura: PedidoNuevaCaptura;
  PedidoNuevo: PedidoNuevo;
  PedidoSugerencias: PedidoSugerencias;
  Pendientes: Pendientes;
  PendienteSalida: PendienteSalida;
  PerfilPublicoRespuesta: PerfilPublicoRespuesta;
  PerfilRifadorRespuesta: PerfilRifadorRespuesta;
  PersonaConRoles: PersonaConRoles;
  PersonaEquipo: PersonaEquipo;
  PersonaRef: PersonaRef;
  PersonasAsignables: PersonasAsignables;
  PersonasDistintas: PersonasDistintas;
  PlanPremios: PlanPremios;
  Plazo: Plazo;
  PlazoElegido: PlazoElegido;
  PolizaDeAseguradora: PolizaDeAseguradora;
  PolizaEntrada: PolizaEntrada;
  PolizaSalida: PolizaSalida;
  PorcentajeUsado: PorcentajeUsado;
  Preferencias: Preferencias;
  PreferenciasEntrada: PreferenciasEntrada;
  PreguntaFrecuente: PreguntaFrecuente;
  PreguntaSalida: PreguntaSalida;
  PreguntasFrecuentes: PreguntasFrecuentes;
  PremioBreve: PremioBreve;
  PremioEntrada: PremioEntrada;
  PremioPlan: PremioPlan;
  PremioPlanEntrada: PremioPlanEntrada;
  PremioPublico: PremioPublico;
  PremioSalida: PremioSalida;
  Presentacion: Presentacion;
  Progreso: Progreso;
  Propuesta: Propuesta;
  PropuestaFecha: PropuestaFecha;
  ProximoSorteo: ProximoSorteo;
  ProximoSorteoDetalle: ProximoSorteoDetalle;
  PruebaEntrada: PruebaEntrada;
  PruebaSalida: PruebaSalida;
  Punto: Punto;
  PuntoCarga: PuntoCarga;
  QueCorregir: QueCorregir;
  RadicacionEntrada: RadicacionEntrada;
  ReaperturaEntrada: ReaperturaEntrada;
  RechazoAprobacion: RechazoAprobacion;
  RechazoCorreccion: RechazoCorreccion;
  RechazoSalida: RechazoSalida;
  Recibido: Recibido;
  ReclamoNuevo: ReclamoNuevo;
  Recordatorio: Recordatorio;
  RecordatorioBanco: RecordatorioBanco;
  RegaloNuevo: RegaloNuevo;
  RegalosCumplidos: RegalosCumplidos;
  RegistroGiro: RegistroGiro;
  RegistroJugador: RegistroJugador;
  Regla: Regla;
  Regla40Salida: Regla40Salida;
  ReglaChequeo: ReglaChequeo;
  ReglaPremio: ReglaPremio;
  Regreso: Regreso;
  RegresoSalida: RegresoSalida;
  Reloj: Reloj;
  RenovacionDocumento: RenovacionDocumento;
  Reporte: Reporte;
  ReporteAutomatica: ReporteAutomatica;
  ReportePrevioRifador: ReportePrevioRifador;
  ReporteSalida: ReporteSalida;
  ReportesPersona: ReportesPersona;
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
  ResultadoEscrito: ResultadoEscrito;
  ResultadoNotificacion: ResultadoNotificacion;
  ResultadoPublico: ResultadoPublico;
  ResultadoSimulado: ResultadoSimulado;
  ResultadoSorteoPublico: ResultadoSorteoPublico;
  ResultadoVideollamada: ResultadoVideollamada;
  ResumenCola: ResumenCola;
  ResumenCompra: ResumenCompra;
  ResumenEnvios: ResumenEnvios;
  ResumenRifa: ResumenRifa;
  ResumenSalida: ResumenSalida;
  Retiro: Retiro;
  RevisarTexto: RevisarTexto;
  Revision: Revision;
  RevisionPanel: RevisionPanel;
  RevisionPoliza: RevisionPoliza;
  RevisionPremioSalida: RevisionPremioSalida;
  RifaDetalle: RifaDetalle;
  RifadorFicha: RifadorFicha;
  RifadorHallado: RifadorHallado;
  RifadorPanel: RifadorPanel;
  RifadorTarjeta: RifadorTarjeta;
  RifaFila: RifaFila;
  RifaHallada: RifaHallada;
  RifaInicio: RifaInicio;
  RifaPanelDetalle: RifaPanelDetalle;
  RifaPanelFila: RifaPanelFila;
  Sancion: Sancion;
  Sancionar: Sancionar;
  SeccionAyuda: SeccionAyuda;
  "SegundaAprobacion-Input": SegundaAprobacion_Input;
  "SegundaAprobacion-Output": SegundaAprobacion_Output;
  SegundoFactor: SegundoFactor;
  SegundoFactorEnviado: SegundoFactorEnviado;
  SelloFila: SelloFila;
  SelloSalida: SelloSalida;
  SeparacionFunciones: SeparacionFunciones;
  SesionAbierta: SesionAbierta;
  SesionPanel: SesionPanel;
  SiempreSalida: SiempreSalida;
  SimulacionEntrada: SimulacionEntrada;
  SimulacionSalida: SimulacionSalida;
  SolicitudCambioFecha: SolicitudCambioFecha;
  SolicitudCaptura: SolicitudCaptura;
  SolicitudCertificado: SolicitudCertificado;
  SolicitudCodigo: SolicitudCodigo;
  SolicitudCodigoCuenta: SolicitudCodigoCuenta;
  SolicitudContacto: SolicitudContacto;
  SolicitudCuentaBancaria: SolicitudCuentaBancaria;
  SolicitudDecision: SolicitudDecision;
  SolicitudIngreso: SolicitudIngreso;
  SolicitudLectura: SolicitudLectura;
  SolicitudPago: SolicitudPago;
  SolicitudPerfilPublico: SolicitudPerfilPublico;
  SolicitudRegistro: SolicitudRegistro;
  SolicitudReserva: SolicitudReserva;
  SolicitudValidacion: SolicitudValidacion;
  SolicitudVerificacion: SolicitudVerificacion;
  SorteoDetalle: SorteoDetalle;
  SorteoEntrada: SorteoEntrada;
  SorteoFicha: SorteoFicha;
  SorteoProgramado: SorteoProgramado;
  SorteoResumen: SorteoResumen;
  SorteoRifador: SorteoRifador;
  SorteoSalida: SorteoSalida;
  SugerenciaPanel: SugerenciaPanel;
  Talon: Talon;
  TamanoSalida: TamanoSalida;
  TareaInicio: TareaInicio;
  TarjetaRifa: TarjetaRifa;
  TextoLegalSalida: TextoLegalSalida;
  TextoPanel: TextoPanel;
  Tipo: Tipo;
  TipoAsignacion: TipoAsignacion;
  Tope: Tope;
  TramitePanel: TramitePanel;
  TramiteSalida: TramiteSalida;
  Transferencia: Transferencia;
  UbicacionCompra: UbicacionCompra;
  UbicacionSalida: UbicacionSalida;
  UnaVista: UnaVista;
  UnirConPago: UnirConPago;
  Unirse: Unirse;
  UsuarioPublico: UsuarioPublico;
  ValidacionRegistro: ValidacionRegistro;
  Valoracion: Valoracion;
  ValorLimite: ValorLimite;
  ValorRecibido: ValorRecibido;
  VentaReciente: VentaReciente;
  VentasDepartamento: VentasDepartamento;
  VentasDeUnaRifa: VentasDeUnaRifa;
  VentasDia: VentasDia;
  VentasHoy: VentasHoy;
  VentasRifaHoy: VentasRifaHoy;
  VentasRifaRespuesta: VentasRifaRespuesta;
  VentasRifaTotal: VentasRifaTotal;
  VerDocumento: VerDocumento;
  Verificacion: Verificacion;
  VerificacionDetalle: VerificacionDetalle;
  VerificacionPanel: VerificacionPanel;
  VideollamadaPanel: VideollamadaPanel;
  VideollamadaRifador: VideollamadaRifador;
  VideoPremio: VideoPremio;
  VideoRevision: VideoRevision;
}

/** Método y ruta de cada operación del contrato («GET /admin/rifas/{codigo}»). */
export const RUTAS_CONTRATO: readonly string[] = [
  "DELETE /acceso/sesiones/actual",
  "DELETE /admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}",
  "DELETE /admin/finanzas/desembolsos/{codigo}/retencion",
  "DELETE /admin/finanzas/devoluciones/{codigo}/retencion",
  "DELETE /admin/preguntas/{codigo}/ocultamiento",
  "DELETE /admin/reportes/{codigo}/toma",
  "DELETE /admin/ventas/suspension",
  "DELETE /admin/videos/{codigo}/toma",
  "DELETE /archivos/{referencia}",
  "DELETE /asistente/conversaciones/{conversacion_id}",
  "DELETE /bloqueos/{codigo}",
  "DELETE /cuenta/control/limites/{periodo}",
  "DELETE /cuenta/control/limites/{periodo}/cambio",
  "DELETE /cuenta/control/regreso",
  "DELETE /cuenta/gustos",
  "DELETE /cuenta/gustos/detalles/{tipo}/{codigo}",
  "DELETE /grupos/{ident}/enlace",
  "DELETE /grupos/{ident}/miembros/{miembro}",
  "DELETE /grupos/{ident}/solicitud",
  "DELETE /regalos/{codigo}/aviso",
  "DELETE /reservas/{reserva_id}",
  "DELETE /rifador/preguntas/{codigo}/ocultamiento",
  "DELETE /rifador/rifas/{codigo}",
  "DELETE /rifador/rifas/{codigo}/canal/novedades/{mensaje_id}",
  "DELETE /rifador/rifas/{codigo}/en-vivo",
  "DELETE /rifador/rifas/{codigo}/evidencias/{evidencia_id}",
  "DELETE /rifador/rifas/{codigo}/premios/{premio_id}",
  "DELETE /rifas/{codigo}/en-vivo/comentarios/{comentario_id}",
  "DELETE /rifas/{codigo}/en-vivo/recordatorio",
  "DELETE /rifas/{codigo}/guardada",
  "DELETE /rifas/{codigo}/recordatorio",
  "DELETE /seguimientos/{codigo}",
  "DELETE /usuarios/yo",
  "DELETE /usuarios/yo/avisos-de-paises/{codigo}",
  "DELETE /usuarios/yo/dispositivos/{token}",
  "DELETE /videos/{codigo}/guardado",
  "DELETE /videos/{codigo}/no-me-interesa",
  "GET /admin/aprobaciones",
  "GET /admin/aprobaciones/acciones",
  "GET /admin/aprobaciones/{ident}",
  "GET /admin/aprobaciones/{ident}/acta.pdf",
  "GET /admin/asignaciones/personas",
  "GET /admin/asistente/casos",
  "GET /admin/asistente/casos/{codigo}",
  "GET /admin/asistente/consumo",
  "GET /admin/asistente/riesgo/rifas",
  "GET /admin/asistente/riesgo/rifas/{codigo}",
  "GET /admin/bitacora",
  "GET /admin/bitacora/eventos",
  "GET /admin/bitacora/eventos/{evento_id}",
  "GET /admin/bitacora/integridad",
  "GET /admin/bloqueos",
  "GET /admin/casos",
  "GET /admin/casos/resumen",
  "GET /admin/casos/{codigo}",
  "GET /admin/certificados",
  "GET /admin/configuracion",
  "GET /admin/configuracion/historial",
  "GET /admin/configuracion/paises",
  "GET /admin/configuracion/paises/{codigo}/textos",
  "GET /admin/cuentas",
  "GET /admin/cuentas-bancarias",
  "GET /admin/cuentas-bancarias/{cuenta_id}",
  "GET /admin/descubrir",
  "GET /admin/en-vivos",
  "GET /admin/en-vivos/{en_vivo_id}",
  "GET /admin/en-vivos/{en_vivo_id}/comentarios",
  "GET /admin/entregas",
  "GET /admin/entregas/reporte-premios",
  "GET /admin/entregas/{codigo}",
  "GET /admin/equipo",
  "GET /admin/finanzas/breb/ajustes",
  "GET /admin/finanzas/breb/correos",
  "GET /admin/finanzas/breb/correos/{correo_id}",
  "GET /admin/finanzas/breb/extracto",
  "GET /admin/finanzas/breb/extracto/{dia}",
  "GET /admin/finanzas/breb/por-aprobar",
  "GET /admin/finanzas/breb/por-transferir",
  "GET /admin/finanzas/breb/resumen",
  "GET /admin/finanzas/breb/transferencias/{transferencia_id}",
  "GET /admin/finanzas/comisiones",
  "GET /admin/finanzas/comisiones.{formato}",
  "GET /admin/finanzas/compradores.{formato}",
  "GET /admin/finanzas/conciliacion",
  "GET /admin/finanzas/conciliacion/{codigo}",
  "GET /admin/finanzas/conciliacion/{codigo}/partidas.{formato}",
  "GET /admin/finanzas/contracargos",
  "GET /admin/finanzas/contracargos/{codigo}",
  "GET /admin/finanzas/corte.{formato}",
  "GET /admin/finanzas/cortes",
  "GET /admin/finanzas/derechos",
  "GET /admin/finanzas/derechos.{formato}",
  "GET /admin/finanzas/desembolsos",
  "GET /admin/finanzas/desembolsos/{codigo}",
  "GET /admin/finanzas/deudas-rifadores",
  "GET /admin/finanzas/devoluciones",
  "GET /admin/finanzas/devoluciones/{codigo}",
  "GET /admin/finanzas/libro",
  "GET /admin/finanzas/pagos-por-revisar",
  "GET /admin/finanzas/pagos-solos",
  "GET /admin/finanzas/resumen",
  "GET /admin/fotos",
  "GET /admin/juego/autoexclusiones",
  "GET /admin/juego/autoexclusiones/{codigo}",
  "GET /admin/juego/autoexclusiones/{codigo}/constancia.pdf",
  "GET /admin/juego/devoluciones",
  "GET /admin/juego/informe.{formato}",
  "GET /admin/juego/intentos",
  "GET /admin/juego/intentos/{intento_id}",
  "GET /admin/juego/pedidos",
  "GET /admin/juego/resumen",
  "GET /admin/motivos",
  "GET /admin/operador/modo",
  "GET /admin/operador/tramites",
  "GET /admin/pendientes",
  "GET /admin/permisos",
  "GET /admin/personas/{codigo}/foto",
  "GET /admin/piloto/envios",
  "GET /admin/piloto/invitados",
  "GET /admin/regalos",
  "GET /admin/regalos/metricas",
  "GET /admin/regalos/{codigo}",
  "GET /admin/regalos/{codigo}/comprobacion",
  "GET /admin/reportes",
  "GET /admin/reportes/{codigo}",
  "GET /admin/reportes/{codigo}/conversacion",
  "GET /admin/respaldos",
  "GET /admin/respaldos/casos/{caso}",
  "GET /admin/respaldos/fondo",
  "GET /admin/respaldos/reporte.{formato}",
  "GET /admin/respaldos/{codigo}",
  "GET /admin/revision-automatica",
  "GET /admin/revision-automatica/areas/{area}",
  "GET /admin/revision-automatica/areas/{area}/simulacion",
  "GET /admin/revision-automatica/casos",
  "GET /admin/revision-automatica/casos/{codigo}",
  "GET /admin/revision-automatica/muestra",
  "GET /admin/rifas",
  "GET /admin/rifas/{codigo}",
  "GET /admin/rifas/{codigo}/acta-entrega.pdf",
  "GET /admin/rifas/{codigo}/declaracion.pdf",
  "GET /admin/rifas/{codigo}/derechos.pdf",
  "GET /admin/rifas/{codigo}/documentos",
  "GET /admin/rifas/{codigo}/ganador-no-vendido",
  "GET /admin/rifas/{codigo}/liquidacion",
  "GET /admin/rifas/{codigo}/portada",
  "GET /admin/rifas/{codigo}/reporte-previo-autoridad.{formato}",
  "GET /admin/rifas/{codigo}/solicitud-autorizacion.pdf",
  "GET /admin/rifas/{codigo}/territorio",
  "GET /admin/sanciones",
  "GET /admin/sanciones/{codigo}",
  "GET /admin/sorteos",
  "GET /admin/sorteos/calendario",
  "GET /admin/sorteos/lecturas/{lectura_id}",
  "GET /admin/sorteos/proximos",
  "GET /admin/sorteos/proximos/{codigo}",
  "GET /admin/sorteos/{sorteo_id}",
  "GET /admin/tramites",
  "GET /admin/transparencia/autoridad/boletos",
  "GET /admin/transparencia/autoridad/boletos-blockchain.csv",
  "GET /admin/transparencia/autoridad/boletos/{codigo}",
  "GET /admin/transparencia/autoridad/sorteos/{codigo}/comprobacion",
  "GET /admin/transparencia/autoridad/transmisiones",
  "GET /admin/transparencia/autoridad/transmisiones/{codigo}",
  "GET /admin/transparencia/avisos-autoridad",
  "GET /admin/transparencia/lotes",
  "GET /admin/transparencia/lotes/{codigo}",
  "GET /admin/transparencia/sorteos",
  "GET /admin/transparencia/sorteos/{codigo}",
  "GET /admin/transparencia/transmisiones/{codigo}",
  "GET /admin/ventas/suspension",
  "GET /admin/verificaciones",
  "GET /admin/verificaciones/{verificacion_id}",
  "GET /admin/videollamadas",
  "GET /admin/videos",
  "GET /admin/videos/{codigo}",
  "GET /admin/videos/{codigo}/premios",
  "GET /archivos/{referencia}",
  "GET /archivos/{referencia}/contenido",
  "GET /asistente/acciones/{accion_id}",
  "GET /asistente/conversaciones",
  "GET /asistente/conversaciones/{conversacion_id}",
  "GET /asistente/presentacion",
  "GET /avisos",
  "GET /avisos/navegador",
  "GET /avisos/no-leidos",
  "GET /ayuda/preguntas",
  "GET /boletos",
  "GET /boletos/{boleto_id}",
  "GET /boletos/{boleto_id}/comprobante.pdf",
  "GET /boletos/{boleto_id}/prueba-sello.pdf",
  "GET /boletos/{boleto_id}/sello",
  "GET /boletos/{boleto_id}/sello/prueba.ots",
  "GET /buscar",
  "GET /calendario/festivos",
  "GET /categorias",
  "GET /categorias/catalogo",
  "GET /compradores/{alias}",
  "GET /comunidad",
  "GET /comunidad/busqueda",
  "GET /conversaciones/{ident}",
  "GET /conversaciones/{ident}/comprador",
  "GET /conversaciones/{ident}/mensajes",
  "GET /cuenta/amigos",
  "GET /cuenta/autorizaciones.pdf",
  "GET /cuenta/bloqueos",
  "GET /cuenta/consentimientos",
  "GET /cuenta/control",
  "GET /cuenta/control/actividad",
  "GET /cuenta/control/constancia.pdf",
  "GET /cuenta/guardados",
  "GET /cuenta/gustos",
  "GET /cuenta/jugador",
  "GET /cuenta/perfil-social",
  "GET /cuenta/perfil-social/vista-publica",
  "GET /cuenta/privacidad",
  "GET /cuenta/reclamos",
  "GET /cuenta/reclamos/tipos",
  "GET /cuenta/reclamos/{numero}",
  "GET /cuenta/reclamos/{numero}/respuesta.pdf",
  "GET /cuenta/rifas-guardadas",
  "GET /cuenta/sanciones",
  "GET /descubrir",
  "GET /descubrir/intereses",
  "GET /en-vivos",
  "GET /ensayo/buzon",
  "GET /ensayo/reloj",
  "GET /entorno",
  "GET /fiscalizacion/derechos",
  "GET /fiscalizacion/exportaciones",
  "GET /fiscalizacion/resultados",
  "GET /fiscalizacion/resumen",
  "GET /fiscalizacion/rifas",
  "GET /fiscalizacion/rifas/{codigo}",
  "GET /fiscalizacion/rifas/{codigo}/acta.pdf",
  "GET /fiscalizacion/ventas",
  "GET /grupos",
  "GET /grupos/enlace/{codigo}",
  "GET /grupos/invitaciones",
  "GET /grupos/para-invitar",
  "GET /grupos/publicos",
  "GET /grupos/{ident}",
  "GET /grupos/{ident}/foto",
  "GET /grupos/{ident}/invitables",
  "GET /grupos/{ident}/miembros",
  "GET /grupos/{ident}/rifas",
  "GET /grupos/{ident}/solicitudes",
  "GET /identidad/avance",
  "GET /idiomas",
  "GET /legales/{cual}.pdf",
  "GET /loterias",
  "GET /loterias/{codigo}/fechas",
  "GET /mensajes/adjuntos/{referencia}",
  "GET /mensajes/bandeja",
  "GET /mensajes/contador",
  "GET /mensajes/eventos",
  "GET /mensajes/novedades",
  "GET /mensajes/solicitudes",
  "GET /municipios",
  "GET /municipios/cercano",
  "GET /municipios/departamentos",
  "GET /municipios/ubicacion",
  "GET /municipios/{codigo}",
  "GET /pagos/{referencia}",
  "GET /pagos/{referencia}/boletos.pdf",
  "GET /pagos/{referencia}/comprobante.pdf",
  "GET /pagos/{referencia}/devolucion.pdf",
  "GET /pagos/{referencia}/documentos",
  "GET /pagos/{referencia}/transferencia",
  "GET /pagos/{referencia}/vuelta",
  "GET /paises",
  "GET /parametros",
  "GET /perfiles/{codigo}/foto",
  "GET /piloto/consentimiento",
  "GET /premios",
  "GET /premios/{boleto_id}",
  "GET /premios/{boleto_id}/acta.pdf",
  "GET /premios/{boleto_id}/declaracion.pdf",
  "GET /premios/{boleto_id}/documentos",
  "GET /premios/{boleto_id}/respaldo",
  "GET /regalos",
  "GET /regalos/{codigo}",
  "GET /regalos/{codigo}/documento.pdf",
  "GET /regalos/{codigo}/ganadores/{ganador_id}/archivo",
  "GET /regalos/{codigo}/lista.json",
  "GET /regalos/{codigo}/prueba",
  "GET /reportes/estado",
  "GET /reportes/motivos",
  "GET /reservas/{reserva_id}",
  "GET /reservas/{reserva_id}/pagos/formulario",
  "GET /reservas/{reserva_id}/resultado",
  "GET /respaldos/{codigo}",
  "GET /respaldos/{codigo}/documento.pdf",
  "GET /rifador/cuenta-bancaria",
  "GET /rifador/cuenta-bancaria/bancos",
  "GET /rifador/documentos",
  "GET /rifador/extracto",
  "GET /rifador/extracto.{formato}",
  "GET /rifador/historial",
  "GET /rifador/inicio",
  "GET /rifador/perfil",
  "GET /rifador/perfil-publico",
  "GET /rifador/perfil-publico/ciudad-sugerida",
  "GET /rifador/preguntas",
  "GET /rifador/regalos/{codigo}",
  "GET /rifador/regalos/{codigo}/ganadores/{ganador_id}/datos",
  "GET /rifador/respuestas-automaticas",
  "GET /rifador/respuestas-automaticas/registro",
  "GET /rifador/rifas",
  "GET /rifador/rifas/{codigo}",
  "GET /rifador/rifas/{codigo}/acta-entrega.pdf",
  "GET /rifador/rifas/{codigo}/afiche.pdf",
  "GET /rifador/rifas/{codigo}/compradores",
  "GET /rifador/rifas/{codigo}/comprobante-publicacion.pdf",
  "GET /rifador/rifas/{codigo}/desembolso",
  "GET /rifador/rifas/{codigo}/dia-sorteo",
  "GET /rifador/rifas/{codigo}/documentos",
  "GET /rifador/rifas/{codigo}/en-vivo",
  "GET /rifador/rifas/{codigo}/en-vivo/comentarios",
  "GET /rifador/rifas/{codigo}/entrega",
  "GET /rifador/rifas/{codigo}/liquidacion",
  "GET /rifador/rifas/{codigo}/liquidacion.pdf",
  "GET /rifador/rifas/{codigo}/numeros-disponibles.pdf",
  "GET /rifador/rifas/{codigo}/numeros/{numero}",
  "GET /rifador/rifas/{codigo}/regalos",
  "GET /rifador/rifas/{codigo}/reglamento.pdf",
  "GET /rifador/rifas/{codigo}/reporte-previo.{formato}",
  "GET /rifador/rifas/{codigo}/reporte-ventas.{formato}",
  "GET /rifador/rifas/{codigo}/respaldo",
  "GET /rifador/rifas/{codigo}/respuestas-automaticas",
  "GET /rifador/rifas/{codigo}/respuestas-automaticas/registro",
  "GET /rifador/rifas/{codigo}/resumen",
  "GET /rifador/rifas/{codigo}/sellos",
  "GET /rifador/rifas/{codigo}/sellos.csv",
  "GET /rifador/rifas/{codigo}/sorteo",
  "GET /rifador/rifas/{codigo}/tipo-sorteo",
  "GET /rifador/rifas/{codigo}/transferencia.pdf",
  "GET /rifador/rifas/{codigo}/ventas",
  "GET /rifador/rifas/{codigo}/ventas/recientes",
  "GET /rifador/soporte",
  "GET /rifador/soporte/tipos",
  "GET /rifador/soporte/{numero}",
  "GET /rifador/soporte/{numero}/respuesta.pdf",
  "GET /rifador/ventas",
  "GET /rifador/verificacion",
  "GET /rifador/videos",
  "GET /rifador/videos/reglas",
  "GET /rifador/videos/{codigo}",
  "GET /rifadores/{codigo}/entregas",
  "GET /rifadores/{codigo}/perfil",
  "GET /rifadores/{codigo}/rifas",
  "GET /rifadores/{codigo}/videos",
  "GET /rifas",
  "GET /rifas/{codigo}",
  "GET /rifas/{codigo}/acta-resultado.pdf",
  "GET /rifas/{codigo}/canal",
  "GET /rifas/{codigo}/conteos",
  "GET /rifas/{codigo}/documentos",
  "GET /rifas/{codigo}/en-vivo",
  "GET /rifas/{codigo}/en-vivo/mio",
  "GET /rifas/{codigo}/en-vivo/publico",
  "GET /rifas/{codigo}/en-vivo/pulso",
  "GET /rifas/{codigo}/fotos/{n}",
  "GET /rifas/{codigo}/garantias",
  "GET /rifas/{codigo}/lista-vendidos",
  "GET /rifas/{codigo}/lista-vendidos.json",
  "GET /rifas/{codigo}/numeros",
  "GET /rifas/{codigo}/numeros/azar",
  "GET /rifas/{codigo}/numeros/eventos",
  "GET /rifas/{codigo}/numeros/rango",
  "GET /rifas/{codigo}/numeros/{numero}",
  "GET /rifas/{codigo}/portada",
  "GET /rifas/{codigo}/preguntas",
  "GET /rifas/{codigo}/premios/{orden}/fotos/{n}",
  "GET /rifas/{codigo}/prueba-sorteo",
  "GET /rifas/{codigo}/prueba-sorteo.{formato}",
  "GET /rifas/{codigo}/recordatorio",
  "GET /rifas/{codigo}/regalos",
  "GET /rifas/{codigo}/reglamento.pdf",
  "GET /rifas/{codigo}/resultado",
  "GET /rifas/{codigo}/sorteo-en-vivo",
  "GET /rifas/{codigo}/video",
  "GET /rifas/{codigo}/video/portada",
  "GET /salud",
  "GET /tamanos-rifa",
  "GET /textos-legales/{clave}",
  "GET /usuarios/yo",
  "GET /usuarios/yo/avisos-de-paises",
  "GET /usuarios/yo/cuenta",
  "GET /usuarios/yo/notificaciones",
  "GET /usuarios/yo/textos-legales",
  "GET /usuarios/{codigo}/seguidores",
  "GET /usuarios/{codigo}/seguidos",
  "GET /verificador/{codigo}",
  "GET /verificador/{codigo}/datos.json",
  "GET /verificador/{codigo}/prueba.ots",
  "GET /verificador/{codigo}/sello",
  "GET /videos/{codigo}",
  "GET /videos/{codigo}/contenido",
  "GET /videos/{codigo}/por-que",
  "GET /videos/{codigo}/portada",
  "PATCH /conversaciones/{ident}/ajustes",
  "PATCH /cuenta/gustos",
  "PATCH /cuenta/perfil-social",
  "PATCH /grupos/{ident}",
  "PATCH /grupos/{ident}/miembros/{miembro}",
  "PATCH /rifador/perfil-publico",
  "PATCH /usuarios/yo",
  "POST /acceso/codigos",
  "POST /acceso/panel/ingreso",
  "POST /acceso/panel/segundo-factor",
  "POST /acceso/sesiones",
  "POST /admin/apelaciones/{codigo}/cambio",
  "POST /admin/apelaciones/{codigo}/confirmacion",
  "POST /admin/apelaciones/{codigo}/levantamiento",
  "POST /admin/aprobaciones",
  "POST /admin/aprobaciones/{ident}/aprobacion",
  "POST /admin/aprobaciones/{ident}/cancelacion",
  "POST /admin/aprobaciones/{ident}/rechazo",
  "POST /admin/asistente/casos/{codigo}/cierre",
  "POST /admin/asistente/casos/{codigo}/correccion",
  "POST /admin/asistente/casos/{codigo}/escalamiento",
  "POST /admin/asistente/casos/{codigo}/toma",
  "POST /admin/asistente/riesgo/contenido",
  "POST /admin/avisos/correos-bloqueados/liberacion",
  "POST /admin/bitacora/exportaciones",
  "POST /admin/casos",
  "POST /admin/casos/{codigo}/asignacion",
  "POST /admin/casos/{codigo}/decision",
  "POST /admin/casos/{codigo}/escalamiento",
  "POST /admin/casos/{codigo}/mensajes",
  "POST /admin/casos/{codigo}/resolucion",
  "POST /admin/certificados/{renovacion_id}/decision",
  "POST /admin/configuracion/cambios",
  "POST /admin/configuracion/paises/{codigo}/textos",
  "POST /admin/configuracion/paises/{codigo}/textos/{texto_id}/revision",
  "POST /admin/cuentas-bancarias/{cuenta_id}/decision",
  "POST /admin/descubrir/ejemplo",
  "POST /admin/descubrir/pesos",
  "POST /admin/descubrir/prueba",
  "POST /admin/descubrir/prueba/fin",
  "POST /admin/en-vivos/{en_vivo_id}/comentarios",
  "POST /admin/en-vivos/{en_vivo_id}/corte",
  "POST /admin/en-vivos/{en_vivo_id}/levantar",
  "POST /admin/en-vivos/{en_vivo_id}/sin-falta",
  "POST /admin/entregas/{codigo}/cierre",
  "POST /admin/entregas/{codigo}/correccion",
  "POST /admin/entregas/{codigo}/incumplimiento",
  "POST /admin/entregas/{codigo}/mensajes",
  "POST /admin/entregas/{codigo}/pausa",
  "POST /admin/entregas/{codigo}/prorroga",
  "POST /admin/entregas/{codigo}/reanudacion",
  "POST /admin/entregas/{codigo}/verificacion/decision",
  "POST /admin/finanzas/breb/correos",
  "POST /admin/finanzas/breb/correos/{correo_id}/aprobacion",
  "POST /admin/finanzas/breb/correos/{correo_id}/desconectar",
  "POST /admin/finanzas/breb/extracto",
  "POST /admin/finanzas/breb/llave",
  "POST /admin/finanzas/breb/llave/qr",
  "POST /admin/finanzas/breb/transferencias/buscar",
  "POST /admin/finanzas/breb/transferencias/{transferencia_id}/caso",
  "POST /admin/finanzas/breb/transferencias/{transferencia_id}/descartar",
  "POST /admin/finanzas/breb/transferencias/{transferencia_id}/devolver",
  "POST /admin/finanzas/breb/transferencias/{transferencia_id}/encontrada",
  "POST /admin/finanzas/breb/transferencias/{transferencia_id}/unir",
  "POST /admin/finanzas/conciliacion/{codigo}/cierre",
  "POST /admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}",
  "POST /admin/finanzas/contracargos/{codigo}/aceptacion",
  "POST /admin/finanzas/contracargos/{codigo}/respuesta",
  "POST /admin/finanzas/contracargos/{codigo}/revision",
  "POST /admin/finanzas/cortes",
  "POST /admin/finanzas/derechos/{codigo}/giro",
  "POST /admin/finanzas/desembolsos/{codigo}/aprobacion",
  "POST /admin/finanzas/desembolsos/{codigo}/freno",
  "POST /admin/finanzas/desembolsos/{codigo}/retencion",
  "POST /admin/finanzas/desembolsos/{codigo}/solicitud",
  "POST /admin/finanzas/devoluciones",
  "POST /admin/finanzas/devoluciones/{codigo}/aprobacion",
  "POST /admin/finanzas/devoluciones/{codigo}/reintento",
  "POST /admin/finanzas/devoluciones/{codigo}/retencion",
  "POST /admin/finanzas/pagos-solos/apagado",
  "POST /admin/fotos/{codigo}/decision",
  "POST /admin/fraude/evaluaciones",
  "POST /admin/juego/autoexclusiones/{codigo}/datos",
  "POST /admin/juego/intentos/{intento_id}/decision",
  "POST /admin/juego/intentos/{intento_id}/verificacion",
  "POST /admin/juego/pedidos",
  "POST /admin/juego/pedidos/{pedido_id}/aplicacion",
  "POST /admin/juego/pedidos/{pedido_id}/codigo",
  "POST /admin/juego/pedidos/{pedido_id}/descarte",
  "POST /admin/piloto/consentimientos/consulta",
  "POST /admin/piloto/invitados",
  "POST /admin/piloto/invitados/retiro",
  "POST /admin/preguntas/{codigo}/ocultamiento",
  "POST /admin/regalos/{codigo}/detencion",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/freno/levantamiento",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/mensaje",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/aceptacion",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/prueba/pedido",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/resolucion",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/sancion",
  "POST /admin/regalos/{codigo}/ganadores/{ganador_id}/ultimo-plazo",
  "POST /admin/reportes/{codigo}/descarte",
  "POST /admin/reportes/{codigo}/reclamo",
  "POST /admin/reportes/{codigo}/sancion",
  "POST /admin/reportes/{codigo}/toma",
  "POST /admin/respaldos/casos/{caso}/cobros",
  "POST /admin/respaldos/casos/{caso}/compra",
  "POST /admin/respaldos/casos/{caso}/compra/rechazo",
  "POST /admin/respaldos/casos/{caso}/entrega",
  "POST /admin/respaldos/casos/{caso}/llamadas",
  "POST /admin/respaldos/casos/{caso}/rifador-entrego",
  "POST /admin/respaldos/fondo/aportes",
  "POST /admin/respaldos/{codigo}/anulacion",
  "POST /admin/respaldos/{codigo}/poliza",
  "POST /admin/respaldos/{codigo}/tope",
  "POST /admin/respaldos/{codigo}/tope/rechazo",
  "POST /admin/revision-automatica/areas/{area}/apagado",
  "POST /admin/revision-automatica/areas/{area}/encendido",
  "POST /admin/revision-automatica/areas/{area}/reintento",
  "POST /admin/revision-automatica/muestra/{codigo}/respuesta",
  "POST /admin/rifas/{codigo}/asignacion",
  "POST /admin/rifas/{codigo}/cierre-ventas",
  "POST /admin/rifas/{codigo}/decision",
  "POST /admin/rifas/{codigo}/desistimiento",
  "POST /admin/rifas/{codigo}/fecha-sorteo",
  "POST /admin/rifas/{codigo}/fecha-sorteo/pedido",
  "POST /admin/rifas/{codigo}/fecha-sorteo/sin-cambio",
  "POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion",
  "POST /admin/rifas/{codigo}/liquidacion",
  "POST /admin/rifas/{codigo}/premios/devolucion",
  "POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion",
  "POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion",
  "POST /admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo",
  "POST /admin/rifas/{codigo}/premios/{premio_id}/aprobacion",
  "POST /admin/rifas/{codigo}/radicacion",
  "POST /admin/rifas/{codigo}/reapertura",
  "POST /admin/rifas/{codigo}/reapertura/aprobacion",
  "POST /admin/rifas/{codigo}/reapertura/rechazo",
  "POST /admin/rifas/{codigo}/reporte-previo",
  "POST /admin/rifas/{codigo}/respuesta-operador",
  "POST /admin/sanciones/{codigo}/levantamiento",
  "POST /admin/sanciones/{codigo}/rechazo",
  "POST /admin/sanciones/{codigo}/segunda-aprobacion",
  "POST /admin/sorteos/{sorteo_id}/capturas",
  "POST /admin/sorteos/{sorteo_id}/confirmacion",
  "POST /admin/sorteos/{sorteo_id}/correccion",
  "POST /admin/sorteos/{sorteo_id}/correccion/aprobacion",
  "POST /admin/sorteos/{sorteo_id}/correccion/rechazo",
  "POST /admin/sorteos/{sorteo_id}/decision",
  "POST /admin/sorteos/{sorteo_id}/lectura",
  "POST /admin/sorteos/{sorteo_id}/lectura/descarte",
  "POST /admin/sorteos/{sorteo_id}/pedidos-captura",
  "POST /admin/sorteos/{sorteo_id}/pedidos-confirmacion",
  "POST /admin/tramites/{codigo}/asignacion",
  "POST /admin/transparencia/ensayo/simular",
  "POST /admin/transparencia/lotes/{codigo}/reintento",
  "POST /admin/transparencia/lotes/{codigo}/revision",
  "POST /admin/transparencia/sorteos/{codigo}/acta/firmas",
  "POST /admin/transparencia/sorteos/{codigo}/armado",
  "POST /admin/transparencia/sorteos/{codigo}/confirmacion",
  "POST /admin/transparencia/sorteos/{codigo}/decisiones",
  "POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion",
  "POST /admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo",
  "POST /admin/transparencia/sorteos/{codigo}/reprogramaciones",
  "POST /admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion",
  "POST /admin/transparencia/transmisiones/{codigo}/aviso",
  "POST /admin/transparencia/transmisiones/{codigo}/claves",
  "POST /admin/transparencia/transmisiones/{codigo}/fin",
  "POST /admin/transparencia/transmisiones/{codigo}/inicio",
  "POST /admin/transparencia/transmisiones/{codigo}/senal",
  "POST /admin/transparencia/transmisiones/{codigo}/senales",
  "POST /admin/usuarios/{codigo}/bloqueo",
  "POST /admin/usuarios/{codigo}/bloqueo/levantamiento",
  "POST /admin/ventas/suspension",
  "POST /admin/verificaciones/{verificacion_id}/asignacion",
  "POST /admin/verificaciones/{verificacion_id}/decision",
  "POST /admin/verificaciones/{verificacion_id}/documento",
  "POST /admin/videollamadas/{videollamada_id}/resultado",
  "POST /admin/videos/{codigo}/aprobacion",
  "POST /admin/videos/{codigo}/aprobacion/deshacer",
  "POST /admin/videos/{codigo}/rechazo",
  "POST /admin/videos/{codigo}/retiro",
  "POST /admin/videos/{codigo}/toma",
  "POST /archivos",
  "POST /asistente/acciones/{accion_id}/cancelacion",
  "POST /asistente/acciones/{accion_id}/confirmacion",
  "POST /asistente/acciones/{accion_id}/deshacer",
  "POST /asistente/conversaciones",
  "POST /asistente/conversaciones/{conversacion_id}/mensajes",
  "POST /asistente/mensajes/{mensaje_id}/reporte",
  "POST /asistente/mensajes/{mensaje_id}/valoracion",
  "POST /asistente/pausa",
  "POST /asistente/preguntas/{codigo}/sugerencia",
  "POST /asistente/respuestas-automaticas/reporte",
  "POST /asistente/sugerencias-respuesta",
  "POST /avisos/correo/ses",
  "POST /avisos/lectura",
  "POST /avisos/{aviso_id}/lectura",
  "POST /conversaciones",
  "POST /conversaciones/{ident}/lectura",
  "POST /conversaciones/{ident}/mensajes",
  "POST /cuenta/consentimientos/retiro",
  "POST /cuenta/control/autoexclusion",
  "POST /cuenta/control/autoexclusion/codigo",
  "POST /cuenta/control/limites/{periodo}/cambio/confirmacion",
  "POST /cuenta/control/pausa",
  "POST /cuenta/control/pregunta/vista",
  "POST /cuenta/control/regreso",
  "POST /cuenta/control/regreso/codigo",
  "POST /cuenta/control/regreso/confirmacion",
  "POST /cuenta/gustos/propuestas/{categoria}",
  "POST /cuenta/jugador/confirmacion",
  "POST /cuenta/jugador/lecturas",
  "POST /cuenta/reclamos",
  "POST /cuenta/reclamos/{numero}/cierre",
  "POST /cuenta/reclamos/{numero}/mensajes",
  "POST /cuenta/sanciones/{codigo}/apelacion",
  "POST /dinero/avisos/banco",
  "POST /dinero/avisos/pasarela",
  "POST /ensayo/asistente/mensaje-comprador",
  "POST /ensayo/banco/{codigo}/resultado",
  "POST /ensayo/operador/{codigo}/respuesta",
  "POST /ensayo/pasarela/contracargos",
  "POST /ensayo/pasarela/contracargos/{codigo}/resultado",
  "POST /ensayo/pasarela/corte",
  "POST /ensayo/pasarela/devoluciones/{codigo}/resultado",
  "POST /ensayo/pasarela/{referencia}/resultado",
  "POST /fiscalizacion/exportaciones",
  "POST /grupos",
  "POST /grupos/{ident}/cierre",
  "POST /grupos/{ident}/enlace",
  "POST /grupos/{ident}/invitacion/rechazo",
  "POST /grupos/{ident}/invitaciones",
  "POST /grupos/{ident}/rifas",
  "POST /grupos/{ident}/salida",
  "POST /grupos/{ident}/solicitudes/{persona}/aceptacion",
  "POST /grupos/{ident}/solicitudes/{persona}/rechazo",
  "POST /grupos/{ident}/union",
  "POST /identidad/documento/lado",
  "POST /identidad/rostro",
  "POST /identidad/rostro/{prueba_id}/pasos",
  "POST /mensajes/revision",
  "POST /mensajes/solicitudes/{ident}/aceptacion",
  "POST /mensajes/solicitudes/{ident}/bloqueo",
  "POST /mensajes/solicitudes/{ident}/rechazo",
  "POST /pagos/{referencia}/transferencia/aviso",
  "POST /pagos/{referencia}/transferencia/devolucion",
  "POST /pasarela/notificaciones",
  "POST /piloto/consentimientos",
  "POST /premios/{boleto_id}/codigo",
  "POST /premios/{boleto_id}/entrega/aceptacion",
  "POST /premios/{boleto_id}/entrega/contrapropuesta",
  "POST /premios/{boleto_id}/recibido",
  "POST /premios/{boleto_id}/respaldo",
  "POST /premios/{boleto_id}/respaldo/recibido",
  "POST /premios/{boleto_id}/respaldo/respuesta",
  "POST /premios/{boleto_id}/verificacion",
  "POST /regalos/{codigo}/confirmacion",
  "POST /regalos/{codigo}/informacion",
  "POST /regalos/{codigo}/no-llego",
  "POST /reportes",
  "POST /reservas/{reserva_id}/asociacion",
  "POST /reservas/{reserva_id}/pagos",
  "POST /reservas/{reserva_id}/pagos/codigo",
  "POST /reservas/{reserva_id}/pagos/codigo/otro",
  "POST /rifador/cuenta-bancaria/certificacion",
  "POST /rifador/cuenta-bancaria/codigo",
  "POST /rifador/cuenta-bancaria/recordatorio",
  "POST /rifador/documentos/certificado",
  "POST /rifador/preguntas/{codigo}/ocultamiento",
  "POST /rifador/regalos/{codigo}/cancelacion",
  "POST /rifador/regalos/{codigo}/eleccion",
  "POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/lectura",
  "POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/prueba",
  "POST /rifador/regalos/{codigo}/ganadores/{ganador_id}/respuesta",
  "POST /rifador/registro",
  "POST /rifador/registro/validacion",
  "POST /rifador/rifas",
  "POST /rifador/rifas/{codigo}/canal/novedades",
  "POST /rifador/rifas/{codigo}/en-vivo/comentarios/{comentario_id}/callar",
  "POST /rifador/rifas/{codigo}/en-vivo/latido",
  "POST /rifador/rifas/{codigo}/en-vivo/sala",
  "POST /rifador/rifas/{codigo}/en-vivo/salir",
  "POST /rifador/rifas/{codigo}/en-vivo/terminar",
  "POST /rifador/rifas/{codigo}/entrega/aceptacion",
  "POST /rifador/rifas/{codigo}/entrega/acta",
  "POST /rifador/rifas/{codigo}/entrega/propuesta",
  "POST /rifador/rifas/{codigo}/envio",
  "POST /rifador/rifas/{codigo}/evidencias",
  "POST /rifador/rifas/{codigo}/factura/lectura",
  "POST /rifador/rifas/{codigo}/pago-previo",
  "POST /rifador/rifas/{codigo}/premios",
  "POST /rifador/rifas/{codigo}/premios/{premio_id}/evidencias",
  "POST /rifador/rifas/{codigo}/publicacion",
  "POST /rifador/rifas/{codigo}/reenvio",
  "POST /rifador/rifas/{codigo}/regalos",
  "POST /rifador/rifas/{codigo}/reprogramaciones",
  "POST /rifador/rifas/{codigo}/respaldo/codigo",
  "POST /rifador/rifas/{codigo}/respaldo/firma",
  "POST /rifador/rifas/{codigo}/respaldo/tope",
  "POST /rifador/rifas/{codigo}/serial/lectura",
  "POST /rifador/soporte",
  "POST /rifador/soporte/{numero}/cierre",
  "POST /rifador/soporte/{numero}/mensajes",
  "POST /rifador/verificacion",
  "POST /rifador/verificacion/videollamada",
  "POST /rifador/videos",
  "POST /rifador/videos/revision-previa",
  "POST /rifador/videos/{codigo}/retiro",
  "POST /rifas/{codigo}/en-vivo/comentarios",
  "POST /rifas/{codigo}/en-vivo/presencia",
  "POST /rifas/{codigo}/en-vivo/reportes",
  "POST /rifas/{codigo}/preguntas",
  "POST /rifas/{codigo}/reservas",
  "POST /rifas/{codigo}/sorteo-en-vivo/presencia",
  "POST /simulaciones",
  "POST /transmisiones/avisos/mux",
  "POST /usuarios/yo/contacto",
  "POST /usuarios/yo/contacto/confirmacion",
  "POST /usuarios/yo/dispositivos",
  "POST /usuarios/yo/textos-legales",
  "POST /verificador/pdf",
  "POST /verificador/reportes",
  "POST /videos/vistas",
  "POST /videos/{codigo}/compartidos",
  "POST /videos/{codigo}/vistas",
  "PUT /admin/asistente/consumo/{usuario_id}/limite",
  "PUT /admin/finanzas/breb/ajustes",
  "PUT /admin/respaldos/casos/{caso}/cita",
  "PUT /admin/respaldos/casos/{caso}/cotizacion",
  "PUT /admin/rifas/{codigo}/territorio",
  "PUT /admin/transparencia/transmisiones/{codigo}/prueba",
  "PUT /admin/videollamadas/{videollamada_id}/agenda",
  "PUT /admin/videos/{codigo}/premios",
  "PUT /bloqueos/{codigo}",
  "PUT /cuenta/control/limites/{periodo}",
  "PUT /cuenta/gustos/categorias/{categoria}",
  "PUT /cuenta/jugador",
  "PUT /cuenta/privacidad",
  "PUT /ensayo/reloj",
  "PUT /premios/{boleto_id}/declaracion",
  "PUT /regalos/{codigo}/aviso",
  "PUT /regalos/{codigo}/datos",
  "PUT /rifador/avisos/sorteo-aleatorio",
  "PUT /rifador/cuenta-bancaria",
  "PUT /rifador/preguntas/{codigo}/respuesta",
  "PUT /rifador/regalos/{codigo}/fecha",
  "PUT /rifador/rifas/{codigo}/compra-minima",
  "PUT /rifador/rifas/{codigo}/en-vivo/fijado",
  "PUT /rifador/rifas/{codigo}/en-vivo/grabacion",
  "PUT /rifador/rifas/{codigo}/en-vivo/programado",
  "PUT /rifador/rifas/{codigo}/entrega/declaracion-ganador",
  "PUT /rifador/rifas/{codigo}/entrega/vivienda/{paso}",
  "PUT /rifador/rifas/{codigo}/gastos",
  "PUT /rifador/rifas/{codigo}/modo-premio",
  "PUT /rifador/rifas/{codigo}/numeros",
  "PUT /rifador/rifas/{codigo}/poliza",
  "PUT /rifador/rifas/{codigo}/premio",
  "PUT /rifador/rifas/{codigo}/premios/orden",
  "PUT /rifador/rifas/{codigo}/premios/{premio_id}",
  "PUT /rifador/rifas/{codigo}/respaldo/poliza",
  "PUT /rifador/rifas/{codigo}/respuestas-automaticas",
  "PUT /rifador/rifas/{codigo}/sorteo",
  "PUT /rifador/rifas/{codigo}/tipo-sorteo",
  "PUT /rifas/{codigo}/en-vivo/me-gusta",
  "PUT /rifas/{codigo}/en-vivo/recordatorio",
  "PUT /rifas/{codigo}/guardada",
  "PUT /rifas/{codigo}/recordatorio",
  "PUT /seguimientos/{codigo}",
  "PUT /usuarios/yo/avisos-de-paises/{codigo}",
  "PUT /usuarios/yo/datos",
  "PUT /usuarios/yo/notificaciones",
  "PUT /videos/{codigo}/guardado",
  "PUT /videos/{codigo}/no-me-interesa",
];
