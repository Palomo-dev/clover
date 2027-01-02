/**
 * El en vivo de un rifador: quién está ahora, qué viene y la página que se comparte (antes, durante y después, con el mismo
 * enlace). Lo que cambia mientras está al aire llega en el pulso, que es igual para todos y se pide sin sesión.
 */
import type { FechaISO, Id, Pesos, Rifa } from './tipos';

/** Cada cuánto se pide el pulso mientras está en vivo. El servidor y la red lo comparten entre todos los que miran. */
export const PULSO_VIVO_MS = 2_000;
/** Largo máximo de un comentario. */
export const LARGO_COMENTARIO_VIVO = 200;

export interface RifadorVivo {
  id: Id;
  nombre: string;
  verificado: boolean;
  foto?: string;
}

/** Lo de la rifa que se ve al lado del video. La lotería, la categoría y las garantías están en la ficha (`rifa`). */
export interface RifaVivo {
  id: Id;
  nombre: string;
  foto?: string;
  precioBoleto: Pesos;
  compraMinima: number;
  disponibles: number;
  vendidos: number;
  fechaSorteo: FechaISO;
  enVenta: boolean;
}

export type AutorComentario = 'rifador' | 'clover' | 'comprador';

/** Un comentario. El texto es de una persona: se pinta tal cual, nunca como HTML ni traducido. */
export interface ComentarioVivo {
  id: Id;
  autor: AutorComentario;
  alias: string;
  foto?: string;
  texto: string;
  respondeA?: Id;
  en: FechaISO;
}

/** Al aire. `llegaVideo` es falso mientras la señal no llega: ahí va la foto del premio, no un cuadro negro. */
export interface PulsoAlAire {
  enVivo: true;
  estado: 'en_vivo' | 'reconectando';
  inicio?: FechaISO;
  /** El que conviene abrir ahora. Puede cambiar en pleno en vivo. */
  video?: string;
  /** La misma transmisión por otro camino, si también está llegando: se puede abrir si `video` se queda quieto. */
  videoRespaldo?: string;
  /** Cuál de los dos sale del servidor de Clover. */
  videoPropio?: string;
  /** A cuáles de los dos no les está llegando video. Sirve para escoger al abrir o al fallar, no para mover a quien ve bien. */
  sinSenal?: string[];
  llegaVideo: boolean;
  conectados: number;
  /** Avisa que está mirando 1 de cada tantos reproductores (`leTocaAvisar`). Sin dato, todos. */
  unoDe?: number;
  /** Cada cuánto volver a pedirlo. Sin dato, `PULSO_VIVO_MS`. */
  cadaMs?: number;
  meGusta: number;
  vendidos: number;
  disponibles: number;
  /** Falso cuando las ventas ya cerraron, aunque el en vivo siga. */
  enVenta?: boolean;
  fijado?: Id;
  /** Máximo 50, del más viejo al más nuevo. Con mucha gente no caben todos: no estar aquí no es que lo hayan quitado. */
  comentarios: ComentarioVivo[];
}
/** Sin nadie al aire: cómo acabó el último, o `nada` si nunca ha salido o fue hace más de un día. */
export interface PulsoApagado {
  enVivo: false;
  estado: 'terminado' | 'cortado' | 'nada';
}
export type PulsoVivo = PulsoAlAire | PulsoApagado;

/** La grabación del último, si el rifador la dejó a la vista. */
export interface GrabacionVivo {
  video: string;
  fecha: FechaISO;
  duracionSegundos?: number;
}

export interface MotivoReporteVivo {
  codigo: string;
  texto: string;
}

/** Lo de quien mira. `oculta`: por su autoexclusión no se le muestra la ficha de la rifa. */
export interface MioVivo {
  sigue: boolean;
  meGusta: boolean;
  recordar: boolean;
  puedeComentar: boolean;
  esMio: boolean;
  oculta?: boolean;
}

export interface PaginaVivo {
  rifa: RifaVivo;
  rifador: RifadorVivo;
  /** Cuándo sale, si está programado. */
  programadoPara?: FechaISO;
  anterior?: GrabacionVivo;
  ahora: PulsoVivo;
  /** Lo de quien mira; sin sesión no llega. */
  mio?: MioVivo;
  /** Hay sesión y mucha gente: `mio` se pide aparte y repartido en el tiempo, con `mioEnVivo`. */
  mioPendiente?: boolean;
  /** Sin cuenta: si lo sigue desde este equipo. */
  loSigo?: boolean;
  /** La ficha de la rifa, si ya vino con la página: no hay que pedir `rifa`. */
  ficha?: Rifa;
  motivosReporte: MotivoReporteVivo[];
}

interface FilaVivo {
  rifa: Pick<RifaVivo, 'id' | 'nombre' | 'foto'>;
  rifador: RifadorVivo;
}
export type VivoAhora = FilaVivo & { conectados: number };
/** `recordar`: si ya pidió que se lo recuerden. Sin sesión no llega. */
export type VivoProximo = FilaVivo & { programadoPara: FechaISO; recordar?: boolean };
export interface ListaVivos {
  ahora: VivoAhora[];
  proximos: VivoProximo[];
}

export interface ReporteVivo {
  /** Código de `motivosReporte`. */
  motivo: string;
  detalle?: string;
  comentarioId?: Id;
}

export interface MetodosVivo {
  /** Quién está en vivo ahora y lo que viene. */
  enVivos(): Promise<ListaVivos>;
  /** La página del en vivo de una rifa, con lo de quien mira si hay sesión (o `mioPendiente`, con mucha gente). */
  enVivo(rifaId: Id): Promise<PaginaVivo>;
  /** Solo lo de quien mira. */
  mioEnVivo(rifaId: Id): Promise<MioVivo>;
  /** Lo que cambia, igual para todos: va sin sesión ni encabezados propios para que la red lo comparta. */
  pulsoEnVivo(rifaId: Id): Promise<PulsoVivo>;
  /** El reproductor avisa que sigue abierto, cada `PRESENCIA_MS`. */
  presenciaEnVivo(rifaId: Id, sesion: string): Promise<void>;
  /** Devuelve el id con el que va a llegar en el pulso. Si no pasa, el error trae el motivo en palabras. */
  comentarEnVivo(rifaId: Id, texto: string): Promise<{ id: Id }>;
  quitarComentarioEnVivo(rifaId: Id, comentarioId: Id): Promise<void>;
  /** Uno por persona. Devuelve cuántos van. */
  meGustaEnVivo(rifaId: Id): Promise<number>;
  recordarEnVivo(rifaId: Id, activar: boolean): Promise<void>;
  reportarEnVivo(rifaId: Id, reporte: ReporteVivo): Promise<void>;
}
