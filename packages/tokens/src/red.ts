/**
 * Pedirle menos al servidor sin que se note.
 *
 *   const memoria = crearMemoria([[/^\/rifas(\?|$)/, 20_000]]);
 *   memoria.leer('/rifas?pagina=1', quien, () => pedir());  // volver a una pantalla no la vuelve a pedir
 *   memoria.olvidar();                                      // cambié algo, o tiré para actualizar
 *
 *   const parar = cadaTanto(consultar, 5_000);              // quieto con la pestaña escondida; al volver, de una
 */

export type ReglaMemoria = readonly [ruta: RegExp, milisegundos: number];

export interface Memoria {
  /** Lo guardado si todavía sirve; si no, lo pide. Solo se guarda lo que `sirve`. */
  leer<T>(ruta: string, quien: string, pedir: () => Promise<T>, sirve?: (valor: T) => boolean): Promise<T>;
  olvidar(): void;
}

/** Cada ruta se recuerda lo que diga su regla; la que no tiene regla se pide siempre. */
export function crearMemoria(reglas: readonly ReglaMemoria[], { maximo = 150, ahora = () => Date.now() } = {}): Memoria {
  const guardado = new Map<string, { hasta: number; valor: unknown }>();
  let vuelta = 0;
  return {
    async leer<T>(ruta: string, quien: string, pedir: () => Promise<T>, sirve: (valor: T) => boolean = () => true): Promise<T> {
      const dura = reglas.find(([patron]) => patron.test(ruta))?.[1];
      if (!dura) return pedir();
      const clave = `${quien}|${ruta}`;
      const ya = guardado.get(clave);
      if (ya && ya.hasta > ahora()) return ya.valor as T;
      guardado.delete(clave);
      const antes = vuelta;
      const valor = await pedir();
      // Si algo cambió mientras llegaba, esto ya es de antes: se usa, pero no se guarda.
      if (antes === vuelta && sirve(valor)) {
        if (guardado.size >= maximo) guardado.delete(guardado.keys().next().value as string);
        guardado.set(clave, { hasta: ahora() + dura, valor });
      }
      return valor;
    },
    olvidar() {
      vuelta += 1;
      guardado.clear();
    },
  };
}

/** Cuánto se espera al servidor: leer, cambiar algo (puede leer un papel o hablar con un banco) y subir un archivo. */
const ESPERA = { leer: 25_000, cambiar: 90_000, subir: 300_000 };

/** Lo que se dice cuando el servidor no contestó un cambio: pudo alcanzar a hacerlo. */
export const SIN_RESPUESTA = 'El servidor está tardando en responder. Antes de repetir, mira si tu cambio quedó guardado.';

/** El error viene de esperar demasiado, no de estar sin internet. */
export const esEsperaVencida = (causa: unknown): boolean => (causa as { name?: string } | null)?.name === 'EsperaVencida';

/** Un `fetch` que no espera para siempre. Quien manda su propia señal (el chat en vivo) lleva su propio reloj. */
export function conEspera(hacer: typeof fetch): typeof fetch {
  return async (entrada, init) => {
    if (init?.signal) return hacer(entrada, init);
    const cuerpo: unknown = init?.body;
    const limite =
      cuerpo && typeof cuerpo !== 'string' ? ESPERA.subir : /^(get|head)$/i.test(init?.method ?? 'GET') ? ESPERA.leer : ESPERA.cambiar;
    const corte = new AbortController();
    const armar = () => {
      const reloj = setTimeout(() => corte.abort(), limite);
      (reloj as { unref?: () => void }).unref?.();
      return reloj;
    };
    const reloj = armar();
    try {
      const respuesta = await hacer(entrada, { ...init, signal: corte.signal });
      // Los datos también se pueden quedar a medio camino. Un video o un archivo grande sí puede tardar.
      if (/json/.test(respuesta.headers?.get?.('content-type') ?? '')) armar();
      return respuesta;
    } catch (causa) {
      if (!corte.signal.aborted) throw causa;
      throw Object.assign(new Error('El servidor no respondió a tiempo'), { name: 'EsperaVencida' });
    } finally {
      clearTimeout(reloj);
    }
  };
}

interface Pagina {
  visibilityState?: string;
  addEventListener?(tipo: string, f: () => void): void;
  removeEventListener?(tipo: string, f: () => void): void;
}
const pagina = (): Pagina | undefined => (globalThis as { document?: Pagina }).document;

/** La pestaña está escondida. En el celular no hay pestaña: siempre false. */
export const escondida = (): boolean => pagina()?.visibilityState === 'hidden';

/** Avisa cuando la pestaña se esconde (`true`) o se vuelve a ver (`false`). Devuelve cómo dejar de avisar. */
export function alEsconderse(avisar: (escondida: boolean) => void): () => void {
  const p = pagina();
  const f = () => avisar(escondida());
  p?.addEventListener?.('visibilitychange', f);
  return () => p?.removeEventListener?.('visibilitychange', f);
}

/** Repite cada tanto mientras alguien mira. Al volver a la pestaña, si ya tocaba, repite de una. */
export function cadaTanto(repetir: () => void, milisegundos: number): () => void {
  let ultima = Date.now();
  const hacer = () => {
    ultima = Date.now();
    repetir();
  };
  const reloj = setInterval(() => !escondida() && hacer(), milisegundos);
  const dejar = alEsconderse((oculta) => {
    if (!oculta && Date.now() - ultima >= milisegundos) hacer();
  });
  return () => {
    clearInterval(reloj);
    dejar();
  };
}

/** Aunque lo llamen muchas veces seguidas, hace la primera de una y después máximo una cada tanto. */
export function aLoSumo(hacer: () => void, milisegundos: number): { pedir: () => void; parar: () => void } {
  let espera: ReturnType<typeof setTimeout> | null = null;
  let otra = false;
  const pedir = () => {
    if (espera) {
      otra = true;
      return;
    }
    hacer();
    espera = setTimeout(() => {
      espera = null;
      if (otra) {
        otra = false;
        pedir();
      }
    }, milisegundos);
  };
  return {
    pedir,
    parar() {
      if (espera) clearTimeout(espera);
      espera = null;
      otra = false;
    },
  };
}

/**
 * En la web la sesión va en una cookie que la página no puede leer. Esto es lo que sí guarda: una marca que dice que hay
 * sesión, distinta en cada ingreso. No sirve para entrar a nada.
 */
export const marcaDeSesion = (): string => `cookie-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface Almacen {
  getItem(llave: string): string | null;
  setItem(llave: string, valor: string): void;
  removeItem(llave: string): void;
}

/** Lee y guarda la marca en este navegador. Lo que haya de antes (la llave de verdad) se borra al verlo. */
export function guardaDeSesion(llave: string): { leer: () => string | null; guardar: (marca: string | null) => void } {
  const almacen = (): Almacen | null => {
    try {
      return (globalThis as { localStorage?: Almacen }).localStorage ?? null;
    } catch {
      return null;
    }
  };
  return {
    leer() {
      const marca = almacen()?.getItem(llave) ?? null;
      if (!marca || marca.startsWith('cookie-')) return marca;
      almacen()?.removeItem(llave);
      return null;
    },
    guardar(marca) {
      try {
        if (marca) almacen()?.setItem(llave, marca);
        else almacen()?.removeItem(llave);
      } catch {
        // Sin espacio o en privado: sigue en memoria hasta cerrar la pestaña.
      }
    },
  };
}
