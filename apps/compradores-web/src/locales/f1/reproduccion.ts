'use client';

/**
 * Reproducción y gestos del video de C17 (Descubrir).
 *
 * Hoy no hay archivo de video: un temporizador recorre la duración del video y avisa al terminar.
 * Si algún día hay un `<video>` real, se conecta a los mismos puntos y nada más cambia en la pantalla:
 *   - `timeupdate` → avance (`currentTime / duration`),
 *   - `ended` → `alTerminar` (la pantalla decide si pasa al siguiente o vuelve a empezar),
 *   - `playbackRate = velocidad`, y `play()` / `pause()` según `reproduciendo`,
 *   - `reiniciar()` → `currentTime = 0; play()`.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent as EventoRaton, type PointerEvent as EventoPuntero } from 'react';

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

  return { avance: estado.clave === clave && estado.vuelta === vuelta ? estado.avance : 0, reiniciar };
}

export type Zona = 'izquierda' | 'centro' | 'derecha';

/** Tercio del video donde cayó el puntero. */
export function zonaDelToque(x: number, izquierda: number, ancho: number): Zona {
  if (!(ancho > 0)) return 'centro';
  const f = (x - izquierda) / ancho;
  return f < 1 / 3 ? 'izquierda' : f > 2 / 3 ? 'derecha' : 'centro';
}

/** Lo que tiene su propio comportamiento al tocarlo: ahí no hay gestos de video. */
const INTERACTIVO = 'a,button,input,select,textarea,summary,[role="button"],[role="menu"],[role="menuitem"],[role="menuitemradio"],[role="dialog"]';

interface OpcionesGestos {
  /** Toque corto (menos de MANTENER_MS, sin arrastrar). */
  alTocar: () => void;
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
  const toque = useRef<{ id: number; x: number; y: number; reloj: number; sostenido: boolean } | null>(null);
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
    else if (tocar) cb.current.alTocar();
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
      toque.current = { id: e.pointerId, x: e.clientX, y: e.clientY, reloj, sostenido: false };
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
