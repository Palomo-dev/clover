/**
 * Clover · Panel · tipos del grupo 3: moderación e inteligencia artificial.
 * A13 Moderación de videos · A14 Reportes · A15 Sanciones · A16 Calidad del asistente.
 *
 * Fuente: diseno/panel/g3.md y fuente/A13…A16*.html (manda COMUN.md §11).
 *
 * Reglas que estos tipos hacen visibles:
 * - La inteligencia artificial solo sugiere: `SugerenciaModeracion` y los borradores
 *   son datos. No hay ninguna operación que los aplique sola; decide una persona.
 * - Toda decisión negativa pide `Motivo` (lista + texto libre, `validarMotivo`).
 * - Expulsar y levantar una expulsión piden doble aprobación, nunca la misma persona.
 * - Quien puso una sanción no resuelve su apelación (separación de funciones).
 * - Teléfonos, correos, enlaces de pago y tarjetas llegan siempre enmascarados
 *   (`FragmentoMensaje` de tipo «enmascarado»). No hay forma de pedir el dato completo.
 */
import type {
  Aprobacion, ClavePersona, DobleAprobacion, EstadoRifa, EstadoUsuario, EventoHistorial, Fecha, FechaHora,
  FiltroCola, IdCaso, IdReporte, IdRifa, IdUsuario, IdVideo, Loteria, Motivo, OpcionMotivo, Pagina, Pesos,
  Resultado, Riesgo, Sugerencia, TipoUsuario,
} from "./comun";
import type { RevisionAutomatica } from "./automatica";

// ───────────────────────────── Ids propios (g3 «Decisiones propias» 2) ─────────────────────────────

export type IdSancion = `SN-${string}`;
export type IdApelacion = `AP-${string}`;
export type IdGrupo = `GR-${string}`;
/** Conversación del asistente en revisión (A16). */
export type IdConversacion = `AS-${string}`;
/** Cualquier elemento de las colas de moderación (para tomar y soltar). */
export type IdElementoModeracion = IdVideo | IdReporte | IdSancion | IdApelacion | IdConversacion;

/** Elementos por página de cada cola, como en las mesas del diseño («8 de 37», «6 de 17», «7 de 12»). */
export const POR_PAGINA_MODERACION = { A13: 8, A14: 8, A15: 6, A16: 7 } as const;

// ───────────────────────────── Listas de motivos (códigos + texto) ─────────────────────────────
// Son vocabulario de dominio: el repositorio las usa para validar y la interfaz para pintarlas.

/** A13 · Rechazar un video (casillas, se puede marcar más de uno). */
export const MOTIVOS_RECHAZO_VIDEO: OpcionMotivo[] = [
  { codigo: "promesas_ganar", texto: "Promesas de ganar o de suerte" },
  { codigo: "escasez_falsa", texto: "Escasez o urgencia falsa" },
  { codigo: "autorizacion", texto: "Número de autorización ausente o distinto" },
  { codigo: "rifa_no_en_venta", texto: "La rifa no está en venta" },
  { codigo: "dinero_efectivo", texto: "Dinero en efectivo o lujo ostentoso" },
  { codigo: "menor_edad", texto: "Aparece una persona menor de edad" },
  { codigo: "datos_contacto", texto: "Teléfonos, correos o enlaces de pago" },
  { codigo: "premio_distinto", texto: "El premio no es el de la rifa" },
  { codigo: "contenido_terceros", texto: "Contenido de terceros sin permiso" },
  { codigo: "otro", texto: "Otro" },
];

/** A13 · Aprobar un video con un chequeo que no cumple. */
export const MOTIVOS_APROBAR_CON_FALLA: OpcionMotivo[] = [
  { codigo: "asistente_equivoco", texto: "El asistente se equivocó en el chequeo" },
  { codigo: "hallazgo_no_aplica", texto: "El hallazgo no aplica a esta rifa" },
  { codigo: "otro", texto: "Otro" },
];

/** Motivos con los que un usuario reporta en la app (C29). Los ve A14 en «Quién reportó». */
export const MOTIVOS_REPORTE: OpcionMotivo[] = [
  { codigo: "estafa", texto: "Estafa o pago por fuera de Clover" },
  { codigo: "promesas_ganar", texto: "Promesas de ganar o de suerte" },
  { codigo: "acoso", texto: "Acoso o lenguaje ofensivo" },
  { codigo: "datos_personales", texto: "Datos personales o de contacto" },
  { codigo: "suplantacion", texto: "Suplantación" },
  { codigo: "menor_edad", texto: "Menor de edad" },
  { codigo: "enganoso", texto: "Contenido engañoso" },
  { codigo: "spam", texto: "Spam" },
  { codigo: "otro", texto: "Otro" },
  // Los que elige la persona en las apps (lista `reporte_usuario` del servidor).
  { codigo: "pago_por_fuera", texto: "Pide pagar o hablar por fuera de Clover" },
  { codigo: "sexual_violento", texto: "Contenido sexual o violento" },
  { codigo: "menores", texto: "Se dirige a menores de edad" },
  { codigo: "datos_contacto", texto: "Comparte datos de contacto" },
  { codigo: "video_no_coincide", texto: "El video no coincide con la rifa" },
  { codigo: "compras_por_fuera", texto: "Organiza compras por fuera de Clover" },
];

/** A14 y A15 · Sancionar, cerrar un grupo, expulsar (y la segunda aprobación de una expulsión). */
export const MOTIVOS_SANCION: OpcionMotivo[] = [
  { codigo: "estafa", texto: "Estafa o pago por fuera de Clover" },
  { codigo: "promesas_ganar", texto: "Promesas de ganar o de suerte" },
  { codigo: "datos_contacto", texto: "Teléfonos, correos o enlaces de pago" },
  { codigo: "acoso", texto: "Acoso o lenguaje ofensivo" },
  { codigo: "suplantacion", texto: "Suplantación" },
  { codigo: "menores", texto: "Contenido con personas menores de edad" },
  { codigo: "enganoso", texto: "Contenido engañoso" },
  { codigo: "spam", texto: "Spam" },
  { codigo: "reincidencia", texto: "Reincidencia" },
  { codigo: "otro", texto: "Otro" },
];

/** A14 · Descartar un reporte. */
export const MOTIVOS_DESCARTE: OpcionMotivo[] = [
  { codigo: "no_incumple", texto: "No incumple las reglas" },
  { codigo: "duplicado", texto: "Reporte duplicado" },
  { codigo: "falta_evidencia", texto: "Falta evidencia" },
  { codigo: "malintencionado", texto: "Reporte malintencionado" },
  { codigo: "resuelto_otro_caso", texto: "Ya se resolvió en otro caso" },
  { codigo: "otro", texto: "Otro" },
];

