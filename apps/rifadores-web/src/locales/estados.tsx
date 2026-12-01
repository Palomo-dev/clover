'use client';

/** Estados comunes de carga, error y vacío (sin rojo: el rojo es solo para errores de campos). */
import type { ReactNode } from 'react';
import { Icono } from './icono';

export function Cargando({ texto = 'Cargando…', filas = 4 }: { texto?: string; filas?: number }) {
  return (
    <div className="r-cargando" role="status" aria-live="polite">
      <span className="cl-oculto">{texto}</span>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="cl-esqueleto" style={{ height: 56, marginBottom: 12, borderRadius: 12, background: 'var(--cl-color-neutro-100)' }} />
      ))}
    </div>
  );
}

export function ErrorCarga({ titulo = 'No pudimos cargar la información.', texto = 'Revisa tu conexión e inténtalo de nuevo.', reintentar }: { titulo?: string; texto?: string; reintentar?: () => void }) {
  return (
    <div className="r-estado" role="alert">
      <Icono nombre="alerta" tamano={32} />
      <p className="cl-h3">{titulo}</p>
      <p className="cl-texto-2">{texto}</p>
      {reintentar ? (
        <button className="cl-btn cl-btn--secundario" type="button" onClick={reintentar}>
          Reintentar
        </button>
      ) : null}
    </div>
  );
}

export function Vacio({ icono, titulo, texto, children }: { icono: string; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="r-estado">
      <Icono nombre={icono} tamano={32} />
      <p className="cl-h3">{titulo}</p>
      {texto ? <p className="cl-texto-2">{texto}</p> : null}
      {children}
    </div>
  );
}
