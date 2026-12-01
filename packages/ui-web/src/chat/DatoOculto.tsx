import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface DatoOcultoProps extends HTMLAttributes<HTMLSpanElement> {
  /** Por defecto «número oculto». */
  children?: ReactNode;
}

/** Teléfono o enlace de pago bloqueado dentro de un mensaje (cl-dato-oculto). */
export function DatoOculto({ children = "número oculto", className, ...resto }: DatoOcultoProps) {
  return (
    <span className={cx("cl-dato-oculto", className)} {...resto}>
      {children}
    </span>
  );
}
