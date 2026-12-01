/**
 * Estado en memoria del grupo de moderación y piezas que comparten las cuatro
 * pantallas: fichas de usuario, resúmenes de sanciones, bloqueos, hilos e historial.
 */
import type {
  Actor, ClavePersona, FechaHora, IdCaso, IdReporte, IdRifa, IdUsuario, IdVideo, Pesos, Riesgo,
  Sesion,
} from "../../tipos/comun";
import type { RegistroBitacora } from "../../repositorio";
import type {
  Apelacion, BloqueoRevision, BorradorDecision, Chequeo, CodigoChequeoVideo, CodigoReglaAsistente,
  DestinoEscalamiento, EstadoCasoReporte, EstadoConversacion, EstadoVideo, EventoModeracion, FichaGrupo,
  FichaUsuarioModeracion, FragmentoMensaje, Hilo, IdApelacion, IdConversacion, IdGrupo, IdSancion,
  LineaTranscripcion, MensajeHilo, MotivoModeracion, OrigenConversacion, ReporteIndividual, ResaltadoMensaje,
  Responsable, ResumenSancion, Sancion, SancionPedida, SugerenciaModeracion, TextoEnPantalla, TipoObjetivoReporte,
  TrozoRespuesta,
} from "../../tipos/moderacion";
import type { Contexto } from "../contexto";
import type { RegistroSemilla } from "../tipos";
import { FICHAS_EXTRA } from "./base";
import { iniciales, ms, segmentar } from "./util";

// ───────────────────────────── Registros internos ─────────────────────────────

/** Mensaje tal como se guarda: el texto completo nunca sale del repositorio sin pasar por `segmentar`. */
export interface MensajeSemilla {
  cuando: FechaHora;
  /** Usuario, «asistente», «sistema» o la respuesta automática de un rifador. */
  autor: IdUsuario | "asistente" | "sistema" | { automatica: IdUsuario };
  texto: string;
  resaltado?: ResaltadoMensaje;
  oculto?: boolean;
  borrado?: FechaHora;
  /** Ya viene enmascarado a mano (número escrito en letras con espacios raros, por ejemplo). */
  fragmentos?: FragmentoMensaje[];
}

export interface HiloSemilla {
  tipo: Hilo["tipo"];
  participantes: string[];
  grupo?: { id: IdGrupo; nombre: string };
  mensajes: MensajeSemilla[];
}

export interface VideoInterno {
  id: IdVideo;
  rifaId: IdRifa;
  riesgo: Riesgo;
  recibido: FechaHora;
  duracion: number;
  estado: EstadoVideo;
  responsable?: Responsable;
  marcas: number[];
  chequeos: Chequeo<CodigoChequeoVideo>[];
  sugerencia: SugerenciaModeracion;
  transcripcion: LineaTranscripcion[];
  transcripcionIncompleta?: number;
  textoEnPantalla: TextoEnPantalla[];
  historial: EventoModeracion[];
  borrador?: BorradorDecision;
  decision?: { quien: ClavePersona; cuando: FechaHora; motivo?: MotivoModeracion };
}

export interface CasoInterno {
  id: IdReporte;
  tipo: TipoObjetivoReporte;
  riesgo: Riesgo;
  estado: EstadoCasoReporte;
  reportes: ReporteIndividual[];
  /** Persona responsable: autor del mensaje, dueño del perfil, rifador del video o creador del grupo. */
  usuarioId: IdUsuario;
  videoId?: IdVideo;
  grupoId?: IdGrupo;
  perfil?: { nombreMostrado: string; descripcion: string };
  hilo?: HiloSemilla;
  dias: number;
  datosBloqueados?: { cantidad: number; desde: string };
  conversacionesConCompradores?: { cantidad: number; rifa: IdRifa };
  casoReclamos: IdCaso | null;
  contenidoBorrado?: FechaHora;
  responsable?: Responsable;
  sugerencia: SugerenciaModeracion;
  historial: EventoModeracion[];
  borrador?: BorradorDecision & { sancion?: SancionPedida };
  resolucion?: { quien: ClavePersona; cuando: FechaHora; motivo: MotivoModeracion; sancion?: IdSancion };
}

export interface ApelacionInterna extends Apelacion {
  responsable?: Responsable;
  loSancionado?: HiloSemilla;
  notaAntecedentes?: string;
  desdeLaSancion: { reportesNuevos: number; intentosBloqueados: number; apelacionesAnteriores: number };
  sugerencia: SugerenciaModeracion;
  historial: EventoModeracion[];
  borrador?: BorradorDecision;
}

export interface SancionInterna extends Sancion {
  responsable?: Responsable;
  sugerencia?: SugerenciaModeracion;
  historial: EventoModeracion[];
  borrador?: BorradorDecision;
  /** Estado de la cuenta antes de una suspensión preventiva (para volver si se rechaza). */
  estadoPrevio?: FichaUsuarioModeracion["estado"];
}

