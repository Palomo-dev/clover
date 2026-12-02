'use client';

/**
 * Diálogo modal de escritorio (588 px) que en celular sube como hoja inferior.
 * Accesible: role="dialog", aria-modal, foco atrapado, Escape cierra, devuelve el foco.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHidratado } from '@/datos/hidratado';
import { Icono } from './basicos';

const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Dialogo({
  abierto,
  alCerrar,
  titulo,
  children,
  pie,
  ancho,
  sinCerrar,
  className,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: boolean;
  /** Sin botón de cerrar (confirmaciones que piden elegir). */
  sinCerrar?: boolean;
  /** Clase extra del diálogo, para la forma de una mesa concreta. */
  className?: string;
}) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  // El portal necesita document.body: en el servidor (y al hidratar) no se pinta.
  const hidratado = useHidratado();

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    // El foco va al diálogo: el lector anuncia el título y Tab entra al primer control.
    caja.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        alCerrar();
      }
      if (e.key === 'Tab' && caja.current) {
        const lista = Array.from(caja.current.querySelectorAll<HTMLElement>(ENFOCABLES));
        if (lista.length === 0) return;
        const a = lista[0];
        const z = lista[lista.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z?.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a?.focus();
        }
      }
    };
    document.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
      previo?.focus();
    };
  }, [abierto, alCerrar]);

  if (!abierto || !hidratado) return null;
  return createPortal(
    <div
      className="cw-velo cl-app"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <div
        ref={caja}
        className={`cw-dialogo${ancho ? ' cw-dialogo--ancho' : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
      >
        <div className="cw-dialogo__cabeza">
          <h2 className="cl-h3" id={id}>
            {titulo}
          </h2>
          {!sinCerrar && (
            <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={alCerrar}>
              <Icono nombre="cerrar" />
            </button>
          )}
        </div>
        <div>{children}</div>
        {pie && <div className="cw-dialogo__pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}
