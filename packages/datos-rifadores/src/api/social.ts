/**
 * Mensajes, canal, grupos, preguntas, videos, asistente, respuestas automáticas y soporte: de la API al dominio.
 * Son rutas cuyo contrato no detalla la respuesta (`Record<string, unknown>`): aquí queda escrita la forma que
 * devuelven, tomada de respuestas reales.
 */
import type {
  AvisoOcultado,
  CasoSoporte,
  ConfiguracionAutomatica,
  Conversacion,
  Grupo,
  Mensaje,
  Pregunta,
  RegistroAutomatico,
  TemaAutomatico,
  Video,
} from '../tipos';
import { enBogota, instante, soloFecha } from './fechas';

export interface PersonaApi {
  codigo: string;
  nombre: string;
  /** Ruta de su foto; `null` si no tiene o no la muestra. */
  foto_url?: string | null;
}

/** Una ruta de la API con la dirección del servidor por delante. */
export const fotoCompleta = (base: string, ruta: string | null | undefined): { foto?: string } => (ruta ? { foto: /^https?:/.test(ruta) ? ruta : `${base}${ruta}` } : {});

export interface ConversacionApi {
  id?: string;
  codigo: string;
  tipo: 'canal' | 'rifador' | 'grupo' | 'directa';
  nombre: string;
  contraparte: PersonaApi | null;
  rifa: { codigo: string; titulo: string | null } | null;
  miembros: number | null;
  vista_previa: string | null;
  ultimo_mensaje_en: string | null;
  creada_en?: string;
  no_leidos: number;
  silenciada: boolean;
  archivada?: boolean;
  estado: string;
  solicitud: unknown;
  foto_url?: string | null;
}

export function conversacionDesdeApi(c: ConversacionApi, base = ''): Conversacion {
  return {
    id: c.codigo,
    ...(c.id && c.id !== c.codigo ? { idAviso: c.id } : {}),
    tipo: c.tipo === 'canal' ? 'canal' : c.tipo === 'grupo' ? 'grupo' : 'comprador',
    titulo: c.nombre,
    ...(c.tipo === 'grupo' ? fotoCompleta('', c.foto_url) : c.tipo === 'canal' ? {} : fotoCompleta(base, c.foto_url ?? c.contraparte?.foto_url)),
    ...(c.rifa ? { rifaId: c.rifa.codigo } : {}),
    ultimo: c.vista_previa ?? '',
    instante: instante(c.ultimo_mensaje_en ?? c.creada_en ?? null) ?? '',
    sinLeer: c.no_leidos,
    ...(c.estado === 'bloqueada' ? { bloqueada: true } : {}),
    ...(c.miembros !== null ? { miembros: c.miembros } : {}),
    ...(c.solicitud ? { solicitud: true } : {}),
    ...(c.silenciada ? { silenciada: true } : {}),
    ...(c.archivada ? { archivada: true } : {}),
  };
}

export interface MensajeChatApi {
  id: string;
  /** Solo en lo tuyo. */
  id_cliente?: string;
  tipo: string;
  autor: (PersonaApi & { es_yo: boolean }) | null;
  texto: string | null;
  titulo?: string | null;
  avisos: { tipo: string; texto: string }[];
  estado: string;
  enviado_en: string;
  adjuntos?: { referencia: string; estado: string; estado_texto: string | null }[];
  rifa?: { codigo: string } | null;
  lo_vieron?: number;
  /** Solo en lo tuyo: la otra persona ya llegó hasta aquí. */
  visto?: boolean;
}

/** La app distingue dos avisos: datos de contacto y enlaces o datos de pago. */
const avisoDesdeApi = (tipo: string): AvisoOcultado => (tipo === 'enlace_pago' || tipo === 'dato_pago' ? 'enlace-pago' : 'telefono');

