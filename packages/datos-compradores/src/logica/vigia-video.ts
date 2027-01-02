/**
 * Un video en vivo puede quedarse quieto sin dar error: la lista sigue abriendo, pero no trae nada nuevo. Esto lo nota y, si
 * la transmisión llega por dos caminos, el reproductor pasa al otro. La meta es que la gente vuelva a ver en menos de 15 s.
 */

/** Cuánto se le da al primer cuadro. */
export const ARRANQUE_MS = 10_000;
/** Cuánto puede estar quieta la imagen cuando ya se veía. */
export const QUIETO_MS = 5_000;
/** Cuánto puede pasar sin que llegue video nuevo, aunque todavía quede guardado por mostrar: así se cambia antes de que se congele. */
export const SIN_NUEVO_MS = 9_000;
const SIN_NUEVO_MINIMO_MS = 5_000;
/** Lo que tiene que andar seguido para dar el camino por bueno. Antes de eso, otra falla cuenta como seguida. */
export const SANO_MS = 15_000;
/** Al caerse un camino se caen todos a la vez: el cambio se reparte en este rato para no llegar de golpe al otro. */
export const REPARTO_CAMBIO_MS = 2_000;

/** Lo que se sabe de una transmisión. `sinSenal`: las direcciones a las que el servidor ve que no les llega video. */
export interface CaminosVideo {
  fuente: string;
  respaldo?: string;
  sinSenal?: readonly string[];
}

const sinSenal = (c: CaminosVideo, url: string) => c.sinSenal?.includes(url) === true;

/** Por cuál empezar: el principal, salvo que no le llegue video y al otro sí. */
export const caminoParaAbrir = (c: CaminosVideo): string => (c.respaldo && sinSenal(c, c.fuente) && !sinSenal(c, c.respaldo) ? c.respaldo : c.fuente);

/**
 * Cuál de los caminos mostrar. A quien ya está viendo por uno no se le mueve mientras siga en la lista, aunque el servidor
 * cambie el orden, diga que no llega o el otro aparezca y desaparezca: cada cambio le corta la imagen.
 */
export const caminoQueSigue = (actual: string, c: CaminosVideo): string => (actual === c.fuente || actual === c.respaldo ? actual : caminoParaAbrir(c));

/** A cuál pasar cuando ese falla. Sin otro, o si al otro no le llega video y a este sí, se vuelve a abrir el mismo. */
export const caminoDeCambio = (actual: string, c: CaminosVideo): string => {
  const otro = actual === c.fuente ? c.respaldo : c.fuente;
  return !otro || (sinSenal(c, otro) && !sinSenal(c, actual)) ? actual : otro;
};

export class VigiaVideo {
  private posicion = -1;
  private movido: number;
  private borde: number | null = null;
  private nuevo: number;
  private desde: number;
  private seVio = false;
  private sinNuevo = SIN_NUEVO_MS;

  constructor(private readonly ahora: () => number = Date.now) {
    this.movido = this.nuevo = this.desde = ahora();
  }

  /** `segundos`: por dónde va el video. */
  va(segundos: number): void {
    if (segundos === this.posicion) return;
    this.seVio ||= this.posicion >= 0;
    this.posicion = segundos;
    this.movido = this.ahora();
  }

  /** `numero`: el último pedazo que anuncia la transmisión, o hasta dónde hay guardado. `dura`: los segundos de cada pedazo. */
  llega(numero: number, dura?: number): void {
    if (dura) this.sinNuevo = Math.min(SIN_NUEVO_MS, Math.max(SIN_NUEVO_MINIMO_MS, dura * 2_500));
    if (numero === this.borde) return;
    this.borde = numero;
    this.nuevo = this.ahora();
  }

  /** En pausa o con la pantalla apagada no cuenta. */
  descansa(): void {
    this.movido = this.nuevo = this.desde = this.ahora();
  }

  get quieto(): boolean {
    const t = this.ahora();
    return t - this.movido > (this.seVio ? QUIETO_MS : ARRANQUE_MS) || (this.borde !== null && t - this.nuevo > this.sinNuevo);
  }

  /** Lleva un buen rato andando. Abrir un camino caído muestra unos segundos guardados: eso no es estar bien. */
  get sano(): boolean {
    return this.seVio && !this.quieto && this.ahora() - this.desde > SANO_MS;
  }
}
