/**
 * Con cien mil personas mirando, lo que todos hacen a la vez tumba al servidor. El pulso dice «1 de cada N» (`unoDe`) y
 * aquí cada reproductor decide si le toca y cuánto espera. Con poca gente N es 1: todo se hace de una vez.
 */
import { ErrorDatos } from '../repositorio';
import { PULSO_VIVO_MS } from '../vivo';

/** Si este reproductor avisa que está mirando. Su código ya es al azar: no se sortea otra vez cuando N cambia. */
export const leTocaAvisar = (sesion: string, unoDe = 1): boolean => unoDe <= 1 || parseInt(sesion.slice(0, 8), 16) / 2 ** 32 < 1 / unoDe;

/**
 * Cuánto se reparte cada cosa, por cada uno de N. Un toque (me gusta) lo hacen pocos a la vez. Leer lo suyo lo haría todo
 * el que entra: con cien mil (N = 42) queda repartido en siete minutos, unos 240 por segundo si entraran en un instante.
 */
export const REPARTO = { toque: 1_500, pagina: 10_000 } as const;
export type Reparto = keyof typeof REPARTO;

/** Cuánto esperar antes de algo que harían todos al tiempo. 0 con poca gente. */
export const esperaRepartida = (unoDe = 1, que: Reparto = 'toque', azar: () => number = Math.random): number => (unoDe <= 1 ? 0 : Math.round(azar() * unoDe * REPARTO[que]));

/** Si el video se corta, se les corta a todos: cada quien vuelve a su tiempo, y cada vez espera más (de 4 a 30 segundos). */
export const esperaReintento = (fallas: number, azar: () => number = Math.random): number => Math.round(Math.min(25_000, 4_000 * 2 ** Math.min(fallas, 5)) * (0.7 + 0.5 * azar()));

/** Cada cuánto pide el pulso este reproductor. `suerte` (0 a 1) no cambia mientras está abierto. */
export const pausaDelPulso = (cadaMs: number = PULSO_VIVO_MS, suerte = 0.5): number => (cadaMs <= PULSO_VIVO_MS ? PULSO_VIVO_MS : Math.round(cadaMs * (0.85 + 0.3 * suerte)));

const INTENTOS = 5;

/** Esperas que se cortan al irse de la pantalla: lo que faltaba por mandar sale de una vez. */
export class Esperas {
  private abiertas = new Set<() => void>();
  private cerradas = false;

  abrir(): void {
    this.cerradas = false;
  }

  cortar(): void {
    this.cerradas = true;
    for (const seguir of [...this.abiertas]) seguir();
  }

  de(ms: number): Promise<void> {
    if (ms <= 0 || this.cerradas) return Promise.resolve();
    return new Promise((listo) => {
      const seguir = () => {
        clearTimeout(reloj);
        this.abiertas.delete(seguir);
        listo();
      };
      const reloj = setTimeout(seguir, ms);
      this.abiertas.add(seguir);
    });
  }

  /** Hace `tarea` cuando le toque. Si el servidor dice que hay mucha gente, insiste solo, cada vez más espaciado. */
  async repartir<T>(tarea: () => Promise<T>, unoDe = 1, que: Reparto = 'toque', azar: () => number = Math.random): Promise<T> {
    const ms = esperaRepartida(unoDe, que, azar);
    if (ms > 0) await this.de(ms);
    for (let intento = 1; ; intento++) {
      try {
        return await tarea();
      } catch (e) {
        if (intento >= INTENTOS || this.cerradas || !(e instanceof ErrorDatos) || e.codigo !== 'demasiadas_consultas') throw e;
        await this.de(2_000 * 2 ** intento * (0.5 + azar()));
      }
    }
  }
}
