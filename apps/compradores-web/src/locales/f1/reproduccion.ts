'use client';

/**
 * Reproducción y gestos del video de C17 (Descubrir).
 *
 * Con archivo de video (`fuente`) manda un `<video>` real (`useVideoReal`). Sin él, o si no carga, un temporizador
 * recorre la duración y avisa al terminar (`useVideoSimulado`). Los dos se comportan igual: avanzan de 0 a 1, respetan
 * pausa y velocidad, y al llegar al final la pantalla decide si pasa al siguiente o vuelve a empezar.
 */
import { destinoDelSalto, type SaltoVideo } from '@clover/datos-compradores';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent as EventoRaton, type PointerEvent as EventoPuntero, type RefObject, type SyntheticEvent } from 'react';

/** La información sobre el video se oculta tras 4 s sin interacción. */
export const OCULTAR_INFO_MS = 4000;
/** Umbral entre un toque y mantener presionado. */
export const MANTENER_MS = 300;
/** Cada cuánto avanza el temporizador que hace de video. */
export const PASO_MS = 250;

interface OpcionesVideo {
  /** Id del video; al cambiar, el avance vuelve a 0. */
  clave: string | null;
  /** Duración en segundos. */
  duracion: number;
  reproduciendo: boolean;
  velocidad: number;
  alTerminar: () => void;
}

/** Video simulado: avance de 0 a 1 que respeta pausa y velocidad, y avisa al llegar al final. */
export function useVideoSimulado({ clave, duracion, reproduciendo, velocidad, alTerminar }: OpcionesVideo) {
  const [estado, setEstado] = useState({ clave, vuelta: 0, avance: 0 });
  const [vuelta, setVuelta] = useState(0);
  const avanceRef = useRef(0);
  const claveRef = useRef(clave);
  const alTerminarRef = useRef(alTerminar);
  useEffect(() => {
    alTerminarRef.current = alTerminar;
  });

  useEffect(() => {
    if (claveRef.current !== clave) {
      claveRef.current = clave;
      avanceRef.current = 0;
    }
    if (!reproduciendo || clave === null) return;
    const t = window.setInterval(() => {
      const v = Math.min(1, avanceRef.current + ((PASO_MS / 1000) * velocidad) / Math.max(1, duracion));
      avanceRef.current = v;
      setEstado({ clave, vuelta, avance: v });
      if (v >= 1) {
        // Fin del video (`ended`): se detiene el reloj y la pantalla decide.
        window.clearInterval(t);
        alTerminarRef.current();
      }
    }, PASO_MS);
    return () => window.clearInterval(t);
  }, [clave, duracion, reproduciendo, velocidad, vuelta]);

  /** Vuelve a empezar el mismo video (cuando no debe pasar solo al siguiente). */
  const reiniciar = useCallback(() => {
    avanceRef.current = 0;
    setVuelta((n) => n + 1);
  }, []);

  /** Lo lleva a otra parte. */
  const mover = useCallback(
    (salto: SaltoVideo) => {
      const total = Math.max(1, duracion);
      avanceRef.current = destinoDelSalto(salto, avanceRef.current * total, total) / total;
      setEstado({ clave, vuelta, avance: avanceRef.current });
    },
    [clave, vuelta, duracion],
  );

  return { avance: estado.clave === clave && estado.vuelta === vuelta ? estado.avance : 0, reiniciar, mover };
}

const oirPestana = (aviso: () => void) => {
  document.addEventListener('visibilitychange', aviso);
  return () => document.removeEventListener('visibilitychange', aviso);
};

interface OpcionesVideoReal {
  /** El `<video>` de la pantalla. */
  ref: RefObject<HTMLVideoElement | null>;
  clave: string | null;
  fuente: string | undefined;
  reproduciendo: boolean;
  velocidad: number;
  /** Segundo real por el que va. */
  alAvanzar: (segundo: number) => void;
  alTerminar: () => void;
  /** El navegador no dejó reproducir solo: falta un toque de la persona. */
  alBloquear: () => void;
}

