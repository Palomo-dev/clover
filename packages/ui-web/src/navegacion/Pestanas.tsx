"use client";
import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { useListaPestanas } from "./useListaPestanas";

export interface PestanaDato<C extends string = string> {
  clave: C;
  etiqueta: string;
  /** Conteo junto a la etiqueta. */
  cuenta?: number;
}

export interface PestanasProps<C extends string = string> extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  pestanas: readonly PestanaDato<C>[];
  activa: C;
  alCambiar: (clave: C) => void;
  /** Nombre accesible del grupo de pestañas. */
  etiqueta?: string;
  /** id del panel de cada pestaña (aria-controls). */
  idPanel?: (clave: C) => string;
}

/** Pestañas subrayadas (cl-pestanas, role=tablist). La activa va en negro con subrayado Trébol. */
export function Pestanas<C extends string>({
  pestanas,
  activa,
  alCambiar,
  etiqueta,
  idPanel,
  className,
  ...resto
}: PestanasProps<C>) {
  const { alTeclear, propsPestana } = useListaPestanas(
    pestanas.map((p) => p.clave),
    activa,
    alCambiar,
  );
  return (
    <div className={cx("cl-pestanas", className)} role="tablist" aria-label={etiqueta} onKeyDown={alTeclear} {...resto}>
      {pestanas.map((p, i) => (
        <button key={p.clave} {...propsPestana(p.clave, i)} aria-controls={idPanel?.(p.clave)}>
          {p.etiqueta}
          {p.cuenta !== undefined && <span className="cl-pestanas__cuenta">{formatearEntero(p.cuenta)}</span>}
        </button>
      ))}
    </div>
  );
}
