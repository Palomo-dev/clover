'use client';

/** Descubrir en el celular: pasar de video deslizando, como en la app. La página sigue al dedo y al soltar termina de pasar o vuelve. */
import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';

/** Desde aquí el movimiento es deslizar y no un toque (el mismo umbral que cancela el toque en `useGestosVideo`). */
const EMPIEZA = 10;
const PASAR_MS = 220;
/** Cuánto hay que bajar en el primer video para pedir la lista otra vez. */
const JALAR = 110;

/** Al soltar: 1 pasa al siguiente (subió), -1 al anterior, 0 vuelve a su lugar. Cuenta el recorrido o la rapidez. */
export function pasoAlSoltar(dy: number, ms: number, alto: number): 1 | -1 | 0 {
  const lejos = Math.abs(dy) > alto * 0.2;
  const rapido = Math.abs(dy) > 30 && Math.abs(dy) / Math.max(ms, 1) > 0.4;
  if (!lejos && !rapido) return 0;
  return dy < 0 ? 1 : -1;
}

/** Corre la página. Sin `px` vuelve a su lugar; sin `ms`, de una. */
function correr(el: HTMLElement | null, px = 0, ms = 0) {
  el?.style.setProperty('transition', ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1)` : 'none');
  el?.style.setProperty('transform', px ? `translate3d(0,${px}px,0)` : '');
}

interface Opciones {
  activo: boolean;
  /** Lo que se mueve: el video con su información. */
  pagina: RefObject<HTMLElement | null>;
  /** Cambia con cada video: ahí la página vuelve a su lugar. */
  clave: string;
  hayAnterior: boolean;
  haySiguiente: boolean;
  sinMovimiento: boolean;
  alEmpezar: () => void;
  alPasar: (paso: 1 | -1) => void;
  /** Bajar en el primero: empezar con una lista nueva. */
  alJalar: () => void;
}

export function useDeslizar({ activo, pagina, clave, hayAnterior, haySiguiente, sinMovimiento, alEmpezar, alPasar, alJalar }: Opciones) {
  const dedo = useRef<{ id: number; x: number; y: number; desde: number; va: boolean } | null>(null);
  const reloj = useRef<number | null>(null);

  const mover = (px: number, ms = 0) => correr(pagina.current, px, ms);

  // Antes de pintar el otro video: así no se alcanza a ver corrido.
  useLayoutEffect(() => {
    correr(pagina.current);
    return () => {
      if (reloj.current !== null) window.clearTimeout(reloj.current);
      reloj.current = null;
      dedo.current = null;
    };
  }, [pagina, clave]);

  const soltar = (e: PointerEvent, cuenta: boolean) => {
    const d = dedo.current;
    if (!d || d.id !== e.pointerId) return;
    dedo.current = null;
    if (!d.va) return;
    const dy = e.clientY - d.y;
    const alto = pagina.current?.getBoundingClientRect().height || window.innerHeight;
    const paso = cuenta ? pasoAlSoltar(dy, e.timeStamp - d.desde, alto) : 0;
    if (cuenta && dy > JALAR && !hayAnterior) {
      mover(0, PASAR_MS);
      alJalar();
    } else if (paso === 0 || (paso === 1 ? !haySiguiente : !hayAnterior)) mover(0, PASAR_MS);
    else if (sinMovimiento) alPasar(paso);
    else {
      mover(-paso * alto, PASAR_MS);
      reloj.current = window.setTimeout(() => {
        reloj.current = null;
        alPasar(paso);
      }, PASAR_MS);
    }
  };

  return {
    onPointerDown(e: PointerEvent) {
      // Con ratón se pasa con la rueda.
      if (!activo || !e.isPrimary || e.pointerType === 'mouse' || reloj.current !== null) return;
      dedo.current = { id: e.pointerId, x: e.clientX, y: e.clientY, desde: e.timeStamp, va: false };
    },
    onPointerMove(e: PointerEvent) {
      const d = dedo.current;
      if (!d || d.id !== e.pointerId) return;
      const dy = e.clientY - d.y;
      if (!d.va) {
        const dx = Math.abs(e.clientX - d.x);
        if (dx > EMPIEZA && dx > Math.abs(dy)) dedo.current = null;
        if (Math.abs(dy) <= EMPIEZA || dx > Math.abs(dy)) return;
        d.va = true;
        alEmpezar();
      }
      // Donde no hay más, el dedo pesa: se mueve poco y vuelve.
      const topa = dy > 0 ? !hayAnterior : !haySiguiente;
      if (!sinMovimiento) mover(topa ? dy * 0.3 : dy);
    },
    onPointerUp: (e: PointerEvent) => soltar(e, true),
    onPointerCancel: (e: PointerEvent) => soltar(e, false),
  };
}
