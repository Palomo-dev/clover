import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface NegativoProps extends HTMLAttributes<HTMLElement> {
  /** Elemento HTML. Por defecto div. */
  como?: ElementType;
  children?: ReactNode;
}

/** Contenedor en negativo (cl-negativo): blanco sobre negro; el verde de texto pasa a Verde Trébol. */
export function Negativo({ como: Elemento = "div", className, children, ...resto }: NegativoProps) {
  return (
    <Elemento className={cx("cl-negativo", className)} {...resto}>
      {children}
    </Elemento>
  );
}
