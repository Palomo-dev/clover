'use client';

/**
 * Piezas comunes de la transparencia del sorteo (mesas TC1–TC5 de `diseno/sorteo/`):
 * - `IconoS`: los íconos nuevos del diseño (`public/s-iconos.svg`, copia sin tocar de `diseno/sorteo/s-iconos.svg`).
 * - `useEstadoRevision`: el parámetro de revisión `?estado=…`, que pasa `opciones.simular` al repositorio. Solo sirve
 *   para revisar las mesas: la API decide su propio estado y lo ignora.
 * - `EnlaceDato`: enlaces de la prueba (bloque, .ots, explorador, grabación, redes). Los de ensayo que no existen
 *   en `public/ejemplo/` no abren una página rota: avisan que se activan con el sistema real.
 * - `PasosTransparencia`: la línea de pasos del diseño (`cl-pasos`), con los pasos del repositorio.
 */
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { fechaHora, horaConSegundos, type PasoTransparencia } from '@clover/datos-compradores';
import { Icono } from '@/locales';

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

/** Archivos de ensayo que sí existen en `public/ejemplo/`. */
const DISPONIBLES = new Set(['/ejemplo/boleto-0427.pdf', '/ejemplo/boleto-0472.pdf']);

/** «En el ensayo…»: lo que dice un enlace de ensayo que todavía no lleva a ninguna parte. [pendiente de comp/] */
export const TEXTO_ENLACE_ENSAYO = 'Es un dato de ensayo: este enlace se activa cuando el sistema real esté conectado.';

/** ¿El enlace se puede abrir? Los `/ejemplo/…` solo si el archivo existe. */
export function enlaceAbrible(url: string | undefined): url is string {
  if (!url) return false;
  return !url.startsWith('/ejemplo/') || DISPONIBLES.has(url);
}

/**
 * Botón-enlace de un dato público. Externo → pestaña nueva; archivo → descarga; de ensayo sin destino → `alEnsayo`.
 * Sin URL no se pinta (salvo `siempre`, que lo deja como botón con el aviso de ensayo).
 */
export function EnlaceDato({
  url,
  className,
  children,
  descarga,
  alEnsayo,
  siempre,
}: {
  url?: string;
  className: string;
  children: ReactNode;
  descarga?: boolean;
  alEnsayo: (texto: string) => void;
  siempre?: boolean;
}) {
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
    <button type="button" className={className} onClick={() => alEnsayo(TEXTO_ENLACE_ENSAYO)}>
      {children}
    </button>
  );
}

/** Texto de la fecha de un paso: «30/11/2026 · 21:46», con segundos si se piden (el número se pide a las 20:00:00). */
export function fechaPaso(paso: PasoTransparencia, conSegundos?: boolean): string {
  if (!paso.en) return '';
  return conSegundos ? `${fechaHora(paso.en).split(' · ')[0]} · ${horaConSegundos(paso.en)}` : fechaHora(paso.en);
}

/**
 * Pasos del diseño (`cl-pasos`): hecho = chulo, en curso = número resaltado, pendiente = número gris.
 * `linea(paso)` arma la línea de abajo (fecha y detalle, o texto).
 */
export function PasosTransparencia({
  pasos,
  linea,
  etiqueta,
}: {
  pasos: PasoTransparencia[];
  /** Línea de apoyo; por defecto, «fecha · detalle» o el detalle. */
  linea?: (paso: PasoTransparencia) => { texto: string; tipo: 'fecha' | 'texto' } | null;
  etiqueta?: string;
}) {
  const lineaDe =
    linea ??
    ((p: PasoTransparencia) => {
      const partes = [p.en && p.estado !== 'pendiente' ? fechaHora(p.en) : '', p.detalle ?? ''].filter(Boolean);
      if (!partes.length) return null;
      return { texto: partes.join(' · '), tipo: p.estado === 'hecho' || p.en ? 'fecha' : 'texto' };
    });
  return (
    <ol className="cl-pasos" aria-label={etiqueta}>
      {pasos.map((p, i) => {
        const l = lineaDe(p);
        const clase = p.estado === 'hecho' ? 'is-hecho' : p.estado === 'en_curso' ? 'is-actual' : 'is-pendiente';
        return (
          <li key={`${i}-${p.titulo}`} className={`cl-paso ${clase}`} aria-current={p.estado === 'en_curso' ? 'step' : undefined}>
            <span className="cl-paso__marca" aria-hidden="true">
              {p.estado === 'hecho' ? <Icono nombre="check" tam={16} /> : i + 1}
            </span>
            <div>
              <p className="cl-paso__titulo">
                {p.titulo}
                <span className="cl-oculto">{p.estado === 'hecho' ? ', hecho' : p.estado === 'en_curso' ? ', en curso' : ', pendiente'}</span>
              </p>
              {l && <p className={l.tipo === 'fecha' ? 'cl-paso__fecha' : 'cl-paso__texto'}>{l.texto}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