export function mensajeDesdeApi(m: MensajeChatApi, conversacionId: string, base = ''): Mensaje {
  const avisos = [...new Set(m.avisos.map((a) => avisoDesdeApi(a.tipo)))];
  const texto = m.estado === 'visible' ? (m.texto ?? m.titulo ?? '') : 'Este mensaje ya no está disponible.';
  return {
    id: m.id,
    ...(m.id_cliente ? { idCliente: m.id_cliente } : {}),
    conversacionId,
    autor: m.tipo === 'automatico' ? 'automatica' : m.tipo === 'sistema' || m.tipo === 'dato_clover' || !m.autor ? 'sistema' : m.autor.es_yo ? 'rifador' : 'comprador',
    texto,
    instante: enBogota(m.enviado_en).instante,
    ...(avisos.length ? { avisos } : {}),
    ...(m.adjuntos?.length
      ? {
          fotos: m.adjuntos.map((a) => ({
            referencia: a.referencia,
            estado: a.estado === 'publicada' || a.estado === 'en_revision' ? a.estado : ('rechazada' as const),
            ...(a.estado_texto ? { nota: a.estado_texto } : {}),
          })),
        }
      : {}),
    ...(m.rifa ? { rifaId: m.rifa.codigo } : {}),
    ...(typeof m.lo_vieron === 'number' ? { vistas: m.lo_vieron } : {}),
    ...(m.autor && !m.autor.es_yo ? { alias: m.autor.nombre, ...(m.autor.foto_url ? { fotoAutor: `${base}${m.autor.foto_url}` } : {}) } : {}),
    ...(m.visto ? { leido: true } : {}),
  };
}

/** Los motivos que muestra la app → los códigos de `GET /reportes/motivos`. El texto va también en el detalle. */
export function motivoReporte(texto: string): string {
  const m: [RegExp, string][] = [
    [/pagar|cobrar|por fuera/i, 'pago_por_fuera'],
    [/amenaz|ofende|insult|acos/i, 'acoso'],
    [/hace pasar|suplant/i, 'suplantacion'],
    [/menor/i, 'menores'],
    [/estafa|falsa/i, 'estafa'],
    [/enga[ñn]/i, 'enganoso'],
    [/sexual|violent/i, 'sexual_violento'],
    [/publicidad|repetid|spam/i, 'spam'],
    [/contacto|tel[eé]fono/i, 'datos_contacto'],
  ];
  return m.find(([re]) => re.test(texto))?.[1] ?? 'otro';
}

export interface GrupoApi {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  miembros: number | null;
  rol?: string | null;
  mi_rol?: string | null;
  publico?: boolean;
  enlace?: { activo: boolean; codigo: string | null; url: string | null } | null;
  solicitudes_pendientes?: number | null;
  estado?: string;
  creado_en?: string | null;
  foto_url?: string | null;
}

export function grupoDesdeApi(g: GrupoApi): Grupo {
  const rol = g.mi_rol ?? g.rol;
  return {
    id: g.codigo,
    nombre: g.nombre,
    descripcion: g.descripcion ?? '',
    miembros: g.miembros ?? 1,
    rol: rol === 'creador' ? 'Creador' : rol === 'administrador' ? 'Administrador' : 'Miembro',
    ...(g.enlace?.activo && g.enlace.url ? { enlace: g.enlace.url } : {}),
    ...(g.publico !== undefined ? { publico: g.publico } : {}),
    ...(typeof g.solicitudes_pendientes === 'number' ? { solicitudesPendientes: g.solicitudes_pendientes } : {}),
    ...(g.creado_en ? { creado: enBogota(g.creado_en).instante } : {}),
    ...(g.foto_url ? { conFoto: true, foto: g.foto_url } : {}),
    ...(g.estado === 'cerrada' ? { cerrado: true } : {}),
  };
}

export interface PreguntaApi {
  codigo: string;
  alias: string;
  texto: string;
  creada_en: string;
  rifa_codigo?: string;
  respuesta: { texto: string; automatica: boolean } | null;
}

export function preguntaDesdeApi(p: PreguntaApi, rifaId = p.rifa_codigo ?? ''): Pregunta {
  return {
    id: p.codigo,
    rifaId,
    alias: p.alias,
    texto: p.texto,
    instante: enBogota(p.creada_en).instante,
    ...(p.respuesta ? { respuesta: p.respuesta.texto, ...(p.respuesta.automatica ? { automatica: true } : {}) } : {}),
  };
}

const ESTADO_VIDEO: Record<string, Video['estado']> = { en_revision: 'En revisión', publicado: 'Publicado', rechazado: 'Rechazado', retirado: 'Retirado' };

export interface VideoApi {
  codigo: string;
  estado: string;
  titulo_video?: string | null;
  texto: string;
  rifa: { codigo: string; nombre_premio: string | null };
  duracion_texto: string;
  recibido_en: string;
  motivo: string | null;
  metricas: { vistas: number; guardados: number; boletos_vendidos: number } | null;
  url_portada?: string | null;
}

