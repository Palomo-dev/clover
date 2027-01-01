/**
 * El en vivo del rifador: preparar la cámara, salir, atender los comentarios, terminar y ver cómo le fue.
 * `en-vivo.ts` es otra cosa: los mensajes que llegan al instante.
 */
import type { FechaISO, InstanteISO } from '../tipos';

export type EstadoVivo = 'nada' | 'programado' | 'en_prueba' | 'en_vivo' | 'reconectando';
/** Por qué se cerró: lo terminó, no volvió la señal, llegó al máximo de tiempo, la rifa dejó de venderse, o lo cortó Clover. */
export type FinVivo = 'rifador' | 'sin_senal' | 'tiempo' | 'rifa' | 'clover';

export interface CifrasVivo {
  boletos: number;
  seguidoresNuevos: number;
  personas: number;
  meGusta: number;
  preguntasSinResponder: number;
  segundos: number;
}

export interface GrabacionVivo {
  /** `procesando`, `lista`, `sin_grabacion` o `borrada`. */
  estado: string;
  visible: boolean;
  /** Días que queda en la rifa desde que terminó. */
  dias?: number;
  hasta?: FechaISO;
}

export interface ResumenVivo {
  estado: 'terminado' | 'cortado';
  fin?: InstanteISO;
  motivo?: FinVivo;
  cifras: CifrasVivo;
  grabacion?: GrabacionVivo;
  /** Lo cortó una persona de Clover. */
  corte?: { motivo: string; detalle?: string; levantado: boolean };
}

export interface VivoDeRifa {
  rifa: { codigo: string; titulo: string };
  puede: boolean;
  porQueNo?: { codigo: string; texto: string };
  estado: EstadoVivo;
  programadoPara?: InstanteISO;
  inicio?: InstanteISO;
  seguidores: number;
  minutosMaximo: number;
  /** Lo que espera el servidor a que vuelva la cámara antes de cerrarlo. */
  segundosVolver: number;
  ultimo?: ResumenVivo;
}

/** Para entrar a la sala con la cámara. Sin `url` no hay a dónde conectarse: solo se ve la cámara de este equipo. */
export interface PermisoSala {
  url: string;
  permiso: string;
}

export interface LatidoVivo {
  estado: string;
  motivo?: FinVivo;
  /** Lo que queda antes del máximo; solo mientras está en vivo. */
  segundosRestantes?: number;
}

export interface ComentarioVivo {
  id: number;
  autor: 'comprador' | 'rifador' | 'clover';
  alias: string;
  foto?: string;
  texto: string;
  respondeA?: number;
}

export interface PulsoVivo {
  enVivo: boolean;
  conectados: number;
  meGusta: number;
  fijado: number | null;
  /** Del más viejo al más nuevo. */
  comentarios: ComentarioVivo[];
}

export interface ServiciosVivo {
  obtenerVivo(rifaId: string): Promise<VivoDeRifa>;
  /** Abre la sala de la prueba, o vuelve a dar permiso para la misma si se cayó el internet. */
  abrirSalaVivo(rifaId: string): Promise<PermisoSala>;
  salirEnVivo(rifaId: string, avisar: boolean): Promise<VivoDeRifa>;
  /** «Mi cámara sigue aquí». Dice además si ya se cerró y por qué. */
  latidoVivo(rifaId: string): Promise<LatidoVivo>;
  terminarVivo(rifaId: string): Promise<VivoDeRifa>;
  programarVivo(rifaId: string, para: InstanteISO): Promise<VivoDeRifa>;
  /** Quita el programado, o sale de la prueba. */
  quitarVivo(rifaId: string): Promise<VivoDeRifa>;
  pulsoVivo(rifaId: string): Promise<PulsoVivo>;
  comentarVivo(rifaId: string, texto: string, respondeA?: number): Promise<void>;
  fijarComentarioVivo(rifaId: string, comentarioId: number | null): Promise<void>;
  quitarComentarioVivo(rifaId: string, comentarioId: number): Promise<void>;
  /** Quien lo escribió no puede escribir más en este en vivo. */
  callarEnVivo(rifaId: string, comentarioId: number): Promise<void>;
  motivosReporteVivo(rifaId: string): Promise<{ codigo: string; texto: string }[]>;
  reportarComentarioVivo(rifaId: string, comentarioId: number, motivo: string): Promise<void>;
  mostrarGrabacionVivo(rifaId: string, visible: boolean): Promise<VivoDeRifa>;
}

/** El enlace que se comparte: el mismo antes, durante y después. Sale del de la rifa («https://goclover.app/r/RF-00142»). */
export function enlaceVivo(enlaceRifa: string, codigo: string): string {
  const [, protocolo = 'https://', sitio = ''] = /^(https?:\/\/)?([^/]+)/.exec(enlaceRifa.trim()) ?? [];
  return sitio ? `${protocolo}${sitio}/rifas/${encodeURIComponent(codigo)}/en-vivo` : '';
}
