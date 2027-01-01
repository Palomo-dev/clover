'use client';

/**
 * Diálogo modal, centrado desde 768 px (520, o 680 con `ancho`); en celular la misma llamada sube como hoja inferior.
 * Accesible: role="dialog", aria-modal, foco atrapado, Escape cierra, devuelve el foco.
 * En `pie`, la acción principal va de última: queda a la derecha.
 *
 *   <Dialogo abierto={abierto} alCerrar={cerrar} titulo="¿Quitar el filtro?"
 *     pie={<><Boton variante="secundario">Cancelar</Boton><Boton>Quitar</Boton></>}>
 *     <p>Vuelves a ver todas las rifas.</p>
 *   </Dialogo>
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

  // La función de cerrar suele cambiar en cada tecla: si el foco dependiera de ella, se saldría del campo.
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  }, [alCerrar]);

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    // El foco va al diálogo: el lector anuncia el título y Tab entra al primer control.
    // En una hoja que es para escribir (`data-escribir`), va de una vez al campo.
    (caja.current?.querySelector<HTMLElement>('[data-escribir] textarea') ?? caja.current)?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar.current();
      }
      if (e.key === 'Tab' && caja.current) {
        const lista = Array.from(caja.current.querySelectorAll<HTMLElement>(ENFOCABLES));
        if (lista.length === 0) return;
        const a = lista[0];
        const z = lista[lista.length - 1];
        if (e.shiftKey && (document.activeElement === a || document.activeElement === caja.current)) {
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
  }, [abierto]);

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
          <h2 className="cw-dialogo__titulo" id={id}>
            {titulo}
          </h2>
          {!sinCerrar && (
            <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label="Cerrar" onClick={alCerrar}>
              <Icono nombre="cerrar" />
            </button>
          )}
        </div>
        <div className="cw-dialogo__cuerpo">{children}</div>
        {pie && <div className="cw-dialogo__pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}
