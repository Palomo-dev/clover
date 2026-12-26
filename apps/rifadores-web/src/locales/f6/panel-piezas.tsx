'use client';

/** Piezas del panel de la rifa (R14) y del sello (TR3): la tarjeta de filas, la leyenda de colores y los textos de una venta. */
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, numeroBoleto, type Conversacion, type Venta } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono, TextoApp } from '@clover/ui-web';

/** Tarjeta blanca con una fila por cosa. */
export function ListaPanel({ children, etiqueta, className }: { children: ReactNode; etiqueta?: string; className?: string }) {
  return (
    <ul className={`rw-p-lista${className ? ` ${className}` : ''}`} {...(etiqueta ? { 'aria-label': etiqueta } : {})}>
      {children}
    </ul>
  );
}

/** Fila con su cuadro Menta: enlace con `href`, botón con `alElegir` o texto. `lado`, un botón a la derecha. */
export function FilaPanel({
  icono,
  titulo,
  apoyo,
  href,
  alElegir,
  elegida,
  lado,
}: {
  icono: NombreIcono;
  titulo: ReactNode;
  apoyo?: ReactNode;
  href?: string;
  alElegir?: () => void;
  /** Una entre varias: la elegida lleva el cuadro en Trébol. */
  elegida?: boolean;
  lado?: ReactNode;
}) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="rw-p-fila__texto">
        <b><TextoApp>{titulo}</TextoApp></b>
        {apoyo ? <small><TextoApp>{apoyo}</TextoApp></small> : null}
      </span>
      {href || alElegir ? <Icono nombre="adelante" tamano={20} /> : lado}
    </>
  );
  return (
    <li>
      {href ? (
        <Link className="rw-p-fila" href={href}>
          {dentro}
        </Link>
      ) : alElegir ? (
        <button type="button" className={`rw-p-fila${elegida ? ' is-elegida' : ''}`} {...(elegida === undefined ? {} : { 'aria-pressed': elegida })} onClick={alElegir}>
          {dentro}
        </button>
      ) : (
        <div className="rw-p-fila">{dentro}</div>
      )}
    </li>
  );
}

export type ClaveLeyenda = 'vendido' | 'reservado' | 'libre' | 'no-vendido' | 'ganador';

/** «Vendido 640», con el color de la celda. */
export function LeyendaNumeros({ filas }: { filas: readonly { clave: ClaveLeyenda; texto: string; cantidad: number }[] }) {
  return (
    <ul className="rw-p-leyenda" aria-label="Qué significa cada color">
      {filas.map((f) => (
        <li key={f.clave}>
          <i className={`is-${f.clave}`} aria-hidden="true" />
          {f.texto} {formatearCantidad(f.cantidad)}
        </li>
      ))}
    </ul>
  );
}

export function textoBoletos(n: number): string {
  return `${formatearCantidad(n)} ${n === 1 ? 'boleto' : 'boletos'}`;
}

/** «0427», «0313, 0314», «0427, 0428, 0431 y 3 más». */
export function numerosCortos(boletos: readonly number[], cifras: number, tope = 3): string {
  const orden = [...boletos].sort((a, b) => a - b).map((n) => numeroBoleto(n, cifras));
  if (orden.length <= tope + 1) return orden.join(', ');
  return `${orden.slice(0, tope).join(', ')} y ${orden.length - tope} más`;
}

/** «Hoy, 09:12» o «29/11/2026, 18:04». */
export function cuandoVenta(v: Pick<Venta, 'instante'>, hoy: string): string {
  return v.instante.slice(0, 10) === hoy ? `Hoy, ${formatearHora(v.instante)}` : `${formatearFecha(v.instante)}, ${formatearHora(v.instante)}`;
}

/** Con quién se habla: el chat de ese alias, si existe. */
export function chatDe(conversaciones: readonly Conversacion[], alias: string): string | null {
  const c = conversaciones.find((x) => x.tipo === 'comprador' && x.titulo === alias);
  return c ? `/mensajes/${encodeURIComponent(c.id)}` : null;
}

/** Baja un archivo hecho en el navegador. Devuelve si se pudo. */
export { guardarArchivo as bajarArchivo } from '@/datos/descargas';

/** Cada dato entero en su renglón: un NIT no se parte en el guion. */
export function sinPartir(detalle: string) {
  return detalle.split(' · ').map((parte, i) => (
    <Fragment key={parte}>
      {i > 0 ? ' · ' : ''}
      <span className="rw-p-entero">{parte}</span>
    </Fragment>
  ));
}