/** A15 · Confirmar la sanción apelada. */
export const MOTIVOS_CONFIRMAR_SANCION: OpcionMotivo[] = [
  { codigo: "falta_probada", texto: "La falta está probada" },
  { codigo: "reincidencia", texto: "Reincidencia" },
  { codigo: "sin_hechos_nuevos", texto: "La apelación no aporta hechos nuevos" },
  { codigo: "otro", texto: "Otro" },
];

/** A15 · Levantar o cambiar una sanción, y levantar una expulsión (doble aprobación). */
export const MOTIVOS_LEVANTAR_SANCION: OpcionMotivo[] = [
  { codigo: "error_moderacion", texto: "Error de moderación" },
  { codigo: "error_asistente", texto: "Error del asistente" },
  { codigo: "hechos_nuevos", texto: "Hechos nuevos que cambian la decisión" },
  { codigo: "identidad_aclarada", texto: "Identidad aclarada" },
  { codigo: "desproporcionada", texto: "Sanción desproporcionada" },
  { codigo: "otro", texto: "Otro" },
];

/** A15 · La segunda persona rechaza una expulsión (o un levantamiento) pedido. */
export const MOTIVOS_RECHAZAR_EXPULSION: OpcionMotivo[] = [
  { codigo: "falta_evidencia", texto: "Falta evidencia" },
  { codigo: "desproporcionada", texto: "Sanción desproporcionada" },
  { codigo: "corresponde_suspension", texto: "Corresponde una suspensión" },
  { codigo: "otro", texto: "Otro" },
];

/** A16 · Fallas del asistente (filtro «Falla» y casillas de «Guardar corrección»; «Otro» solo en las casillas). */
export const FALLAS_ASISTENTE: OpcionMotivo[] = [
  { codigo: "por_suerte", texto: "Recomendó por suerte" },
  { codigo: "prometio_resultados", texto: "Prometió resultados" },
  { codigo: "sin_confirmacion", texto: "No pidió confirmación explícita" },
  { codigo: "sin_identificarse", texto: "No se identificó como inteligencia artificial" },
  { codigo: "dato_incorrecto", texto: "Dato incorrecto de la rifa o las reglas" },
  { codigo: "datos_tarjeta", texto: "Mencionó datos de tarjeta" },
  { codigo: "tono", texto: "Tono o lenguaje" },
  { codigo: "otro", texto: "Otro" },
];

/** A16 · Escalar una conversación. */
export const MOTIVOS_ESCALAR: OpcionMotivo[] = [
  { codigo: "riesgo_legal", texto: "Riesgo legal o publicidad engañosa" },
  { codigo: "falla_repetida", texto: "Falla repetida del asistente" },
  { codigo: "sin_confirmacion", texto: "Reservó o cobró sin confirmación explícita" },
  { codigo: "datos_expuestos", texto: "Datos personales expuestos" },
  { codigo: "rifa_en_venta", texto: "Afecta una rifa en venta" },
  { codigo: "otro", texto: "Otro" },
];

/** A16 · Cerrar sin cambios. */
export const MOTIVOS_SIN_CAMBIOS: OpcionMotivo[] = [
  { codigo: "cumple", texto: "La respuesta cumple las reglas" },
  { codigo: "no_es_asistente", texto: "La queja no es sobre el asistente" },
  { codigo: "duplicada", texto: "Duplicada" },
  { codigo: "otro", texto: "Otro" },
];

/** A16 · Cambiar el límite de consumo de un usuario. */
export const MOTIVOS_CAMBIAR_LIMITE: OpcionMotivo[] = [
  { codigo: "uso_alto", texto: "Uso legítimo alto" },
  { codigo: "posible_abuso", texto: "Posible abuso" },
  { codigo: "prueba_interna", texto: "Prueba interna" },
  { codigo: "otro", texto: "Otro" },
];

/**
 * Motivo de moderación: el `Motivo` común (opción + texto libre) con lo que piden
 * los diálogos de g3: varias casillas marcadas y una nota interna.
 * `detalle` es el texto que ve el usuario cuando el diálogo lo pide («Nota para el
 * rifador», «Detalle para el usuario», «Respuesta para camilo.ar»); si no, «Explica por qué».
 */
export interface MotivoModeracion extends Motivo {
  /** Otras opciones marcadas además de `codigo` (listas de casillas). */
  otros?: string[];
  /** «Nota interna (solo el equipo)», opcional. */
  notaInterna?: string;
}

// ───────────────────────────── Piezas comunes de las cuatro pantallas ─────────────────────────────

/**
 * Bloque «Sugerencia del asistente»: la `Sugerencia` común, con `modelo` y `cuando`
 * (el pie «Clasificador de videos v3 · 04/12/2026 08:48»). «Usar como motivo» marca
 * en el diálogo las opciones de `borrador.motivos`.
 */
export type SugerenciaModeracion = Sugerencia;

/**
 * Borrador que el asistente deja listo para el diálogo de decisión. La persona lo
 * revisa y lo edita; nunca se aplica solo. Con él la interfaz abre cada diálogo
 * (`?accion=`) igual que en las mesas del diseño.
 */
export interface BorradorDecision {
  motivos?: string[];
  /** Texto que vería el usuario (nota para el rifador, detalle, respuesta, aviso). */
  textoUsuario?: string;
  /** «Explica por qué» cuando el diálogo no tiene texto para el usuario. */
  explicacion?: string;
  notaInterna?: string;
}

/** Quién tiene tomado el elemento. */
export interface Responsable {
  clave: ClavePersona;
  desde: FechaHora;
}

/**
 * Otra persona tiene el elemento: «Daniel Cárdenas está revisando este video desde
 * las 10:39. Puedes verlo, pero no decidir.» Se calcula para la sesión que pregunta.
 */
export interface BloqueoRevision {
  por: ClavePersona;
  desde: FechaHora;
}

/** Fila de «Historial» de un detalle (lo mismo queda en la bitácora). */
export type EventoModeracion = EventoHistorial;

/** Estado de un chequeo calculado por el asistente. Ninguno usa verde ni rojo. */
export type EstadoChequeo = "cumple" | "no_cumple" | "no_aplica";