/**
 * Conecta el `<video>` de la pantalla: `eventos` van en el elemento y `fuente` en su `src`. `fuente` llega
 * vacía si el video no tiene archivo o no cargó: ahí sigue el temporizador. Con la pestaña escondida se detiene.
 */
export function useVideoReal({ ref, clave, fuente, reproduciendo, velocidad, alAvanzar, alTerminar, alBloquear }: OpcionesVideoReal) {
  const [estado, setEstado] = useState({ clave, avance: 0, segundo: 0 });
  const [fallo, setFallo] = useState<string | null>(null);
  const viva = clave !== null && fallo !== clave ? fuente : undefined;
  const aLaVista = useSyncExternalStore(oirPestana, () => !document.hidden, () => true);
  const cb = useRef({ alAvanzar, alTerminar, alBloquear });
  useEffect(() => {
    cb.current = { alAvanzar, alTerminar, alBloquear };
  });

  // El mismo elemento sirve para todos los videos (así el sonido que activó la persona sigue activo al pasar).
  useEffect(() => {
    const v = ref.current;
    if (v && v.currentTime > 0) v.currentTime = 0;
  }, [ref, clave]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !viva) return;
    // Al cambiar de archivo el navegador vuelve a la velocidad por defecto.
    v.defaultPlaybackRate = velocidad;
    v.playbackRate = velocidad;
  }, [ref, viva, velocidad]);

  const reproducir = useCallback((v: HTMLVideoElement) => {
    void v.play()?.catch((e: unknown) => {
      if (ref.current === v && (e as DOMException | null)?.name === 'NotAllowedError') cb.current.alBloquear();
    });
  }, [ref]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !viva) return;
    if (reproduciendo && aLaVista) reproducir(v);
    else v.pause();
  }, [ref, clave, viva, reproduciendo, aLaVista, reproducir]);

  const reiniciar = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    reproducir(v);
  }, [ref, reproducir]);

  const irA = useCallback((segundo: number) => {
    const v = ref.current;
    if (v) v.currentTime = segundo;
  }, [ref]);

  /** Lo lleva a otra parte y dice en qué segundo quedó; `null` si todavía no se sabe cuánto dura. */
  const mover = useCallback(
    (salto: SaltoVideo): number | null => {
      const v = ref.current;
      if (!v || !(v.duration > 0) || !Number.isFinite(v.duration)) return null;
      const segundo = destinoDelSalto(salto, v.currentTime, v.duration);
      v.currentTime = segundo;
      setEstado({ clave, avance: segundo / v.duration, segundo });
      return segundo;
    },
    [ref, clave],
  );

  const eventos = {
    onTimeUpdate(e: SyntheticEvent<HTMLVideoElement>) {
      const { currentTime: t, duration: d } = e.currentTarget;
      setEstado({ clave, avance: d > 0 && Number.isFinite(d) ? Math.min(1, t / d) : 0, segundo: t });
      // En 0 todavía no se ha visto nada: también avisa al cambiar de archivo.
      if (t > 0) cb.current.alAvanzar(t);
    },
    onEnded: () => cb.current.alTerminar(),
    onError: () => setFallo(clave),
  };

  const va = estado.clave === clave ? estado : { avance: 0, segundo: 0 };
  return { fuente: viva, eventos, avance: va.avance, segundo: va.segundo, reiniciar, irA, mover };
}

export type Zona = 'izquierda' | 'centro' | 'derecha';

/** Tercio del video donde cayó el puntero. */
export function zonaDelToque(x: number, izquierda: number, ancho: number): Zona {
  if (!(ancho > 0)) return 'centro';
  const f = (x - izquierda) / ancho;
  return f < 1 / 3 ? 'izquierda' : f > 2 / 3 ? 'derecha' : 'centro';
}

