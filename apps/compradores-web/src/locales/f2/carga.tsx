'use client';

/**
 * Carga de archivo (comp/f2) en web: clic abre el selector del sistema y también se puede arrastrar
 * el archivo encima (la zona se marca con borde negro). El archivo se queda en el navegador: no se envía a ningún servicio.
 */
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icono } from '@/locales';

export const TIPOS_ACEPTADOS = ['application/pdf', 'image/jpeg', 'image/png'];
export const MAXIMO_BYTES = 10 * 1024 * 1024;

export function errorDeArchivo(f: Pick<File, 'size' | 'type' | 'name'>): 'peso' | 'formato' | null {
  const tipoOk = TIPOS_ACEPTADOS.includes(f.type) || /\.(pdf|jpe?g|png)$/i.test(f.name);
  if (!tipoOk) return 'formato';
  if (f.size > MAXIMO_BYTES) return 'peso';
  return null;
}

/** «1,2 MB» */
export function tamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function ZonaCarga({
  titulo,
  ayuda,
  icono = 'subir',
  multiple,
  alElegir,
  descrita,
  className,
  style,
}: {
  titulo: string;
  ayuda: ReactNode;
  icono?: string;
  multiple?: boolean;
  alElegir: (archivos: File[]) => void;
  /** id del mensaje de error asociado. */
  descrita?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  return (
    <label
      htmlFor={id}
      className={['cl-carga cw-f2-carga', encima ? 'is-encima' : '', className ?? ''].filter(Boolean).join(' ')}
      style={style}
      onDragOver={(e) => {
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        const lista = Array.from(e.dataTransfer.files);
        if (lista.length) alElegir(lista);
      }}
    >
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="cw-f2-carga__texto">
        <strong>{titulo}</strong>
        <span className="cw-f2-ayuda">{ayuda}</span>
      </span>
      <input
        ref={entrada}
        id={id}
        className="cl-oculto"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        multiple={multiple}
        aria-describedby={descrita}
        onChange={(e) => {
          const lista = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = '';
          if (lista.length) alElegir(lista);
        }}
      />
    </label>
  );
}