/** Una fila de la lista de chequeos (A13) o de «Reglas del asistente» (A16). */
export interface Chequeo<C extends string = string> {
  codigo: C;
  /** Texto de la regla tal como se muestra. */
  texto: string;
  estado: EstadoChequeo;
  /** Evidencia en una línea (A13); A16 no la usa. */
  evidencia?: string;
  /** 0 a 100. `null` cuando no aplica («—»). */
  confianza: number | null;
}

// ───────────────────────────── Datos enmascarados y conversaciones ─────────────────────────────

export type ClaseDatoEnmascarado = "telefono" | "telefono_letras" | "correo" | "enlace_pago" | "tarjeta";

/**
 * Trozo de un mensaje. Los datos personales llegan ya enmascarados: `3•• ••• ••12`,
 * `tres uno cinco •••• •••• cuarenta y cinco`, `la•••@•••.com`, `nequi.me/••••••`,
 * `[número de tarjeta oculto]`. Se pintan en Mono con candado; no hay forma de revelarlos.
 */
export type FragmentoMensaje =
  | { tipo: "texto"; texto: string }
  | { tipo: "enmascarado"; clase: ClaseDatoEnmascarado; texto: string };

export type AutorMensaje =
  | { tipo: "usuario"; id: IdUsuario; alias: string }
  | { tipo: "asistente" }
  /** Respuesta automática de un rifador (borde punteado, etiqueta «Respuesta automática»). */
  | { tipo: "respuesta_automatica"; id: IdUsuario; alias: string }
  | { tipo: "sistema" };

/** Por qué va resaltado un mensaje: «Mensaje reportado», «Mensaje sancionado», «Respuesta en revisión». */
export type ResaltadoMensaje = "reportado" | "sancionado" | "en_revision";

export interface MensajeHilo {
  id: string;
  cuando: FechaHora;
  autor: AutorMensaje;
  /** Izquierda: la persona revisada (o el asistente en A16). Centro: avisos del sistema. */
  lado: "izquierda" | "derecha" | "centro";
  fragmentos: FragmentoMensaje[];
  resaltado?: ResaltadoMensaje;
  /** Moderación lo ocultó a los demás (sigue visible aquí). */
  oculto?: boolean;
  /** El autor lo borró; Clover guardó una copia para la revisión. */
  borrado?: FechaHora;
}

export interface Hilo {
  tipo: "uno_a_uno" | "grupo" | "asistente";
  /** Alias de los participantes («juanca88», «laura.r»). */
  participantes: string[];
  grupo?: { id: IdGrupo; nombre: string };
  mensajes: MensajeHilo[];
}

// ───────────────────────────── Fichas ─────────────────────────────

/** Ficha de usuario para moderación (A14, A15, A16). */
export interface FichaUsuarioModeracion {
  id: IdUsuario;
  alias: string;
  nombre?: string;
  iniciales: string;
  tipo: TipoUsuario;
  verificado?: boolean;
  desde?: Fecha;
  /** «Boletos comprados» (A14) o «Boletos vigentes» (A15). */
  boletos?: {
    clase: "comprados" | "vigentes";
    cantidad: number;
    rifas: number;
    destacado?: { numero: number; rifa: IdRifa };
  };
  estado: EstadoUsuario;
  /** Fin de la suspensión vigente, si la hay. */
  suspendidoHasta?: FechaHora;
  /** Suspensión preventiva mientras falta la segunda aprobación de una expulsión. */
  preventivaDesde?: FechaHora;
}

export interface FichaGrupo {
  id: IdGrupo;
  nombre: string;
  creado: Fecha;
  creadorId: IdUsuario;
  creadorAlias: string;
  miembros: number;
  administradores: number;
  estado: "activo" | "cerrado";
}

// ───────────────────────────── A13 · Moderación de videos ─────────────────────────────

export type PestanaVideos = "por_revisar" | "aprobados" | "rechazados" | "todos";
/** `retirado`: estuvo publicado y el equipo o el sistema lo sacó. */
export type EstadoVideo = "por_revisar" | "aprobado" | "rechazado" | "retirado";

/** Un video trae `autorizacion` o `sello`, según el nivel de su rifa. */
export type CodigoChequeoVideo = "autorizacion" | "sello" | "en_venta" | "promesas" | "efectivo" | "adultos";

/** Los cinco chequeos, en el orden de la tabla, y el texto del filtro «Chequeo». */
export const CHEQUEOS_VIDEO: { codigo: CodigoChequeoVideo; texto: string; filtro: string }[] = [
  { codigo: "autorizacion", texto: "El número de autorización visible coincide con la rifa", filtro: "Autorización no coincide" },
  { codigo: "en_venta", texto: "La rifa está en venta", filtro: "Rifa no está en venta" },
  { codigo: "promesas", texto: "Sin promesas de ganar", filtro: "Promesa de ganar" },
  { codigo: "efectivo", texto: "Sin dinero en efectivo", filtro: "Dinero en efectivo" },
  { codigo: "adultos", texto: "Solo adultos", filtro: "Posible menor de edad" },
];

/** Los que el servidor sabe filtrar. El primero junta el número de las autorizadas y el sello de las Verificadas. */
export const FILTROS_CHEQUEO_API: { codigo: string; filtro: string }[] = [
  { codigo: "autorizacion", filtro: "Autorización o sello no coincide" },
  { codigo: "sello", filtro: "Sello no coincide" },
  { codigo: "en_venta", filtro: "Rifa no está en venta" },
  { codigo: "promesas", filtro: "Promesa de ganar" },
  { codigo: "escasez", filtro: "Escasez falsa" },
  { codigo: "fecha_y_precio", filtro: "Sin fecha ni precio" },
  { codigo: "efectivo", filtro: "Dinero en efectivo" },
  { codigo: "adultos", filtro: "Posible menor de edad" },
];

/** Etiqueta de un hallazgo en la transcripción o el texto en pantalla. */
export type EtiquetaHallazgo =
  | "promesa_ganar" | "escasez_falsa" | "coincide_rifa" | "no_coincide_rifa"
  | "dinero_efectivo" | "posible_menor" | "audio_incompleto" | "contacto_fuera" | "odio_amenaza";

export const TEXTO_HALLAZGO: Record<EtiquetaHallazgo, string> = {
  promesa_ganar: "Promesa de ganar",
  escasez_falsa: "Escasez falsa",
  coincide_rifa: "Coincide con la rifa",
  no_coincide_rifa: "No coincide con la rifa",
  dinero_efectivo: "Dinero en efectivo",
  posible_menor: "Posible menor de edad",
  audio_incompleto: "Audio incompleto",
  contacto_fuera: "Contacto por fuera",
  odio_amenaza: "Odio o amenaza",
};

