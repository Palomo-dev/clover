'use client';

/**
 * Marco sin menú, con los pasos arriba: el alta (4 pasos) y crear rifa (6 pasos).
 * Desde 1024, contenido y lateral al centro; en tableta y celular, una sola columna con el lateral al final.
 *
 *   <MarcoPasos pasos={PASOS_ALTA} actual={3} salida={<EnlaceSalida href="/inicio">Seguir después</EnlaceSalida>} lateral={…}>…</MarcoPasos>
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icono, Logo } from '@clover/ui-web';
import { Pie } from './navegacion';

export interface PasoMarco {
  nombre: string;
  /** Con ruta, un paso hecho se puede volver a abrir. */
  href?: string;
}

export const PASOS_ALTA: readonly PasoMarco[] = [{ nombre: 'Tus datos' }, { nombre: 'Código' }, { nombre: 'Identidad' }, { nombre: 'Cuenta' }];

export interface PropsMarcoPasos {
  pasos: readonly PasoMarco[];
  /** Paso actual, desde 1. */
  actual: number;
  /** El paso más avanzado al que se llegó: hasta ahí se puede volver. Por defecto, el actual. */
  alcanzado?: number;
  /** A la derecha: «Guardado 09:41». */
  nota?: ReactNode;
  /** A la derecha, de última: «Salir», «Guardar y salir». */
  salida?: ReactNode;
  /** Antes de cambiar de paso (guardar el borrador). Quien lo recibe navega. */
  alIr?: (paso: number) => void;
  /** A dónde lleva la firma. */
  inicio?: { href: string; etiqueta: string };
  /**
   * La cabecera de la app, solo en celular: el título, y debajo la barra con «Paso 1 de 3 · Tu cuenta». Sin `paso` no
   * hay barra. Con esto no se ve `salida`: lo que vaya a la derecha es `acciones`.
   */
  celular?: { titulo: string; paso?: { actual: number; total: number; nombre: string }; acciones?: ReactNode; cerrar?: boolean };
  /** Atrás, en la cabecera de celular. */
  atras?: { etiqueta: string; alPresionar: () => void };
  lateral?: ReactNode;
  etiquetaLateral?: string;
  /** Ancho de la columna principal: 640, 600 o completo. */
  ancho?: 'normal' | 'angosto' | 'lleno';
  /** Encima de todo: diálogos, avisos, paneles. */
  capas?: ReactNode;
  className?: string;
  sinPie?: boolean;
  children: ReactNode;
}

export function MarcoPasos({
  pasos,
  actual,
  alcanzado = actual,
  nota,
  salida,
  alIr,
  inicio = { href: '/inicio', etiqueta: 'Clover, ir a Inicio' },
  celular,
  atras,
  lateral,
  etiquetaLateral,
  ancho = 'normal',
  capas,
  className,
  sinPie,
  children,
}: PropsMarcoPasos) {
  const paso = pasos[actual - 1];
  const enBarra = celular ? celular.paso : { actual, total: pasos.length, nombre: paso?.nombre ?? '' };
  return (
    <div className={`rw-raiz rw-pasos-raiz${className ? ` ${className}` : ''}`}>
      <header className={`rw-pasos${pasos.length > 4 ? ' rw-pasos--largo' : ''}${celular ? ' rw-pasos--app' : ''}`}>
        <Link className="rw-pasos__firma" href={inicio.href} aria-label={inicio.etiqueta}>
          <Logo className="rw-pasos__larga" alto={46} alt="" />
          <Logo className="rw-pasos__corta" variante="simbolo_positivo_sinfondo" alto={40} alt="" />
        </Link>
        {atras ? (
          <button type="button" className="cl-btn-icono rw-pasos__atras" aria-label={atras.etiqueta} onClick={atras.alPresionar}>
            <Icono nombre={celular?.cerrar ? 'cerrar' : 'atras'} />
          </button>
        ) : null}
        {celular ? <p className="rw-pasos__titulo">{celular.titulo}</p> : null}
        <ol className="rw-pasos__lista" aria-label="Pasos">
          {pasos.map((p, i) => {
            const n = i + 1;
            const hecho = n < alcanzado && n !== actual;
            const dentro = (
              <>
                <i aria-hidden="true">{hecho ? <Icono nombre="check" tamano={16} /> : n}</i>
                <span className="rw-pasos__nombre">{p.nombre}</span>
                {hecho ? <span className="cl-solo-lector"> (hecho)</span> : null}
              </>
            );
            return (
              <li key={p.nombre} className={hecho ? 'is-hecho' : undefined} aria-current={n === actual ? 'step' : undefined}>
                {hecho && p.href ? (
                  <Link
                    href={p.href}
                    onClick={(e) => {
                      if (!alIr) return;
                      e.preventDefault();
                      alIr(n);
                    }}
                  >
                    {dentro}
                  </Link>
                ) : (
                  <span>{dentro}</span>
                )}
              </li>
            );
          })}
        </ol>
        {enBarra ? (
          <p className="rw-pasos__corto">
            <span>
              <span className="rw-pasos__palabra">Paso </span>
              {enBarra.actual} de {enBarra.total}
            </span>{' '}
            <b>{enBarra.nombre}</b>
          </p>
        ) : null}
        <div className="rw-pasos__lado">
          {nota ? (
            <span className="rw-pasos__nota" aria-live="polite">
              {nota}
            </span>
          ) : null}
          {salida}
        </div>
        {celular?.acciones ? <div className="rw-pasos__acciones">{celular.acciones}</div> : null}
        {enBarra ? (
          <span className="rw-pasos__avance" aria-hidden="true">
            {Array.from({ length: enBarra.total }, (_, i) => (
              <i key={i} className={i + 1 <= enBarra.actual ? 'is-hecho' : undefined} />
            ))}
          </span>
        ) : null}
      </header>
      <main id="contenido" className={`rw-pasos__cuerpo rw-pasos__cuerpo--${ancho}${lateral ? ' con-lateral' : ''}`}>
        <div className="rw-pasos__principal">{children}</div>
        {lateral ? (
          <aside className="rw-pasos__lateral" aria-label={etiquetaLateral}>
            {lateral}
          </aside>
        ) : null}
      </main>
      {sinPie ? null : <Pie sinAyuda />}
      {capas}
    </div>
  );
}

/** El enlace subrayado de arriba a la derecha: «Salir», «Seguir después». */
export function EnlaceSalida({ href, children, alPresionar }: { href?: string; children: ReactNode; alPresionar?: () => void }) {
  return href ? (
    <Link className="cl-btn cl-btn--texto rw-pasos__salida" href={href}>
      {children}
    </Link>
  ) : (
    <button type="button" className="cl-btn cl-btn--texto rw-pasos__salida" onClick={alPresionar}>
      {children}
    </button>
  );
}
