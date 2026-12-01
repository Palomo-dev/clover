'use client';

/**
 * Diálogo modal del flujo 2 con el marcado libre de las mesas (cw-velo + cw-dialogo + clase propia):
 * el visor negro de la cámara (792), la evidencia (792), el reclamo (588, relleno 32) y las confirmaciones.
 * Mismo comportamiento que `Dialogo` de @/locales: foco atrapado, Escape y clic fuera cierran, devuelve el foco.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Modal({
  abierto,
  alCerrar,
  etiqueta,
  idTitulo,
  className,
  velo,
  children,
  como = 'div',
  alEnviar,
}: {
  abierto: boolean;
  alCerrar: () => void;
  /** Nombre accesible si no hay título visible. */
  etiqueta?: string;
  /** id del título visible (aria-labelledby). */
  idTitulo?: string;
  className?: string;
  velo?: string;
  children: ReactNode;
  /** El reclamo es un formulario completo. */
  como?: 'div' | 'form';
  alEnviar?: () => void;
}) {
  const caja = useRef<HTMLElement | null>(null);
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const primero = caja.current?.querySelector<HTMLElement>(ENFOCABLES);
    (primero ?? caja.current)?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar.current();
      }
      if (e.key === 'Tab' && caja.current) {
        const lista = Array.from(caja.current.querySelectorAll<HTMLElement>(ENFOCABLES));
        const a = lista[0];
        const z = lista[lista.length - 1];
        if (!a || !z) return;
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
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

  if (!abierto) return null;
  const props = {
    ref: (n: HTMLElement | null) => {
      caja.current = n;
    },
    className: ['cw-dialogo', className ?? ''].filter(Boolean).join(' '),
    role: 'dialog',
    'aria-modal': true,
    'aria-label': idTitulo ? undefined : etiqueta,
    'aria-labelledby': idTitulo,
    tabIndex: -1,
  } as const;
  return createPortal(
    <div
      className={['cw-velo cl-app', velo ?? ''].filter(Boolean).join(' ')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      {como === 'form' ? (
        <form
          {...props}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            alEnviar?.();
          }}
        >
          {children}
        </form>
      ) : (
        <div {...props}>{children}</div>
      )}
    </div>,
    document.body,
  );
}