export interface ConversacionInterna {
  id: IdConversacion;
  usuarioId: IdUsuario;
  origenes: OrigenConversacion[];
  falla: string;
  riesgo: Riesgo;
  recibido: FechaHora;
  estado: EstadoConversacion;
  rifa?: IdRifa;
  responsable?: Responsable;
  queja?: { cuando: FechaHora; reaccion: "no_me_gusto" | "no_me_sirvio" | "duda"; texto: string };
  reporte?: { id: IdReporte; usuarioId: IdUsuario; cuando: FechaHora; motivo: string; texto: string };
  hallazgos: { numero: number; texto: string }[];
  tarjetaEscrita?: boolean;
  tema?: { nombre: string; activado: string; respuestasEnviadas: number; pausado?: boolean };
  hilo: HiloSemilla;
  original: { cuando: FechaHora; destinatario: string; trozos: TrozoRespuesta[] };
  borradorCorregido: { texto: string; confianza?: number };
  queCambio: { texto: string; marcas?: number[] }[];
  reglas: Chequeo<CodigoReglaAsistente>[];
  sugerencia: SugerenciaModeracion;
  historial: EventoModeracion[];
  borrador?: BorradorDecision & { aviso?: string };
  correccion?: { quien: ClavePersona; cuando: FechaHora; texto: string; fallas: string[]; aviso?: string };
  escalamiento?: { quien: ClavePersona; cuando: FechaHora; destino: DestinoEscalamiento; motivo: MotivoModeracion; reporte?: IdReporte };
  cierre?: { quien: ClavePersona; cuando: FechaHora; motivo: MotivoModeracion };
}

export interface ConsumoInterno {
  usuarioId: IdUsuario;
  conversaciones: number;
  mensajes: number;
  tokens: number;
  pausaDesde?: FechaHora;
  limiteEspecial?: { limite: Pesos; hasta: string };
}

export interface EstadoModeracion {
  videos: Map<IdVideo, VideoInterno>;
  casos: Map<IdReporte, CasoInterno>;
  sanciones: Map<IdSancion, SancionInterna>;
  apelaciones: Map<IdApelacion, ApelacionInterna>;
  conversaciones: Map<IdConversacion, ConversacionInterna>;
  consumo: Map<IdUsuario, ConsumoInterno>;
  grupos: Map<IdGrupo, FichaGrupo>;
  /** Contadores para los ids nuevos. */
  siguiente: { caso: number; reporte: number; sancion: number };
  /** «Deshacer» (10 segundos de reloj real), por id: quién puede y cómo se vuelve atrás. */
  deshacer: Map<string, { hasta: number; quien: ClavePersona; restaurar: () => void }>;
}

// ───────────────────────────── Piezas comunes ─────────────────────────────

/** Bloqueo para quien pregunta: el elemento lo tiene otra persona. */
export function bloqueoPara(responsable: Responsable | undefined, sesion: Sesion | null): BloqueoRevision | undefined {
  if (!responsable || !sesion || responsable.clave === sesion.persona.clave) return undefined;
  return { por: responsable.clave, desde: responsable.desde };
}

export function resumenSancion(s: Sancion): ResumenSancion {
  const r: ResumenSancion = {
    id: s.id, tipo: s.tipo, desde: s.desde, motivo: s.motivos[0] ?? "otro", decidio: s.decidio, estado: s.estado,
    apelada: Boolean(s.apelacion),
  };
  if (s.dias) r.dias = s.dias;
  if (s.hasta) r.hasta = s.hasta;
  return r;
}

export function sancionesDe(est: EstadoModeracion, usuario: IdUsuario): SancionInterna[] {
  return [...est.sanciones.values()].filter((s) => s.usuarioId === usuario).sort((a, b) => ms(b.desde) - ms(a.desde));
}

/** Suspensión o expulsión que hoy limita la cuenta (incluye la preventiva). */
export function restriccionVigente(est: EstadoModeracion, usuario: IdUsuario, ahora: FechaHora): SancionInterna | undefined {
  return sancionesDe(est, usuario).find((s) => {
    if (s.estado === "pendiente_segunda") return true;
    if (s.estado !== "vigente" && s.estado !== "apelada") return false;
    if (s.tipo === "expulsion") return true;
    return s.tipo === "suspension" && Boolean(s.hasta) && ms(s.hasta ?? "") > ms(ahora);
  });
}

/** Estado de la cuenta según sus sanciones (la advertencia no cambia lo que puede hacer). */
export function estadoCuenta(
  est: EstadoModeracion, usuario: IdUsuario, ahora: FechaHora, actual: FichaUsuarioModeracion["estado"],
): FichaUsuarioModeracion["estado"] {
  const r = restriccionVigente(est, usuario, ahora);
  if (r?.tipo === "expulsion" && r.estado !== "pendiente_segunda") return "expulsado";
  if (r) return "suspendido";
  return actual === "suspendido" || actual === "expulsado" ? "activo" : actual;
}

