"use client";
import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { useListaPestanas } from "./useListaPestanas";

export interface OpcionSegmentado<C extends string = string> {
  clave: C;
  etiqueta: string;
}

export interface SegmentadoProps<C extends string = string> extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  opciones: readonly OpcionSegmentado<C>[];
  activa: C;
  alCambiar: (clave: C) => void;
  /** Nombre accesible: «Estado de las rifas». */
  etiqueta: string;
  /** id del panel de cada opción (aria-controls). */
  idPanel?: (clave: C) => string;
}

/** Control segmentado en píldora (cl-segmentado, role=tablist): «Activas | Pasadas». */
export function Segmentado<C extends string>({
  opciones,
  activa,
  alCambiar,
  etiqueta,
  idPanel,
  className,
  ...resto
}: SegmentadoProps<C>) {
  const { alTeclear, propsPestana } = useListaPestanas(
    opciones.map((o) => o.clave),
    activa,
    alCambiar,
  );
  return (
    <div className={cx("cl-segmentado", className)} role="tablist" aria-label={etiqueta} onKeyDown={alTeclear} {...resto}>
      {opciones.map((o, i) => (
        <button key={o.clave} {...propsPestana(o.clave, i)} aria-controls={idPanel?.(o.clave)}>
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}
