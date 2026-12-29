'use client';

/**
 * Capas del flujo 1: el velo con foco atrapado del visor de fotos y video (que no lleva la cabecera del Diálogo común)
 * y el diálogo «Compartir».
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { fecha, pesos, type Rifa } from '@clover/datos-compradores';
import { Dialogo, Icono } from '@/locales';
import { FotoRifa } from '@/locales/kit';

const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Atrapa el foco en `caja`, cierra con Escape y devuelve el foco al cerrar. */
function useFocoAtrapado(caja: RefObject<HTMLElement | null>, abierto: boolean, alEscape: () => void) {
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
    <div className="cw-velo cl-app">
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

/**
 * Compartir (FichaCompartir): usa el compartir nativo en pantallas táctiles; si no, el diálogo con lo que se comparte,
 * el enlace para copiar y las salidas a WhatsApp, correo y Facebook.
 * `alCompartir` se llama solo cuando se completó: el nativo terminó o el enlace quedó copiado.
 */
export function useCompartir({ titulo, texto, ruta, tarjeta, alCompartir }: { titulo: string; texto: string; ruta: string; tarjeta?: ReactNode; alCompartir?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const enlace = typeof window === 'undefined' ? ruta : `${window.location.origin}${ruta}`;
  const mostrado = enlace.replace(/^https?:\/\//, '');

  const compartir = async () => {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    if (nav?.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await nav.share({ title: titulo, text: texto, url: enlace });
        alCompartir?.();
        return;
      } catch {
        /* cancelado o no disponible: se muestra el diálogo */
      }
    }
    setCopiado(false);
    setAbierto(true);
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
      if (!copiado) alCompartir?.();
    } catch {
      /* sin permiso de portapapeles: el enlace queda visible para copiarlo a mano */
    }
  };

  const salidas = [
    { nombre: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${texto} ${enlace}`)}` },
    { nombre: 'Correo', href: `mailto:?subject=${encodeURIComponent(titulo)}&body=${encodeURIComponent(`${texto}\n${enlace}`)}` },
    { nombre: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(enlace)}` },
  ];

  const dialogo = (
    <Dialogo abierto={abierto} alCerrar={() => setAbierto(false)} titulo={titulo} className="cw-enviar">
      {tarjeta ?? <p>{texto}</p>}
      <p className="cw-enviar__rotulo">Enlace</p>
      <div className="cw-enviar__enlace">
        <span>{mostrado}</span>
        <button type="button" className="cl-btn cl-btn--compacto" onClick={copiar}>
          <Icono nombre={copiado ? 'check' : 'copiar'} />
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <p role="status" className="cl-oculto">
        {copiado ? 'Enlace copiado' : ''}
      </p>
      <p className="cw-enviar__rotulo">También por</p>
      <div className="cw-enviar__salidas">
        {salidas.map((s) => (
          <a key={s.nombre} className="cl-btn cl-btn--secundario" href={s.href} target="_blank" rel="noreferrer">
            {s.nombre}
          </a>
        ))}
      </div>
    </Dialogo>
  );
  return { compartir, dialogo };
}

/** Lo que se comparte de una rifa: foto, nombre, precio y sorteo. */
export function TarjetaCompartir({ rifa }: { rifa: Rifa }) {
  return (
    <div className="cw-enviar__que">
      <span className="cw-mini">
        <FotoRifa rifa={rifa} />
      </span>
      <span>
        <b>{rifa.nombre}</b>
        <small>
          Boleto: {pesos(rifa.precioBoleto, rifa.moneda)} · Sortea el {fecha(rifa.fechaSorteo)}
        </small>
      </span>
    </div>
  );
}
