'use client';

/** Las capturas que van con un caso de Soporte: hasta tres, revisadas antes de subirlas. */
import { useCallback, useRef, useState } from 'react';
import { MAX_ADJUNTOS_CASO } from '@clover/datos-rifadores';
import { Icono } from '@clover/ui-web';
import { errorArchivo } from '@/locales/f7m/comun';
import { pesoArchivo } from './datos';

export interface Capturas {
  archivos: File[];
  quedan: number;
  error: string | null;
  elegir: () => void;
  recibir: (f: File | undefined) => void;
  quitar: (i: number) => void;
  vaciar: () => void;
  ponerEntrada: (el: HTMLInputElement | null) => void;
}

export function useCapturas(): Capturas {
  const entrada = useRef<HTMLInputElement>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const ponerEntrada = useCallback((el: HTMLInputElement | null) => void (entrada.current = el), []);
  const elegir = useCallback(() => entrada.current?.click(), []);
  const recibir = (f: File | undefined) => {
    if (!f) return;
    const mal = errorArchivo('adjunto_reclamo', f);
    setError(mal);
    if (!mal) setArchivos((a) => [...a, f].slice(0, MAX_ADJUNTOS_CASO));
  };
  return { archivos, quedan: MAX_ADJUNTOS_CASO - archivos.length, error, elegir, recibir, quitar: (i) => setArchivos((a) => a.filter((_, j) => j !== i)), vaciar: () => setArchivos([]), ponerEntrada };
}

export function ListaCapturas({ de }: { de: Capturas }) {
  const { ponerEntrada, recibir, archivos, error, quitar } = de;
  return (
    <>
      <input
        ref={ponerEntrada}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        hidden
        aria-label="Elegir una captura"
        onChange={(e) => {
          recibir(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {archivos.map((a, i) => (
        <div key={`${a.name}-${i}`} className="rw-tarjeta rw-his-archivo">
          <span className="cl-icono-caja">
            <Icono nombre="imagen" />
          </span>
          <p aria-live="polite">
            <b>{a.name}</b>
            <small>{pesoArchivo(a.size)}</small>
          </p>
          <button type="button" className="cl-enlace" aria-label={`Quitar ${a.name}`} onClick={() => quitar(i)}>
            Quitar
          </button>
        </div>
      ))}
      {error ? (
        <p className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      ) : null}
    </>
  );
}
