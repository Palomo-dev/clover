'use client';

/**
 * Flujo 7 · piezas compartidas: marcas de inteligencia artificial, lista de chequeo,
 * diálogo antes/después, aviso breve, marco de video 9:16, etiqueta de estado de video
 * y la guarda de «salir sin guardar».
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { EstadoVideo } from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

// ---------------------------------------------------------------- Aviso breve

export interface DatosAviso {
  texto: string;
  deshacer?: () => void;
  /** Sin ícono de éxito (avisos neutros). */
  neutro?: boolean;
  /** No se va solo (el aviso con que abre una mesa de revisión, `?estado=`). */
  fijo?: boolean;
}

/** Aviso breve (cl-toast) con «Deshacer» opcional; se va solo a los 6 s. */
export function AvisoBreve({ aviso, alCerrar, estilo }: { aviso: DatosAviso | null; alCerrar: () => void; estilo?: CSSProperties }) {
  useEffect(() => {
    if (!aviso || aviso.fijo) return;
    const t = setTimeout(alCerrar, 6000);
    return () => clearTimeout(t);
  }, [aviso, alCerrar]);
  return (
    <div aria-live="polite" className="r7-aviso-vivo">
      {aviso ? (
        <div className="cl-toast w7-toast" role="status" style={estilo}>
          {aviso.neutro ? null : <Icono nombre="check-circulo" />}
          <span>{aviso.texto}</span>
          {aviso.deshacer ? (
            <button className="cl-btn cl-btn--texto w7-toast__accion" type="button" onClick={aviso.deshacer}>
              Deshacer
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- Video 9:16

const ETIQUETA_VIDEO: Record<EstadoVideo, { clase: string; icono: string }> = {
  'En revisión': { clase: 'cl-etiqueta--pendiente', icono: 'reloj' },
  // CAMBIOS 30/11/2026 (R21): «Publicado» en Verde Texto, sin fondo (cl-etiqueta--exito).
  Publicado: { clase: 'cl-etiqueta--exito', icono: 'check' },
  Rechazado: { clase: 'cl-etiqueta--alerta', icono: 'error-circulo' },
  Retirado: { clase: 'w7-retirado', icono: 'ojo-tachado' },
};

/** Etiqueta de estado de video: ícono propio, palabra y tratamiento distinto (sin depender del color). */
export function EtiquetaVideo({ estado }: { estado: EstadoVideo }) {
  const e = ETIQUETA_VIDEO[estado];
  return (
    <span className={`cl-etiqueta ${e.clase}`}>
      <Icono nombre={e.icono} tamano={16} />
      {estado}
    </span>
  );
}

// ---------------------------------------------------------------- Menú «más opciones»

export function MenuMas({ etiqueta, opciones }: { etiqueta: string; opciones: { texto: string; alElegir: () => void }[] }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  return (
    <div className="r7-menu" ref={ref}>
      <button className="cl-btn-icono" type="button" aria-label={etiqueta} aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        <Icono nombre="mas-opciones" />
      </button>
      {abierto ? (
        <ul className="r7-menu__lista" role="menu">
          {opciones.map((o) => (
            <li key={o.texto} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAbierto(false);
                  o.alElegir();
                }}
              >
                {o.texto}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- Salir sin guardar

/**
 * Con cambios sin guardar, un clic en un enlace interno (menú, migas) se detiene y abre el diálogo.
 * Cerrar la pestaña o recargar usa el aviso del navegador.
 */
export function useSalirSinGuardar(conCambios: boolean) {
  const router = useRouter();
  const [destino, setDestino] = useState<string | null>(null);
  useEffect(() => {
    if (!conCambios) return;
    const clic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement)) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setDestino(url.pathname + url.search);
    };
    const antes = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    document.addEventListener('click', clic, true);
    window.addEventListener('beforeunload', antes);
    return () => {
      document.removeEventListener('click', clic, true);
      window.removeEventListener('beforeunload', antes);
    };
  }, [conCambios]);
  return {
    destino,
    /** Pide salir hacia una ruta (para botones como «Cancelar»). */
    pedir: (ruta: string) => (conCambios ? setDestino(ruta) : router.push(ruta)),
    quedarse: () => setDestino(null),
    salir: () => {
      const d = destino;
      setDestino(null);
      if (d) router.push(d);
    },
  };
}

