/**
 * El carrete de Descubrir, igual en la app y en la web: pide más videos antes de que se acaben y cuenta, una sola vez
 * al salir de cada uno, hasta qué segundo se vio.
 */
import type { PropuestaGusto, SalidaVideo, VistaVideo } from '../gustos';
import type { ElementoDescubrir, PaginaDescubrir } from '../repositorio';
import type { Id, PremioEnVideo, PremioRifa, Video } from '../tipos';

export interface EstadoCarrete {
  items: ElementoDescubrir[];
  cargando: boolean;
  /** Lo último que se pidió falló. Lo que ya estaba sigue ahí. */
  error: unknown;
  /** false: el servidor dijo que no quedan más. */
  hayMas: boolean;
}

export interface Carrete {
  estado(): EstadoCarrete;
  /** Empieza de nuevo desde el primero. */
  abrir(): Promise<void>;
  /** La persona va en este: si faltan pocos, pide otra página. */
  vaEn(indice: number): void;
  reintentar(): Promise<void>;
  /** Cambia lo que ya está en pantalla (seguir, guardar, quitar uno). */
  cambiar(f: (items: ElementoDescubrir[]) => ElementoDescubrir[]): void;
  /** La pantalla se cerró: lo que llegue después no cuenta. */
  cerrar(): void;
}

/** Se pide la otra página cuando faltan estos por ver. */
export const FALTAN_PARA_PEDIR = 5;
/** Páginas seguidas que se piden si lo que llega ya estaba. */
const SEGUIDAS = 3;

export function crearCarrete(pedir: (cursor?: string) => Promise<PaginaDescubrir>, alCambiar: (e: EstadoCarrete) => void): Carrete {
  let e: EstadoCarrete = { items: [], cargando: false, error: null, hayMas: true };
  let cursor: string | undefined;
  /** Cada vez que se abre o se cierra: la respuesta de antes ya no sirve. */
  let vuelta = 0;
  const poner = (cambio: Partial<EstadoCarrete>) => {
    e = { ...e, ...cambio };
    alCambiar(e);
  };

  async function cargar(): Promise<void> {
    if (e.cargando || !e.hayMas) return;
    const mia = vuelta;
    poner({ cargando: true, error: null });
    try {
      for (let n = 0; n < SEGUIDAS; n++) {
        const p = await pedir(cursor);
        if (mia !== vuelta) return;
        cursor = p.cursor;
        const ya = new Set(e.items.map((x) => x.video.id));
        const nuevos = p.items.filter((x) => !ya.has(x.video.id) && ya.add(x.video.id));
        const hayMas = p.cursor !== undefined;
        const seguir = nuevos.length === 0 && hayMas && n < SEGUIDAS - 1;
        poner({ items: [...e.items, ...nuevos], hayMas, cargando: seguir });
        if (!seguir) return;
      }
    } catch (error) {
      if (mia === vuelta) poner({ cargando: false, error });
    }
  }

  return {
    estado: () => e,
    abrir() {
      vuelta++;
      cursor = undefined;
      e = { items: [], cargando: false, error: null, hayMas: true };
      return cargar();
    },
    vaEn(indice) {
      if (!e.error && e.items.length - 1 - indice <= FALTAN_PARA_PEDIR) void cargar();
    },
    reintentar: cargar,
    cambiar: (f) => poner({ items: f(e.items) }),
    cerrar: () => void vuelta++,
  };
}

export interface Mirada {
  /** Este es el video en pantalla. Si había otro, cuenta que lo pasó. */
  en(videoId: Id | null): void;
  /** Va por este segundo de verdad, no uno calculado. */
  avanzo(segundo: number): void;
  /** En un combo, saltó a este premio: lo de antes no lo vio, así que la vista cuenta solo para ese. */
  salto(premioId: Id): void;
  /** Lo llevó a este segundo con la barra: lo que se saltó no lo vio. */
  mueve(segundo: number): void;
  /** Se fue sin pasar al siguiente: abrió la rifa, cambió de pantalla o guardó el celular. */
  salir(): void;
}