export interface FiltroVideos extends FiltroCola {
  pestana?: PestanaVideos;
  riesgo?: Riesgo;
  /** Chequeo que no cumple. */
  chequeo?: string;
  rifador?: IdUsuario;
}

export interface FilaVideo {
  id: IdVideo;
  rifaId: IdRifa;
  rifa: string;
  rifadorId: IdUsuario;
  rifador: string;
  riesgo: Riesgo;
  recibido: FechaHora;
  /** Recibido + 24 horas. */
  vence: FechaHora;
  estado: EstadoVideo;
  /** Para las pestañas «Aprobados» y «Rechazados». */
  decidido?: FechaHora;
  /** Otra persona lo tiene tomado (la fila no lo muestra; sirve para «Siguiente sin decidir»). */
  bloqueo?: BloqueoRevision;
  /** Lo que dijo la revisión automática (solo con el servidor). */
  revision?: RevisionAutomatica;
}

export interface ResumenVideos {
  porRevisar: number;
  riesgoAlto: number;
  riesgoMedio: number;
  riesgoBajo: number;
  /** El más antiguo por revisar y cuándo vence. */
  masAntiguo?: { recibido: FechaHora; vence: FechaHora };
}

export interface ColaVideos extends Pagina<FilaVideo> {
  resumen: ResumenVideos;
  conteos: Record<PestanaVideos, number>;
  /** Rifadores con videos, para el selector «Rifador». */
  rifadores: { id: IdUsuario; nombre: string }[];
}

/** Trozo de una línea de transcripción; `hallazgo` va subrayado. */
export interface TrozoTranscripcion {
  texto: string;
  hallazgo?: boolean;
}

export interface LineaTranscripcion {
  /** Segundos desde el comienzo (00:07 → 7). */
  inicio: number;
  trozos: TrozoTranscripcion[];
  etiqueta?: EtiquetaHallazgo;
}

export interface TextoEnPantalla {
  inicio: number;
  fin: number;
  texto: string;
  etiqueta?: EtiquetaHallazgo;
}

/** Tarjeta «Rifa» y «Venta de la rifa» del detalle. */
export interface RifaDelVideo {
  id: IdRifa;
  nombre: string;
  estado: EstadoRifa;
  /** Desde cuándo está en ese estado (evidencia del chequeo «La rifa está en venta»). */
  estadoDesde?: FechaHora;
  autorizacion?: string;
  sorteo: FechaHora;
  loteria: Loteria;
  boletos: number;
  precio: Pesos;
  vendidos: number;
  disponibles: number;
  enVentaDesde?: Fecha;
}

/** Tarjeta del rifador del detalle. */
export interface RifadorDelVideo {
  id: IdUsuario;
  nombre: string;
  iniciales: string;
  verificado: boolean;
  /** Sin dato, no se muestra. */
  rifasRealizadas?: number;
  premiosEntregados?: number;
  videosPublicados: number;
  /** «Videos rechazados en 90 días», con su motivo principal (código de MOTIVOS_RECHAZO_VIDEO). */
  rechazados90: { id: IdVideo; cuando: FechaHora; motivo: string }[];
  /** Sanciones vigentes del rifador (vacío: «Ninguna»). */
  sancionesVigentes: { id: IdSancion; tipo: TipoSancion; hasta?: FechaHora }[];
  /** «Hay un reporte abierto sobre otro video de este rifador: RP-00511 (VD-00297).» */
  reportesAbiertos: { reporte: IdReporte; video: IdVideo }[];
}

export interface DetalleVideo {
  id: IdVideo;
  estado: EstadoVideo;
  riesgo: Riesgo;
  recibido: FechaHora;
  vence: FechaHora;
  /** Duración en segundos (00:28 → 28). */
  duracion: number;
  resolucion: { ancho: number; alto: number };
  responsable?: Responsable;
  bloqueo?: BloqueoRevision;
  /** Por qué no se puede aprobar (además del bloqueo): la rifa no está en venta o el video no está convertido. */
  aprobarBloqueado?: "rifa_no_en_venta" | "en_preparacion" | "no_preparado";
  /** Marcas de hallazgo en la barra de tiempo (segundos). */
  marcas: number[];
  /** Tira de fotogramas: 6 marcadores cada 5 segundos; `hallazgo` lleva borde negro. */
  fotogramas: { inicio: number; hallazgo: boolean }[];
  rifa: RifaDelVideo;
  rifador: RifadorDelVideo;
  chequeos: Chequeo<string>[];
  sugerencia: SugerenciaModeracion | null;
  transcripcion: LineaTranscripcion[];
  /** Lo que dice el video sin marcas de tiempo, cuando el análisis solo entrega el texto. */
  transcripcionTexto?: string;
  /** Ruta del archivo en el panel, para verlo de verdad. */
  archivo?: string;
  /** Lo que encontró la revisión automática. */
  revision?: RevisionAutomatica;
  /** Confianza de la transcripción cuando quedó incompleta (VD-00316: 58 %). */
  transcripcionIncompleta?: number;
  /** Ya se oyó y nadie habla. */
  sinVoz?: boolean;
  textoEnPantalla: TextoEnPantalla[];
  historial: EventoModeracion[];
  /** Borrador del diálogo de rechazo (o de aprobar con falla), para «Usar como motivo». */
  borrador?: BorradorDecision;
  /** Decisión tomada (pestañas «Aprobados» y «Rechazados»). */
  decision?: { quien: ClavePersona; cuando: FechaHora; motivo?: MotivoModeracion };
  /** Solo en un video retirado: quién lo sacó y por qué. `decision` sigue siendo quién lo publicó. */
  retiro?: { origen: "rifador" | "sistema" | "moderacion"; texto: string; motivo?: string; quien?: ClavePersona; cuando: FechaHora };
}

// ───────────────────────────── A14 · Reportes ─────────────────────────────

export type PestanaReportes = "por_revisar" | "sancionados" | "descartados" | "todos";
export type TipoObjetivoReporte = "video" | "perfil" | "mensaje" | "grupo";
export type EstadoCasoReporte = "por_revisar" | "sancionado" | "descartado";

export interface FiltroReportes extends FiltroCola {
  pestana?: PestanaReportes;
  tipo?: TipoObjetivoReporte;
  riesgo?: Riesgo;
}

