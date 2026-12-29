import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { ModoVidrio } from "@clover/tokens";
import { cx } from "../utilidades/cx";

export interface VidrioProps extends HTMLAttributes<HTMLElement> {
  /** «oscuro» sobre foto o video; «claro» sobre superficies luminosas. */
  modo?: ModoVidrio;
  /** «pildora» y «circulo» para controles; «dock» para el dock de acción; «barra» para una cabecera fija. */
  forma?: "pildora" | "circulo" | "dock" | "barra";
  /** Elemento HTML. Por defecto div. */
  como?: ElementType;
  children?: ReactNode;
}

/**
 * Liquid Glass (cl-vidrio): la capa de navegación y control que flota sobre el contenido.
 * Una por zona, nunca vidrio sobre vidrio, y nunca para tarjetas, precios, números, formularios ni texto legal.
 * Pasa sola a sólido si el navegador no desenfoca o si la persona pidió menos transparencia o más contraste.
 */
export function Vidrio({ modo = "claro", forma = "pildora", como: Elemento = "div", className, children, ...resto }: VidrioProps) {
  return (
    <Elemento className={cx("cl-vidrio", `cl-vidrio--${modo}`, `cl-vidrio--${forma}`, className)} {...resto}>
      {children}
    </Elemento>
  );
}
