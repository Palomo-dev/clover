import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface ListaProps extends HTMLAttributes<HTMLDivElement> {
  /** Quita el separador de la última fila. */
  sinLineaFinal?: boolean;
  /** ElementoLista. */
  children: ReactNode;
}

/** Lista de filas de 60 px sin cajas, con un separador sutil que empieza en el texto (cl-lista). */
export function Lista({ sinLineaFinal, className, children, ...resto }: ListaProps) {
  return (
    <div className={cx("cl-lista", sinLineaFinal && "cl-lista--sin-final", className)} {...resto}>
      {children}
    </div>
  );
}