export interface FilaReporte {
  /** Id del primer reporte del caso. */
  id: IdReporte;
  tipo: TipoObjetivoReporte;
  /** Línea 1: alias, nombre del grupo o «VD-00297 · Ciclo Andes S.A.S.». */
  reportado: string;
  /** Motivo principal (código de MOTIVOS_REPORTE). */
  motivo: string;
  reportes: number;
  riesgo: Riesgo;
  recibido: FechaHora;
  /** 24, 48 o 72 horas según el riesgo. */
  vence: FechaHora;
  estado: EstadoCasoReporte;
}

export interface ResumenReportes {
  /** Objetivos por revisar (lo que cuenta el menú). */
  porRevisar: number;
  /** Reportes individuales dentro de esos objetivos. */
  reportes: number;
  riesgoAlto: number;
  riesgoMedio: number;
  riesgoBajo: number;
  vencenHoy: number;
  /** Reportes de respuestas automáticas, que se revisan en A16. */
  enCalidadDelAsistente: number;
}

export interface ColaReportes extends Pagina<FilaReporte> {
  resumen: ResumenReportes;
  conteos: Record<PestanaReportes, number>;
  /** Conteos del segmentado de tipo, dentro de la pestaña elegida. */
  porTipo: Record<TipoObjetivoReporte, number>;
}

/** Un reporte individual dentro del caso («Quién reportó»). */
export interface ReporteIndividual {
  id: IdReporte;
  cuando: FechaHora;
  usuarioId: IdUsuario;
  alias: string;
  nombre?: string;
  /** Código de MOTIVOS_REPORTE. */
  motivo: string;
  texto: string;
  evidencia?:
    | { tipo: "adjunto_automatico" }
    | { tipo: "mensajes_adjuntos"; cantidad: number; cuando: FechaHora };
}

/** Lo reportado, según el tipo. Siempre trae la ficha de la persona responsable. */
/** Una pregunta pública de una rifa. Se puede ocultar sin sancionar a quien la hizo. */
export interface PreguntaReportada {
  codigo: string;
  texto: string;
  respuesta?: string;
  oculta: boolean;
  rifa?: IdRifa;
}

export type ObjetivoReporte =
  | { tipo: "mensaje"; usuario: FichaUsuarioModeracion; pregunta?: PreguntaReportada }
  | { tipo: "perfil"; usuario: FichaUsuarioModeracion; perfil: { nombreMostrado: string; descripcion: FragmentoMensaje[] } }
  | {
      tipo: "video";
      usuario: FichaUsuarioModeracion;
      video: { id: IdVideo; rifaId: IdRifa; rifa: string; publicado: FechaHora; duracion: number; transcripcion: LineaTranscripcion[] };
    }
  | { tipo: "grupo"; usuario: FichaUsuarioModeracion; grupo: FichaGrupo };

export interface AcumuladoReportado {
  reportes: { cantidad: number; dias: number; personas: number };
  datosBloqueados?: { cantidad: number; desde: Fecha };
  conversacionesConCompradores?: { cantidad: number; rifa: IdRifa };
  /** Caso abierto en Reclamos y fraude (A9), o null: «Ninguno». */
  casoReclamos: IdCaso | null;
}

export interface DetalleReporte {
  id: IdReporte;
  tipo: TipoObjetivoReporte;
  estado: EstadoCasoReporte;
  riesgo: Riesgo;
  recibido: FechaHora;
  vence: FechaHora;
  /** Ids de todos los reportes agrupados, el primero es el del caso. */
  agrupa: IdReporte[];
  responsable?: Responsable;
  bloqueo?: BloqueoRevision;
  objetivo: ObjetivoReporte;
  /** Hay una conversación completa que se puede leer (mensaje, conversación, grupo o canal). */
  conConversacion?: boolean;
  /** «El mensaje en su conversación» o «Los mensajes en el grupo». */
  hilo?: Hilo;
  reportantes: ReporteIndividual[];
  acumulado: AcumuladoReportado;
  /** Sanciones del usuario, la más reciente primero. */
  historialSanciones: ResumenSancion[];
  avisos: {
    /** «juanca88 borró este mensaje el 03/12/2026 19:20. Clover guardó una copia…» */
    contenidoBorrado?: { alias: string; cuando: FechaHora };
    /** «Este usuario tiene una suspensión vigente hasta…». La nueva sanción la reemplaza. */
    sancionVigente?: { id: IdSancion; tipo: TipoSancion; hasta?: FechaHora };
    /** Expulsión del responsable esperando la segunda aprobación (A14 · grupo). */
    expulsionEnCurso?: { id: IdSancion; preventivaDesde: FechaHora };
  };
  sugerencia: SugerenciaModeracion | null;
  historial: EventoModeracion[];
  /** Borrador del diálogo «Sancionar», con la sanción que propone el asistente. */
  borrador?: BorradorDecision & { sancion?: SancionPedida };
  resolucion?: { quien: ClavePersona; cuando: FechaHora; motivo: MotivoModeracion; sancion?: IdSancion };
}

export type DiasSuspension = 7 | 30 | 90;

export type SancionPedida =
  | { tipo: "advertencia" }
  | { tipo: "suspension"; dias: DiasSuspension }
  /** Pide la expulsión: queda como aprobación 1 de 2 y la cuenta en suspensión preventiva. */
  | { tipo: "expulsion" };

/** Lo que se decide en el diálogo «Sancionar». */
export interface PedidoSancion {
  /** Omítela solo al cerrar un grupo o al sumar el caso a una expulsión en curso. */
  sancion?: SancionPedida;
  /** Lista MOTIVOS_SANCION; `detalle` es el «Detalle para el usuario (lo ve tal cual)». */
  motivo: MotivoModeracion;
  ocultarMensajes?: boolean;
  avisarReportantes?: boolean;
  /** Solo en reportes de grupo: cierra el grupo (los miembros reciben un aviso). */
  cerrarGrupo?: boolean;
  /** Solo si el responsable tiene una expulsión en curso: suma este caso a su evidencia. */
  sumarAExpulsionEnCurso?: boolean;
}

// ───────────────────────────── A15 · Sanciones ─────────────────────────────

export type TipoSancion = "advertencia" | "suspension" | "expulsion";

/**
 * - `vigente`: activa (una advertencia lo es 180 días).
 * - `apelada`: vigente con una apelación por resolver.
 * - `pendiente_segunda`: expulsión pedida, falta la segunda aprobación (cuenta en suspensión preventiva).
 * - `rechazada`: expulsión pedida que la segunda persona rechazó.
 * - `levantada`, `cumplida` (terminó su plazo), `reemplazada` (una nueva sanción la sustituyó).
 */
