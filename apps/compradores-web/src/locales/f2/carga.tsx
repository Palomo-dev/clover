'use client';

/**
 * Zona para subir un archivo: se arrastra encima o se elige con el botón. Quien la usa decide qué hacer con él.
 * Estilos en `src/estilos/premio.css`.
 */
import { useId, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Cuadro } from './comunes';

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
  boton = 'Elegir un archivo',
  acepta = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
  multiple,
  alElegir,
  descrita,
  className,
}: {
  titulo: string;
  ayuda?: ReactNode;
  icono?: NombreIcono;
  /** Texto del botón. */
  boton?: string;
  acepta?: string;
  multiple?: boolean;
  alElegir: (archivos: File[]) => void;
  /** id del mensaje de error asociado. */
  descrita?: string;
  className?: string;
}) {
  const id = useId();
  const [encima, setEncima] = useState(false);
  return (
    <label
      htmlFor={id}
      className={['cw-carga', encima ? 'is-encima' : '', className ?? ''].filter(Boolean).join(' ')}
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
      <Cuadro icono={icono} />
      <strong>{titulo}</strong>
      {ayuda && <span className="cw-carga__ayuda">{ayuda}</span>}
      <span className="cl-btn cl-btn--secundario cl-btn--compacto" aria-hidden="true">
        {boton}
      </span>
      <input
        id={id}
        className="cl-oculto"
        type="file"
        accept={acepta}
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
