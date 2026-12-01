import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface ChipsProps extends HTMLAttributes<HTMLDivElement> {
  /** Nombre accesible del grupo: «Filtrar por categoría». */
  etiqueta?: string;
  /** Las sugerencias del chat usan cl-sugerencias (chips con borde discontinuo). */
  sugerencias?: boolean;
  children: ReactNode;
}

/** Fila desplazable de chips (cl-chips). */
export function Chips({ etiqueta, sugerencias, className, children, ...resto }: ChipsProps) {
  return (
    <div className={cx(sugerencias ? "cl-sugerencias" : "cl-chips", className)} role="group" aria-label={etiqueta} {...resto}>
      {children}
    </div>
  );
}