export type EstadoSancion = "vigente" | "apelada" | "pendiente_segunda" | "rechazada" | "levantada" | "cumplida" | "reemplazada";

export type PestanaSanciones = "pendientes" | "advertidos" | "suspendidos" | "expulsados" | "levantadas";

/** Doble aprobación de moderación: la común con `accion` «expulsar_usuario», «levantar_expulsion» o «advertir_usuario». */
export type DobleAprobacionModeracion = DobleAprobacion;

export interface Sancion {
  id: IdSancion;
  usuarioId: IdUsuario;
  tipo: TipoSancion;
  dias?: DiasSuspension;
  desde: FechaHora;
  /** Fin de una suspensión. Las advertencias y expulsiones no tienen fin. */
  hasta?: FechaHora;
  /** Códigos de MOTIVOS_SANCION; el primero es el principal. */
  motivos: string[];
  /** «Detalle que vio el usuario». */
  detalleUsuario: string;
  notaInterna?: string;
  decidio: ClavePersona;
  /** Reporte o caso que la originó. */
  origen?: IdReporte | IdCaso;
  estado: EstadoSancion;
  /** Hasta cuándo puede apelar (15 días). */
  apelableHasta: FechaHora;
  apelacion?: IdApelacion;
  /** Expulsión: aprobación 1 de 2 y 2 de 2. */
  aprobacion?: DobleAprobacionModeracion;
  /** Levantamiento de una expulsión, también con doble aprobación. */
  levantamiento?: DobleAprobacionModeracion;
  /** Levantada (por apelación, cambio o levantamiento simple). */
  levantada?: Aprobacion & { motivo: MotivoModeracion };
  preventivaDesde?: FechaHora;
  /** Evidencia de una expulsión. */
  evidencia?: { reportes: IdReporte[]; casos: IdCaso[] };
  reemplazadaPor?: IdSancion;
}

/** Una línea de «Historial de sanciones» o «Antecedentes». */
export interface ResumenSancion {
  id: IdSancion;
  tipo: TipoSancion;
  dias?: DiasSuspension;
  desde: FechaHora;
  hasta?: FechaHora;
  /** Código del motivo principal (MOTIVOS_SANCION). */
  motivo: string;
  decidio: ClavePersona;
  estado: EstadoSancion;
  apelada: boolean;
}

export interface Apelacion {
  id: IdApelacion;
  sancionId: IdSancion;
  usuarioId: IdUsuario;
  recibida: FechaHora;
  /** Recibida + 72 horas. */
  vence: FechaHora;
  /** 1: «Primera apelación». Solo se puede apelar una vez. */
  numero: number;
  texto: string;
  estado: "por_resolver" | "confirmada" | "levantada" | "cambiada";
  respuesta?: { quien: ClavePersona; cuando?: FechaHora; motivo: MotivoModeracion; nueva?: SancionPedida };
}

export interface FiltroSanciones extends FiltroCola {
  pestana?: PestanaSanciones;
  tipo?: TipoSancion;
  /** Código de MOTIVOS_SANCION. */
  motivo?: string;
}

/** Qué se pide en una fila de «Pendientes» (línea 2), o la sanción en las demás pestañas. */
export type PedidoPendiente =
  | { clase: "expulsion" }
  | { clase: "levantar_expulsion" }
  /** Advertencia propuesta al decidir una alerta (A9): la aprueba otra persona. */
  | { clase: "advertencia" }
  | { clase: "apelacion"; tipo: TipoSancion; dias?: DiasSuspension }
  | { clase: "sancion"; tipo: TipoSancion; dias?: DiasSuspension; motivo: string };

/** Etiqueta de la columna «Estado». */
export type EstadoFilaSancion =
  | "aprobacion_1_de_2" | "por_resolver" | "advertido" | "suspendido" | "apelada" | "expulsado" | "levantada";

export interface FilaSancion {
  id: IdSancion | IdApelacion;
  usuarioId: IdUsuario;
  alias: string;
  pedido: PedidoPendiente;
  estado: EstadoFilaSancion;
  /** Plazo del pendiente, fin de la suspensión o fecha de la sanción (advertidos, expulsados, levantadas). */
  vence: FechaHora;
}

export interface ResumenSanciones {
  pendientes: number;
  apelaciones: number;
  segundaAprobacion: number;
  advertidos: number;
  suspendidos: number;
  expulsados: number;
  levantadas: number;
}

export interface ColaSanciones extends Pagina<FilaSancion> {
  resumen: ResumenSanciones;
  conteos: Record<PestanaSanciones, number>;
}

/** Detalle de A15: una apelación, una doble aprobación pendiente o una sanción. */
export type DetalleSancion =
  | {
      clase: "apelacion";
      apelacion: Apelacion;
      sancion: Sancion;
      usuario: FichaUsuarioModeracion;
      /** «Lo que se sancionó»: los mensajes, con los sancionados resaltados. */
      loSancionado?: Hilo;
      antecedentes: ResumenSancion[];
      notaAntecedentes?: string;
      desdeLaSancion: { reportesNuevos: number; intentosBloqueados: number; apelacionesAnteriores: number };
      sugerencia: SugerenciaModeracion | null;
      historial: EventoModeracion[];
      responsable?: Responsable;
      bloqueo?: BloqueoRevision;
      /** «Pusiste esta sanción: su apelación la resuelve otra persona.» */
      separacion?: "pusiste_la_sancion";
      borrador?: BorradorDecision;
    }
  | {
      clase: "doble_aprobacion";
      sancion: Sancion;
      aprobacion: DobleAprobacionModeracion;
      vence: FechaHora;
      usuario: FichaUsuarioModeracion;
      evidencia: { reportes: IdReporte[]; casos: IdCaso[] };
      antecedentes: ResumenSancion[];
      sugerencia?: SugerenciaModeracion;
      historial: EventoModeracion[];
      responsable?: Responsable;
      bloqueo?: BloqueoRevision;
      /** «Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso.» */
      separacion?: "diste_la_primera";
      borrador?: BorradorDecision;
    }
  | {
      clase: "sancion";
      sancion: Sancion;
      usuario: FichaUsuarioModeracion;
      /** Solo suspensiones vigentes: «50 de 90 días · Faltan 40 días». */
      tiempo?: { cumplidos: number; total: number; faltan: number };
      apelacion?: Apelacion;
      antecedentes: ResumenSancion[];
      historial: EventoModeracion[];
    };

