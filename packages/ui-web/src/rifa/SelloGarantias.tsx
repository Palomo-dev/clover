import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface SelloGarantiasProps extends HTMLAttributes<HTMLSpanElement> {
  /** Cuántas garantías tiene la rifa, en mono: «5/5». Una rifa en venta tiene las cinco. */
  cuenta?: string;
  /** Con resolución, el sello dice «Autorizada · Res. 0000 de 2026». */
  resolucion?: string;
}

/** Sello compacto de garantías (cl-sello) para tarjeta, video y boleto. */
export function SelloGarantias({ cuenta = "5/5", resolucion, className, ...resto }: SelloGarantiasProps) {
  if (resolucion) {
    return (
      <span className={cx("cl-sello", className)} {...resto}>
        <Icono nombre="autorizacion" tamano={16} />
        Autorizada · <span className="cl-sello__cuenta">{resolucion}</span>
      </span>
    );
  }
  return (
    <span className={cx("cl-sello", className)} {...resto}>
      <Icono nombre="verificado" tamano={16} />
      Garantías <span className="cl-sello__cuenta">{cuenta}</span>
    </span>
  );
}
