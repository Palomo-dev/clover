'use client';

/**
 * Piezas comunes de la transparencia del sorteo (mesas TC1–TC5 de `diseno/sorteo/`):
 * - `IconoS`: los íconos nuevos del diseño (`public/s-iconos.svg`, copia sin tocar de `diseno/sorteo/s-iconos.svg`).
 * - `useEstadoRevision`: el parámetro de revisión `?estado=…`, que pasa `opciones.simular` al repositorio. Solo sirve
 *   para revisar las mesas: la API decide su propio estado y lo ignora.
 * - `EnlaceDato`: enlaces de la prueba (bloque, .ots, explorador, grabación, redes). Los que no existen
 *   en `public/ejemplo/` no abren una página rota: avisan que todavía no están disponibles.
 */
import { EnlaceDocumento, rutaDeApi } from '@/datos/documentos';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

export type NombreIconoS = 'en-vivo' | 'huella' | 'bloque' | 'cadena' | 'senal' | 'contrato';

/** Ícono del sprite de transparencia (`s-i-…`). Decorativo. */
export function IconoS({ nombre, tam, className }: { nombre: NombreIconoS; tam?: 16 | 20 | 32 | 48; className?: string }) {
  const clases = ['cl-icono', tam ? `cl-icono--${tam}` : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <svg className={clases} aria-hidden="true">
      <use href={`/s-iconos.svg#s-i-${nombre}`} />
    </svg>
  );
}

/** `?estado=…` si es uno de los válidos (revisión de mesas); si no, `undefined`. */
export function useEstadoRevision<T extends string>(validos: readonly T[]): T | undefined {
  const params = useSearchParams();
  const valor = params.get('estado');
  return valor !== null && (validos as readonly string[]).includes(valor) ? (valor as T) : undefined;
}

/**
 * Boleto de ejemplo cuyo sello se muestra en revisión (`?estado=`) cuando el boleto real todavía no tiene sello
 * (en modo API el backend aún no publica `GET /boletos/{id}/sello`). Es el 0427 de las mesas TC1.
 */
export const BOLETO_MUESTRA_SELLO = 'b-0427';

/** Los archivos que existen en `public/ejemplo/`. */
const DISPONIBLES = new Set(
  [
    'acta-entrega',
    'acta-sorteo',
    'autorizaciones',
    'boleto-0427',
    'boleto-0472',
    'declaracion-jurada',
    'derechos',
    'factura',
    'poliza',
    'resolucion',
    'terminos',
    'tratamiento-de-datos',
  ].map((n) => `/ejemplo/${n}.pdf`),
);

/** Lo que dice un enlace que todavía no lleva a ninguna parte (la prueba .ots y las redes de los datos de ejemplo). */
export const TEXTO_NO_DISPONIBLE = 'Este enlace todavía no está disponible.';

/** ¿El enlace se puede abrir? Los `/ejemplo/…` solo si el archivo existe. */
export function enlaceAbrible(url: string | undefined): url is string {
  if (!url) return false;
  return !url.startsWith('/ejemplo/') || DISPONIBLES.has(url);
}

/**
 * Botón-enlace de un dato público. Externo → pestaña nueva; archivo → descarga; sin destino → `alNoDisponible`.
 * Sin URL no se pinta (salvo `siempre`, que lo deja como botón con el aviso).
 */
export function EnlaceDato({
  url,
  className,
  children,
  descarga,
  alNoDisponible,
  siempre,
}: {
  url?: string;
  className: string;
  children: ReactNode;
  descarga?: boolean;
  alNoDisponible: (texto: string) => void;
  siempre?: boolean;
}) {
  // Los archivos de la API (el boleto en PDF, la prueba) exigen sesión: se bajan con el repositorio.
  const deApi = descarga && url ? rutaDeApi(url) : null;
  if (deApi) {
    return (
      <EnlaceDocumento className={className} ejemplo="" api={deApi}>
        {children}
      </EnlaceDocumento>
    );
  }
  if (enlaceAbrible(url)) {
    const externo = /^https?:/.test(url);
    return (
      <a className={className} href={url} {...(descarga ? { download: '' } : {})} {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
        {externo && <span className="cl-oculto"> (se abre en otra pestaña)</span>}
      </a>
    );
  }
  if (!url && !siempre) return null;
  return (
    <button type="button" className={className} onClick={() => alNoDisponible(TEXTO_NO_DISPONIBLE)}>
      {children}
    </button>
  );
}