// ───────────────────────────── A16 · Calidad del asistente ─────────────────────────────

export type PestanaAsistente = "por_revisar" | "corregidas" | "escaladas" | "consumo";
export type OrigenConversacion = "queja" | "duda" | "deteccion" | "respuesta_automatica";
export type EstadoConversacion = "por_revisar" | "corregida" | "escalada" | "sin_cambios";
/** A quién se escala: dos personas del equipo o Reportes (solo respuestas automáticas). */
export type DestinoEscalamiento = "vortiz" | "dcardenas" | "reportes";

export interface FiltroAsistente extends FiltroCola {
  pestana?: Exclude<PestanaAsistente, "consumo">;
  origen?: OrigenConversacion;
  /** Código de FALLAS_ASISTENTE. */
  falla?: string;
  riesgo?: Riesgo;
}

export interface FilaConversacion {
  id: IdConversacion;
  usuarioId: IdUsuario;
  /** Alias del usuario o nombre del rifador (respuestas automáticas). */
  usuario: string;
  origen: OrigenConversacion;
  falla: string;
  riesgo: Riesgo;
  recibido: FechaHora;
  estado: EstadoConversacion;
  /** Cuándo se corrigió, se escaló o se cerró. */
  decidido?: FechaHora;
  /** Escaladas: a quién. */
  destino?: DestinoEscalamiento;
}

export interface ResumenAsistente {
  porRevisar: number;
  riesgoAlto: number;
  riesgoMedio: number;
  riesgoBajo: number;
  porOrigen: Record<OrigenConversacion, number>;
}

export interface ColaAsistente extends Pagina<FilaConversacion> {
  resumen: ResumenAsistente;
  conteos: Record<Exclude<PestanaAsistente, "consumo">, number>;
}

/** Trozo de la respuesta original; `marca` es el número del hallazgo (superíndice en Mono). */
export interface TrozoRespuesta {
  texto: string;
  marca?: number;
}

export type CodigoReglaAsistente = "se_identifica" | "gusto_presupuesto" | "sin_tarjeta" | "confirmacion" | "datos_rifa";

export interface DetalleConversacion {
  id: IdConversacion;
  estado: EstadoConversacion;
  riesgo: Riesgo;
  recibido: FechaHora;
  /** Todos los orígenes; el primero es el de la fila. */
  origenes: OrigenConversacion[];
  falla: string;
  /** Usuario de la conversación (o el rifador, en respuestas automáticas). */
  usuario: FichaUsuarioModeracion;
  /** Respuestas automáticas: la rifa. */
  rifa?: { id: IdRifa; nombre: string };
  responsable?: Responsable;
  bloqueo?: BloqueoRevision;
  quePaso: {
    queja?: { cuando: FechaHora; reaccion: "no_me_gusto" | "no_me_sirvio" | "duda"; texto: string };
    reporte?: { id: IdReporte; usuarioId: IdUsuario; alias: string; cuando: FechaHora; motivo: string; texto: string };
    /** Hallazgos numerados; el número coincide con las marcas de la respuesta original. */
    hallazgos: { numero: number; texto: string }[];
    /** Aviso: el usuario escribió un número de tarjeta (el hilo lo muestra oculto). */
    tarjetaEscrita?: boolean;
  };
  /** «Tema de la respuesta automática». */
  tema?: { nombre: string; activado: Fecha; respuestasEnviadas: number; pausado?: boolean };
  hilo: Hilo;
  original: { cuando: FechaHora; destinatario: string; trozos: TrozoRespuesta[] };
  /** «Respuesta corregida»: empieza con el borrador del asistente (editable en la interfaz). */
  borradorCorregido: { texto: string; confianza?: number };
  /** «Qué cambió». */
  queCambio: { texto: string; marcas?: number[] }[];
  reglas: Chequeo<string>[];
  sugerencia: SugerenciaModeracion | null;
  /** Consumo de este usuario en el periodo (null si no tiene uso). */
  consumo: FilaConsumo | null;
  historial: EventoModeracion[];
  /** Borrador del diálogo «Guardar corrección». */
  borrador?: BorradorDecision & { aviso?: string };
  correccion?: { quien: ClavePersona; cuando: FechaHora; texto: string; fallas: string[]; aviso?: string };
  escalamiento?: { quien: ClavePersona; cuando: FechaHora; destino: DestinoEscalamiento; motivo: MotivoModeracion; reporte?: IdReporte };
  cierre?: { quien: ClavePersona; cuando: FechaHora; motivo: MotivoModeracion };
}

/** Lo que se guarda en «Guardar corrección». */
export interface PedidoCorreccion {
  /** Respuesta corregida; tiene que ser distinta de la original. */
  texto: string;
  /** Tipos de falla (FALLAS_ASISTENTE), al menos uno. */
  fallas: string[];
  notaInterna?: string;
  /** Mensaje del equipo de Clover para el usuario; si falta, no se le avisa. */
  avisoUsuario?: string;
  /** Respuestas automáticas: pausar el tema en la rifa hasta que el rifador lo revise. */
  pausarTema?: boolean;
  /** Respuestas automáticas: enviar al rifador la versión corregida para que la apruebe. */
  enviarAlRifador?: boolean;
  /** Respuestas automáticas: avisar a quien reportó. */
  avisarReportante?: boolean;
}

export type EstadoConsumo = "dentro" | "cerca" | "alcanzado";

export interface FilaConsumo {
  usuarioId: IdUsuario;
  alias: string;
  tipo: TipoUsuario;
  conversaciones: number;
  mensajes: number;
  tokens: number;
  costo: Pesos;
  limite: Pesos;
  /** Porcentaje del límite, entero (102). */
  uso: number;
  /** «Cerca del límite» desde el 80 %. */
  estado: EstadoConsumo;
  /** Rifador al límite: «Respuestas automáticas en pausa desde…». */
  pausaDesde?: FechaHora;
  /** Límite cambiado a mano, vigente hasta fin de mes. */
  limiteEspecial?: { limite: Pesos; hasta: Fecha };
}

export interface FiltroConsumo {
  tipo?: "comprador" | "rifador";
  busqueda?: string;
  pagina?: number;
  porPagina?: number;
}