/** Los videos sin título (los de antes) usan la primera frase del texto. */
export function videoDesdeApi(v: VideoApi): Video {
  const frase = (v.texto.split(/(?<=[.!?])\s/)[0] ?? v.texto).replace(/\.$/, '');
  return {
    id: v.codigo,
    titulo: v.titulo_video || frase || (v.rifa.nombre_premio ?? 'Video'),
    rifaId: v.rifa.codigo,
    estado: ESTADO_VIDEO[v.estado] ?? 'En revisión',
    enviado: enBogota(v.recibido_en).fecha,
    duracion: v.duracion_texto,
    vistas: v.metricas?.vistas ?? 0,
    guardados: v.metricas?.guardados ?? 0,
    ventas: v.metricas?.boletos_vendidos ?? 0,
    ...(v.motivo ? { motivo: v.motivo } : {}),
    ...(v.url_portada ? { conPortada: true } : {}),
    ...(v.texto ? { texto: v.texto } : {}),
  };
}

export interface CasoApi {
  numero: string;
  asunto: string;
  estado: string;
  abierto_en: string;
  respuesta_antes_de: string | null;
  respuesta_final: string | null;
  rifa: { codigo: string } | string | null;
}

/** El tema que se eligió en pantalla → el código de `GET /rifador/soporte/tipos`. */
export function tipoSoporte(tema: string): string {
  const m: [RegExp, string][] = [
    [/plata|liquidaci|desembols/i, 'liquidacion'],
    [/comprador/i, 'pago'],
    [/entrega/i, 'entrega'],
    [/documento|cuenta/i, 'cuenta'],
    [/rifa/i, 'rifa'],
  ];
  return m.find(([re]) => re.test(tema))?.[1] ?? 'otro';
}

export function casoDesdeApi(c: CasoApi): CasoSoporte {
  const limite = instante(c.respuesta_antes_de);
  const rifaId = typeof c.rifa === 'string' ? c.rifa : c.rifa?.codigo;
  return {
    id: c.numero,
    asunto: c.asunto,
    estado: c.estado === 'cerrado_sin_accion' || c.estado === 'retirado' ? 'Cerrado' : c.estado === 'resuelto' || c.estado === 'esperando_usuario' ? 'Respondido' : 'Abierto',
    fecha: soloFecha(c.abierto_en) ?? '',
    ...(limite ? { respuestaAntesDe: limite } : {}),
    ...(c.respuesta_final ? { respuesta: c.respuesta_final } : {}),
    ...(rifaId ? { rifaId } : {}),
  };
}

export interface AutomaticasApi {
  rifa: { codigo: string };
  disponible: boolean;
  activa: boolean;
  modo: 'espera' | 'al_instante';
  espera_minutos: number;
  temas: { codigo: string; activo: boolean; ejemplo?: string | null }[];
}

/** Los temas que contesta el servidor. `premio` y `pago` solo existen en el ejemplo. */
export const TEMAS_API = ['fecha', 'precio', 'ganador', 'autorizacion', 'entrega'] as const;

export function automaticasDesdeApi(a: AutomaticasApi): ConfiguracionAutomatica {
  const activo = (t: string) => a.temas.some((x) => x.codigo === t && x.activo);
  return {
    rifaId: a.rifa.codigo,
    activa: a.disponible && a.activa,
    temas: { fecha: activo('fecha'), precio: activo('precio'), premio: false, entrega: activo('entrega'), pago: false, autorizacion: activo('autorizacion'), ganador: activo('ganador') },
    temasDisponibles: a.temas.map((t) => t.codigo as TemaAutomatico),
    ...(a.temas.some((t) => t.ejemplo) ? { ejemplos: Object.fromEntries(a.temas.flatMap((t) => (t.ejemplo ? [[t.codigo, t.ejemplo]] : []))) } : {}),
    modo: a.modo,
    esperaMinutos: a.espera_minutos,
  };
}

export interface RegistroApi {
  id: string;
  cuando: string;
  pregunta: string;
  respuesta: string | null;
}

/** Sin respuesta (`''`) = el asistente no la contestó y te la pasó. */
export const registroDesdeApi = (r: RegistroApi, rifaId: string): RegistroAutomatico => ({
  id: r.id,
  rifaId,
  pregunta: r.pregunta,
  respuesta: r.respuesta ?? '',
  instante: enBogota(r.cuando).instante,
});
