'use client';

/**
 * Diálogo modal, centrado desde 768 px (520, u otro con `ancho`); en celular la misma llamada sube como hoja inferior.
 * Accesible: role="dialog", aria-modal, foco atrapado, Escape cierra, devuelve el foco.
 * En `pie`, la acción principal va de última: queda a la derecha.
 *
 *   <Dialogo abierto={abierto} alCerrar={cerrar} titulo="¿Retirar el video?"
 *     pie={<><Boton variante="secundario">Cancelar</Boton><Boton>Retirar</Boton></>}>
 *     <p>Deja de verse en Descubrir.</p>
 *   </Dialogo>
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHidratado } from '@/datos/hidratado';
import { Icono, TextoApp } from '@clover/ui-web';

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
  /** 520 por defecto; 680 y 900 en los tableros que lo piden. */
  ancho?: 440 | 520 | 600 | 680 | 720 | 900;
  /** Sin botón de cerrar (confirmaciones que piden elegir). */
  sinCerrar?: boolean;
  /** Clase extra del diálogo, para la forma de una mesa concreta. */
  className?: string;
}) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  // El portal necesita document.body: en el servidor (y al hidratar) no se pinta.
  const hidratado = useHidratado();

  // `alCerrar` suele cambiar en cada render: por referencia, el foco no se mueve al escribir.
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    // El foco va al diálogo: el lector anuncia el título y Tab entra al primer control.
    caja.current?.focus();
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
      className="rw-velo cl-app"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <div
        ref={caja}
        className={`rw-dialogo${ancho ? ` rw-dialogo--${ancho}` : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
      >
        <div className="rw-dialogo__cabeza">
          <h2 className="rw-dialogo__titulo" id={id}>
            <TextoApp>{titulo}</TextoApp>
          </h2>
          {!sinCerrar && (
            <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label="Cerrar" onClick={alCerrar}>
              <Icono nombre="cerrar" />
            </button>
          )}
        </div>
        <div className="rw-dialogo__cuerpo">{children}</div>
        {pie && <div className="rw-dialogo__pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}