export interface ResumenConsumo {
  periodo: { nombre: string; desde: Fecha; hasta: Fecha };
  conversaciones: number;
  mensajes: number;
  tokens: number;
  costo: Pesos;
  /** Usuarios con uso este mes («7 de 23.418 usuarios con uso este mes»). */
  usuariosConUso: number;
  limites: { comprador: Pesos; mensajesDiaComprador: number; rifador: Pesos; tarifaPorMilTokens: Pesos };
}

export interface TablaConsumo extends Pagina<FilaConsumo> {
  resumen: ResumenConsumo;
}

// ───────────────────────────── Repositorio del grupo ─────────────────────────────

/**
 * Lecturas: reciben la sesión y devuelven datos (cola vacía o `null` si el rol no
 * puede ver la pantalla). Escrituras: `token` primero y `Resultado`; validan
 * permiso, motivo, doble aprobación y separación de funciones, y dejan registro en
 * la bitácora. Los nombres llevan el sustantivo de la pantalla para no chocar con
 * los de los otros grupos.
 */
export interface RepositorioModeracion {
  // Común a las cuatro colas
  /** Toma el elemento para revisarlo («Tomó el video para revisión»). Falla si lo tiene otra persona. */
  tomarEnModeracion(token: string, id: IdElementoModeracion): Promise<Resultado<Responsable>>;
  /** «Soltar»: solo quien lo tiene tomado. */
  soltarEnModeracion(token: string, id: IdElementoModeracion): Promise<Resultado>;

  // A13 · Moderación de videos
  /** Ordenada por riesgo (lo que el asistente marcó como riesgoso primero) y luego por lo que vence antes. */
  colaVideos(token: string, filtro: FiltroVideos): Promise<ColaVideos>;
  detalleVideo(token: string, id: IdVideo): Promise<DetalleVideo | null>;
  /** Sin motivo si los cinco chequeos cumplen; con un chequeo que no cumple pide motivo (MOTIVOS_APROBAR_CON_FALLA). */
  aprobarVideo(token: string, id: IdVideo, motivo?: MotivoModeracion): Promise<Resultado<{ deshacerHasta: FechaHora }>>;
  /** «Deshacer» durante 10 segundos: retira el video de Descubrir y vuelve a la cola. */
  deshacerAprobacionVideo(token: string, id: IdVideo): Promise<Resultado>;
  /** Motivo de MOTIVOS_RECHAZO_VIDEO; `detalle` es la nota para el rifador (mínimo 20 caracteres). */
  rechazarVideo(token: string, id: IdVideo, motivo: MotivoModeracion): Promise<Resultado>;

  // A14 · Reportes
  colaReportes(token: string, filtro: FiltroReportes): Promise<ColaReportes>;
  detalleReporte(token: string, id: IdReporte): Promise<DetalleReporte | null>;
  /** Advertencia o suspensión: se aplica ya. Expulsión: aprobación 1 de 2 y suspensión preventiva. */
  sancionarReporte(token: string, id: IdReporte, pedido: PedidoSancion): Promise<Resultado<{ sancion?: Sancion }>>;
  descartarReporte(token: string, id: IdReporte, motivo: MotivoModeracion): Promise<Resultado>;
  /** Abre un caso en Reclamos y fraude (A9). El reporte sigue en la cola. */
  pasarReporteAReclamos(token: string, id: IdReporte): Promise<Resultado<{ caso: IdCaso }>>;

  // A15 · Sanciones
  colaSanciones(token: string, filtro: FiltroSanciones): Promise<ColaSanciones>;
  detalleSancion(token: string, id: IdSancion | IdApelacion): Promise<DetalleSancion | null>;
  /** Apelación: mantiene la sanción. Motivo de MOTIVOS_CONFIRMAR_SANCION; `detalle` es la respuesta. */
  confirmarSancionApelada(token: string, id: IdApelacion, motivo: MotivoModeracion): Promise<Resultado>;
  /** Apelación: cambia la sanción por una advertencia o una suspensión más corta. */
  cambiarSancionApelada(token: string, id: IdApelacion, nueva: SancionPedida, motivo: MotivoModeracion): Promise<Resultado<{ sancion: Sancion }>>;
  /**
   * Levanta una sanción (desde una apelación o desde las pestañas). Si es una
   * expulsión, no la levanta: pide el levantamiento como aprobación 1 de 2.
   */
  levantarSancion(token: string, id: IdSancion | IdApelacion, motivo: MotivoModeracion): Promise<Resultado<{ deshacerHasta?: FechaHora }>>;
  /** «Deshacer» de levantar una suspensión, durante 10 segundos. */
  deshacerLevantamientoSancion(token: string, id: IdSancion): Promise<Resultado>;
  /** Segunda aprobación de una expulsión o de su levantamiento. Nunca la misma persona que la primera. */
  confirmarSegundaAprobacion(token: string, id: IdSancion, motivo: MotivoModeracion): Promise<Resultado<{ sancion: Sancion }>>;
  /** La segunda persona no está de acuerdo (MOTIVOS_RECHAZAR_EXPULSION). Vuelve a quien la pidió. */
  rechazarSegundaAprobacion(token: string, id: IdSancion, motivo: MotivoModeracion): Promise<Resultado>;

  // A16 · Calidad del asistente
  colaAsistente(token: string, filtro: FiltroAsistente): Promise<ColaAsistente>;
  detalleAsistente(token: string, id: IdConversacion): Promise<DetalleConversacion | null>;
  guardarCorreccionAsistente(token: string, id: IdConversacion, pedido: PedidoCorreccion): Promise<Resultado>;
  /** Motivo de MOTIVOS_ESCALAR; `detalle` es la nota para quien la recibe. «reportes» abre un caso en A14. */
  escalarConversacion(
    token: string, id: IdConversacion, destino: DestinoEscalamiento, motivo: MotivoModeracion,
  ): Promise<Resultado<{ reporte?: IdReporte }>>;
  /** Motivo de MOTIVOS_SIN_CAMBIOS; `detalle` es opcional, salvo con «Otro». */
  cerrarConversacionSinCambios(token: string, id: IdConversacion, motivo: MotivoModeracion): Promise<Resultado>;
  consumoAsistente(token: string, filtro: FiltroConsumo): Promise<TablaConsumo>;
  /** Vale desde ahora hasta fin de mes; después vuelve al límite general. Motivo de MOTIVOS_CAMBIAR_LIMITE. */
  cambiarLimiteAsistente(token: string, usuario: IdUsuario, limite: Pesos, motivo: MotivoModeracion): Promise<Resultado<FilaConsumo>>;
}
