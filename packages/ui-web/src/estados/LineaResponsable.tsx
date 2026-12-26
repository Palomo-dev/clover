import type { HTMLAttributes, ReactNode } from "react";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";

export interface LineaResponsableProps extends HTMLAttributes<HTMLParagraphElement> {
  /** Por defecto «centro». */
  alineacion?: "centro" | "izquierda";
  children?: ReactNode;
}

/** Con espacio duro antes de cada «·»: si la línea se parte, el punto se queda arriba. */
export const TEXTO_RESPONSABLE = "Juega con responsabilidad\u00A0· +18\u00A0· Aplican condiciones";

/** Línea obligatoria de juego responsable (cl-responsable), en toda pantalla donde se compra. */
export function LineaResponsable({ children = TEXTO_RESPONSABLE, alineacion = "centro", className, ...resto }: LineaResponsableProps) {
  return (
    <p className={cx("cl-responsable", alineacion === "izquierda" && "cl-responsable--izquierda", className)} {...resto}>
      <TextoApp>{children}</TextoApp>
    </p>
  );
}
