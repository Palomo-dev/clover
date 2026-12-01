import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface LineaResponsableProps extends HTMLAttributes<HTMLParagraphElement> {
  children?: ReactNode;
}

export const TEXTO_RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

/** Línea obligatoria de juego responsable (cl-responsable), en toda pantalla donde se compra. */
export function LineaResponsable({ children = TEXTO_RESPONSABLE, className, ...resto }: LineaResponsableProps) {
  return (
    <p className={cx("cl-responsable", className)} {...resto}>
      {children}
    </p>
  );
}