/** Lo que tiene su propio comportamiento al tocarlo: ahí no hay gestos de video. */
const INTERACTIVO = 'a,button,input,select,textarea,summary,[role="button"],[role="menu"],[role="menuitem"],[role="menuitemradio"],[role="dialog"],.cw-des__propuesta';

interface OpcionesGestos {
  /** El dedo acaba de bajar sobre el video; todavía no se sabe qué va a hacer. */
  alBajar?: () => void;
  /** Toque corto (menos de MANTENER_MS, sin arrastrar). */
  alTocar: (zona: Zona) => void;
  /** Se cumplió el umbral manteniendo presionado. */
  alMantener: (zona: Zona) => void;
  /** Se soltó (o se canceló) después de mantener. */
  alSoltar: () => void;
}

/**
 * Gestos sobre el video con Pointer Events (ratón y táctil): toque corto o mantener presionado.
 * Arrastrar más de 10 px (p. ej. desplazar la página en el celular) cancela el toque.
 */
export function useGestosVideo(opciones: OpcionesGestos) {
  const toque = useRef<{ id: number; x: number; y: number; zona: Zona; reloj: number; sostenido: boolean } | null>(null);
  const cb = useRef(opciones);
  useEffect(() => {
    cb.current = opciones;
  });
  useEffect(
    () => () => {
      if (toque.current) window.clearTimeout(toque.current.reloj);
    },
    [],
  );

  const soltar = useCallback((tocar: boolean) => {
    const t = toque.current;
    if (!t) return;
    window.clearTimeout(t.reloj);
    toque.current = null;
    if (t.sostenido) cb.current.alSoltar();
    else if (tocar) cb.current.alTocar(t.zona);
  }, []);

  return {
    onPointerDown(e: EventoPuntero<HTMLElement>) {
      if (e.button !== 0 || toque.current) return;
      if ((e.target as Element | null)?.closest?.(INTERACTIVO)) return;
      const caja = e.currentTarget.getBoundingClientRect();
      const zona = zonaDelToque(e.clientX, caja.left, caja.width);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* sin captura: igual llega pointerup al soltar dentro */
      }
      const reloj = window.setTimeout(() => {
        const t = toque.current;
        if (!t) return;
        t.sostenido = true;
        cb.current.alMantener(zona);
      }, MANTENER_MS);
      toque.current = { id: e.pointerId, x: e.clientX, y: e.clientY, zona, reloj, sostenido: false };
      cb.current.alBajar?.();
    },
    onPointerMove(e: EventoPuntero<HTMLElement>) {
      const t = toque.current;
      if (!t || t.id !== e.pointerId || t.sostenido) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) soltar(false);
    },
    onPointerUp(e: EventoPuntero<HTMLElement>) {
      if (toque.current?.id === e.pointerId) soltar(true);
    },
    onPointerCancel(e: EventoPuntero<HTMLElement>) {
      if (toque.current?.id === e.pointerId) soltar(false);
    },
    onContextMenu(e: EventoRaton<HTMLElement>) {
      // Mantener presionado en el celular abriría el menú del navegador.
      if (!(e.target as Element | null)?.closest?.(INTERACTIVO)) e.preventDefault();
    },
  };
}

/** Hay un diálogo, una hoja o un menú abierto en la página. */
export function hayCapaAbierta(): boolean {
  return document.querySelector('[role="dialog"],[aria-modal="true"],[role="menu"],[role="listbox"],.cw-pop') !== null;
}

/** Al menos el 60 % del video está en la ventana (en celular se puede haber bajado a leer el panel). */
export function videoALaVista(el: Element | null): boolean {
  if (!el) return true;
  const r = el.getBoundingClientRect();
  if (r.height <= 0) return true;
  const alto = window.innerHeight || document.documentElement.clientHeight;
  const visible = Math.min(r.bottom, alto) - Math.max(r.top, 0);
  return visible / r.height >= 0.6;
}
