'use client';

/**
 * Capas del flujo 1: modal propio (C18 y pasarela, que no usan la cabecera del Diálogo común),
 * Menú contextual (nuevo en cweb/f1.md: «Más» de C17, «Ordenar» de C1, «Guardar» de C7)
 * y el diálogo «Compartir».
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Dialogo, Icono } from '@/locales';

const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Atrapa el foco en `caja`, cierra con Escape y devuelve el foco al cerrar. */
export function useFocoAtrapado(caja: RefObject<HTMLElement | null>, abierto: boolean, alEscape: () => void) {
  const escape = useRef(alEscape);
  useEffect(() => {
    escape.current = alEscape;
  }, [alEscape]);
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const primero = caja.current?.querySelector<HTMLElement>('[data-foco-inicial]') ?? caja.current?.querySelector<HTMLElement>(ENFOCABLES);
    (primero ?? caja.current)?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        escape.current();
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
  }, [abierto, caja]);
}

/** Velo negro al 60 % con una caja modal propia encima. */
export function Modal({
  abierto,
  alEscape,
  etiqueta,
  etiquetadoPor,
  className,
  children,
}: {
  abierto: boolean;
  alEscape: () => void;
  etiqueta?: string;
  etiquetadoPor?: string;
  className: string;
  children: ReactNode;
}) {
  const caja = useRef<HTMLElement>(null);
  useFocoAtrapado(caja, abierto, alEscape);
  if (!abierto || typeof document === 'undefined') return null;
  return createPortal(
    <div className="cw-velo cw-f1-velo60 cl-app">
      <section
        ref={caja}
        className={className}
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        aria-labelledby={etiquetadoPor}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}

export interface OpcionMenu {
  id: string;
  texto: string;
}

/**
 * Menú contextual bajo un botón: filas de 40, flechas para moverse, Escape para cerrar.
 * Con `elegida` es de una sola elección (menuitemradio).
 */
export function MenuContextual({
  boton,
  etiqueta,
  opciones,
  elegida,
  alElegir,
  claseBoton,
  derecha,
}: {
  boton: ReactNode;
  etiqueta: string;
  opciones: OpcionMenu[];
  elegida?: string;
  alElegir: (id: string) => void;
  claseBoton?: string;
  derecha?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const items = () => Array.from(caja.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
    const inicial = items().find((el) => el.getAttribute('aria-checked') === 'true') ?? items()[0];
    inicial?.focus();
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      const lista = items();
      const i = lista.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        setAbierto(false);
        btn.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        lista[(i + 1) % lista.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        lista[(i - 1 + lista.length) % lista.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        lista[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        lista[lista.length - 1]?.focus();
      } else if (e.key === 'Tab') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  return (
    <div className="cw-f1-menu-ancla">
      <button
        ref={btn}
        type="button"
        className={claseBoton ?? 'cl-btn cl-btn--texto'}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((a) => !a)}
      >
        {boton}
      </button>
      {abierto && (
        <div ref={caja} id={id} className={`cw-menu cw-f1-menu${derecha ? ' cw-f1-menu--derecha' : ''}`} role="menu" aria-label={etiqueta}>
          {opciones.map((o) => (
            <button
              key={o.id}
              type="button"
              role={elegida !== undefined ? 'menuitemradio' : 'menuitem'}
              aria-checked={elegida !== undefined ? elegida === o.id : undefined}
              tabIndex={-1}
              onClick={() => {
                setAbierto(false);
                btn.current?.focus();
                alElegir(o.id);
              }}
            >
              <span>{o.texto}</span>
              {elegida === o.id && <Icono nombre="check" tam={20} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Compartir: usa el compartir nativo del navegador si existe; si no, el diálogo
 * «Compartir esta rifa» [pendiente de comp/] con el texto, el enlace y «Copiar enlace».
 */
export function useCompartir({ titulo, texto, ruta }: { titulo: string; texto: string; ruta: string }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const enlace = typeof window === 'undefined' ? ruta : `${window.location.origin}${ruta}`;
  const mostrado = enlace.replace(/^https?:\/\//, '');

  const compartir = async () => {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    if (nav?.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await nav.share({ title: titulo, text: texto, url: enlace });
        return;
      } catch {
        /* cancelado o no disponible: se muestra el diálogo */
      }
    }
    setCopiado(false);
    setAbierto(true);
  };

  const dialogo = (
    <Dialogo
      abierto={abierto}
      alCerrar={() => setAbierto(false)}
      titulo={titulo}
      pie={
        <button
          type="button"
          className="cl-btn cl-btn--principal"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(enlace);
            } catch {
              /* sin permiso de portapapeles: el enlace queda visible para copiarlo a mano */
            }
            setCopiado(true);
          }}
        >
          <Icono nombre="copiar" />
          Copiar enlace
        </button>
      }
    >
      <div className="cw-f1-col" style={{ gap: 16 }}>
        <p className="cl-cuerpo">{texto}</p>
        <p className="cl-dato cw-f1-enlace-compartir">{mostrado}</p>
        <p role="status" className="cl-pie cl-texto-verde">
          {copiado ? 'Enlace copiado' : ''}
        </p>
      </div>
    </Dialogo>
  );
  return { compartir, dialogo };
}
