import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface BandaEnsayoProps extends HTMLAttributes<HTMLDivElement> {
  /** Texto después de la etiqueta «ENSAYO». */
  children?: ReactNode;
}

/** Banda fija del entorno de ensayo (cl-banda-ensayo): va arriba de todo y dice que ninguna compra es real. */
export function BandaEnsayo({ children = "Ninguna compra es real. Los pagos son de prueba.", className, ...resto }: BandaEnsayoProps) {
  return (
    <div className={cx("cl-banda-ensayo", className)} role="status" {...resto}>
      <b>ENSAYO</b>
      {children}
    </div>
  );
}