/** Pasarlo antes de estos segundos es pasarlo rápido. */
export const SEGUNDOS_RAPIDO = 3;

/** Un pedazo que se vio seguido. `llevado`: empezó donde la persona soltó la barra. */
interface Tramo {
  desde: number;
  hasta: number;
  llevado: boolean;
}
/** Recién llevado, el reproductor puede alcanzar a decir todavía el segundo de antes: de un golpe no avanza tanto. */
const PASO_MAXIMO = 3;

/** Cuánto suman los pedazos, sin contar dos veces lo que repitió. */
function loVisto(tramos: Tramo[]): number {
  let total = 0;
  let hasta = 0;
  for (const t of [...tramos].sort((a, b) => a.desde - b.desde)) {
    total += Math.max(0, t.hasta - Math.max(t.desde, hasta));
    hasta = Math.max(hasta, t.hasta);
  }
  return total;
}

/**
 * Cuenta cada video una vez al salir. Si nunca se reprodujo (no cargó, no tiene video) no se cuenta: no se sabe si le
 * gustó. Que falle no se le dice a la persona.
 */
export function crearMirada(
  registrar: (videoId: Id, vista: VistaVideo) => Promise<PropuestaGusto | null>,
  alProponer: (p: PropuestaGusto) => void = () => undefined,
  reloj: () => number = Date.now,
): Mirada {
  let actual: { id: Id; vio: boolean; tramos: Tramo[]; desde: number; premioId?: Id } | null = null;
  const nuevo = (desde = 0, llevado = false): Tramo => ({ desde, hasta: desde, llevado });

  function contar(salida: SalidaVideo) {
    const v = actual;
    actual = null;
    if (!v?.vio) return;
    // Lo tuvo en pausa un rato: no fue que lo pasara rápido.
    const mirando = (reloj() - v.desde) / 1000;
    registrar(v.id, { segundos: Math.floor(loVisto(v.tramos)), salida: mirando >= SEGUNDOS_RAPIDO ? 'otra' : salida, ...(v.premioId ? { premioId: v.premioId } : {}) }).then(
      (p) => p && alProponer(p),
      () => undefined,
    );
  }

  return {
    en(id) {
      if (actual?.id === id) return;
      contar('deslizo');
      actual = id === null ? null : { id, vio: false, tramos: [nuevo()], desde: reloj() };
    },
    avanzo(segundo) {
      if (!actual || !Number.isFinite(segundo) || segundo < 0) return;
      actual.vio = true;
      const t = actual.tramos.at(-1);
      if (!t) return;
      if (!t.llevado || segundo - t.hasta <= PASO_MAXIMO) t.hasta = Math.max(t.hasta, segundo);
    },
    salto(premioId) {
      if (actual) actual = { ...actual, premioId, vio: false, tramos: [nuevo()] };
    },
    mueve(segundo) {
      if (!actual || !Number.isFinite(segundo)) return;
      const t = actual.tramos.at(-1);
      // Mientras arrastra pasa por muchos segundos: solo queda el último.
      if (t?.llevado && t.hasta === t.desde) actual.tramos.pop();
      actual.tramos.push(nuevo(Math.max(0, segundo), true));
    },
    salir: () => contar('otra'),
  };
}

/** Cuándo sale ese premio en el video, si se sabe. */
export const parteDelPremio = (video: Pick<Video, 'premios'>, premioId: Id): PremioEnVideo | undefined => video.premios?.find((p) => p.premioId === premioId);

/** Cuál de los premios del combo se ve en ese segundo; -1 si no se sabe. Si dos se cruzan, el que empezó después. */
export function premioEnSegundo(video: Pick<Video, 'premios'>, premios: PremioRifa[], segundo: number): number {
  const sale = (video.premios ?? []).filter((p) => p.desde <= segundo && segundo < p.hasta).sort((a, b) => b.desde - a.desde)[0];
  return sale ? premios.findIndex((p) => p.id === sale.premioId) : -1;
}
