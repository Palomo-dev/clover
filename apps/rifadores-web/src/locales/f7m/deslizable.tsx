'use client';

/**
 * Fila que se desliza, solo en celular y como en la app: hacia la izquierda deja ver «Silenciar» y «Archivar»; hacia la
 * derecha, «Leída». Mantener el dedo abre las opciones. Lo mismo está en el botón de opciones, para teclado y lectores.
 */
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@clover/ui-web';

export interface AccionDeslizar {
  texto: string;
  icono: NombreIcono;
  oscura?: boolean;
  alElegir: () => void;
}

const ANCHO_ACCION = 88;
const ESPERA = 350;

/** Dónde queda la fila al soltarla: abierta a un lado, al otro, o en su sitio. */
export function reposo(x: number, izquierda: number, derecha: number): number {
  if (derecha && x < (-ANCHO_ACCION * derecha) / 2) return -ANCHO_ACCION * derecha;
  return izquierda && x > ANCHO_ACCION / 2 ? ANCHO_ACCION : 0;
}

export function FilaDeslizable({ children, derecha = [], izquierda, alMantener }: { children: ReactNode; derecha?: AccionDeslizar[]; izquierda?: AccionDeslizar; alMantener?: () => void }) {
  const [x, setX] = useState(0);
  const [moviendo, setMoviendo] = useState(false);
  const g = useRef({ id: -1, x0: 0, y0: 0, base: 0, arrastra: false, callaClic: false, reloj: 0 });
  const soltar = () => {
    window.clearTimeout(g.current.reloj);
    g.current.id = -1;
    if (!g.current.arrastra) return;
    g.current.arrastra = false;
    setMoviendo(false);
    setX((v) => reposo(v, izquierda ? 1 : 0, derecha.length));
  };
  const bajar = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    g.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, base: x, arrastra: false, callaClic: false, reloj: 0 };
    if (alMantener)
      g.current.reloj = window.setTimeout(() => {
        g.current.callaClic = true;
        g.current.id = -1;
        alMantener();
      }, ESPERA);
  };
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const a = g.current;
    if (a.id !== e.pointerId) return;
    const dx = e.clientX - a.x0;
    const dy = e.clientY - a.y0;
    if (!a.arrastra) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) window.clearTimeout(a.reloj);
      if (Math.abs(dx) <= 12 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;
      a.arrastra = true;
      a.callaClic = true;
      setMoviendo(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setX(Math.max(-ANCHO_ACCION * derecha.length, Math.min(izquierda ? ANCHO_ACCION : 0, a.base + dx)));
  };
  const boton = (a: AccionDeslizar) => (
    <button
      key={a.texto}
      type="button"
      className={a.oscura ? 'is-oscura' : undefined}
      onClick={() => {
        setX(0);
        a.alElegir();
      }}
    >
      <Icono nombre={a.icono} tamano={20} />
      {a.texto}
    </button>
  );
  return (
    <div className="rw-m-desliza">
      <div className="rw-m-desliza__acciones" inert={x === 0}>
        {izquierda ? boton(izquierda) : null}
        <span />
        {derecha.map(boton)}
      </div>
      <div
        className="rw-m-desliza__fila"
        style={{ transform: x ? `translateX(${x}px)` : undefined, transition: moviendo ? 'none' : undefined }}
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          // Después de deslizar o mantener, soltar el dedo no abre la conversación; con la fila corrida, tocarla la cierra.
          if (!g.current.callaClic && x === 0) return;
          e.preventDefault();
          e.stopPropagation();
          if (!g.current.callaClic) setX(0);
          g.current.callaClic = false;
        }}
      >
        {children}
      </div>
    </div>
  );
}