/** Pone en el registro común de usuarios el estado que dan sus sanciones. */
export function aplicarEstadoCuenta(ctx: Contexto, est: EstadoModeracion, usuario: IdUsuario): void {
  const u = ctx.usuarios.get(usuario);
  if (u) u.estado = estadoCuenta(est, usuario, ctx.ahora(), u.estado);
}

export function fichaUsuario(ctx: Contexto, est: EstadoModeracion, id: IdUsuario): FichaUsuarioModeracion {
  const u = ctx.usuarios.get(id);
  const extra = FICHAS_EXTRA[id] ?? {};
  const alias = u?.alias ?? id;
  const ficha: FichaUsuarioModeracion = {
    id, alias, iniciales: iniciales(u?.nombre ?? alias), tipo: extra.tipo ?? u?.tipo ?? "comprador",
    estado: u?.estado ?? "activo",
  };
  if (u?.nombre && u.nombre !== alias) ficha.nombre = u.nombre;
  if (u?.verificado !== undefined) ficha.verificado = u.verificado;
  const desde = extra.desde ?? u?.desde;
  if (desde) ficha.desde = desde;
  if (extra.boletos) ficha.boletos = structuredClone(extra.boletos);
  const r = restriccionVigente(est, id, ctx.ahora());
  if (r?.estado === "pendiente_segunda" && r.preventivaDesde) ficha.preventivaDesde = r.preventivaDesde;
  else if (r?.tipo === "suspension" && r.hasta) ficha.suspendidoHasta = r.hasta;
  return ficha;
}

export function aliasDe(ctx: Contexto, id: IdUsuario): string {
  return ctx.usuarios.get(id)?.alias ?? id;
}

/** Arma un hilo para la interfaz: enmascara y decide el lado de cada mensaje. */
export function armarHilo(ctx: Contexto, h: HiloSemilla, izquierda: (m: MensajeSemilla) => boolean): Hilo {
  const hilo: Hilo = {
    tipo: h.tipo, participantes: [...h.participantes],
    mensajes: h.mensajes.map((m, i): MensajeHilo => {
      const autor: MensajeHilo["autor"] =
        m.autor === "asistente" ? { tipo: "asistente" }
        : m.autor === "sistema" ? { tipo: "sistema" }
        : typeof m.autor === "object" ? { tipo: "respuesta_automatica", id: m.autor.automatica, alias: aliasDe(ctx, m.autor.automatica) }
        : { tipo: "usuario", id: m.autor, alias: aliasDe(ctx, m.autor) };
      const salida: MensajeHilo = {
        id: `M-${String(i + 1).padStart(3, "0")}`,
        cuando: m.cuando,
        autor,
        lado: m.autor === "sistema" ? "centro" : izquierda(m) ? "izquierda" : "derecha",
        fragmentos: m.fragmentos ? structuredClone(m.fragmentos) : segmentar(m.texto),
      };
      if (m.resaltado) salida.resaltado = m.resaltado;
      if (m.oculto) salida.oculto = true;
      if (m.borrado) salida.borrado = m.borrado;
      return salida;
    }),
  };
  if (h.grupo) hilo.grupo = { ...h.grupo };
  return hilo;
}

/** Ordena un historial: lo más reciente primero. */
export function historialReciente(h: EventoModeracion[]): EventoModeracion[] {
  return [...h].sort((a, b) => ms(b.cuando) - ms(a.cuando)).map((e) => structuredClone(e));
}

/** Deja el evento en la bitácora y en el historial del elemento. */
export function anotar(
  ctx: Contexto,
  historial: EventoModeracion[],
  datos: Omit<RegistroBitacora, "id" | "cuando" | "huella">,
): RegistroBitacora {
  const r = ctx.registrar(datos);
  historial.push({ cuando: r.cuando, actor: r.actor, accion: r.accion });
  return r;
}

export function actorPersona(clave: ClavePersona): Actor {
  return { tipo: "persona", clave };
}

/** Convierte el historial sembrado de un elemento en registros de la bitácora. */
export function semillaBitacora(
  historial: EventoModeracion[],
  datos: { pantalla: string; objeto: string; detalle?: string; rifa?: IdRifa; usuario?: IdUsuario },
): RegistroSemilla[] {
  return historial.map((e) => {
    const r: RegistroSemilla = { cuando: e.cuando, actor: e.actor, accion: e.accion, pantalla: datos.pantalla, objeto: datos.objeto };
    if (datos.detalle) r.detalle = datos.detalle;
    if (datos.rifa) r.rifa = datos.rifa;
    if (datos.usuario) r.usuario = datos.usuario;
    return r;
  });
}

/** Evento de historial abreviado para las semillas. */
export function ev(cuando: FechaHora, actor: ClavePersona | IdUsuario | "asistente" | "sistema", accion: string): EventoModeracion {
  const a: Actor =
    actor === "asistente" ? { tipo: "asistente" }
    : actor === "sistema" ? { tipo: "sistema" }
    : actor.startsWith("US-") ? { tipo: "usuario", id: actor as IdUsuario }
    : { tipo: "persona", clave: actor as ClavePersona };
  return { cuando, actor: a, accion };
}
