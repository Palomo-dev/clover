import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { TonoBloque } from "@clover/tokens";
import { cx } from "../utilidades/cx";
import { PatronGiro } from "./PatronGiro";

export interface BloqueProps extends HTMLAttributes<HTMLElement> {
  /** Trébol y negro en Clover; Menta y Pino en Rifadores; Pino en el panel. */
  tono: TonoBloque;
  /** Patrón Giro de textura. Úsalo solo si el texto no queda encima de las hojas. */
  patron?: boolean;
  /** De borde a borde de la pantalla: sin esquinas. */
  aSangre?: boolean;
  /** Elemento HTML. Por defecto section. */
  como?: ElementType;
  children?: ReactNode;
}

/**
 * Bloque protagonista (cl-bloque): color pleno con lo más importante de la pantalla. Uno por pantalla.
 * Todo lo de adentro cambia de color solo, porque el bloque redefine los papeles.
 */
export function Bloque({ tono, patron, aSangre, como: Elemento = "section", className, children, ...resto }: BloqueProps) {
  return (
    <Elemento className={cx("cl-bloque", `cl-bloque--${tono}`, aSangre && "cl-bloque--a-sangre", className)} {...resto}>
      {patron && (
        <div className="cl-bloque__patron">
          <PatronGiro />
        </div>
      )}
      {children}
    </Elemento>
  );
}
