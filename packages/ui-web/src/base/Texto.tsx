import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export type NivelTexto =
  | "monumental"
  | "h1"
  | "h2"
  | "precio"
  | "cuerpo"
  | "cuerpo-fuerte"
  | "compacto"
  | "metadato"
  | "legal"
  | "dato"
  | "tecnico"
  | "rotulo"
  /** @deprecated usa «monumental». */
  | "display"
  /** @deprecated usa «h2». */
  | "h3"
  /** @deprecated usa «metadato» o «compacto». */
  | "pie";
/** «secundario» es el gris de metadatos; «verde», Verde Pino para subtítulos y datos. */
export type TonoTexto = "normal" | "secundario" | "verde" | "error";

export interface TextoProps extends HTMLAttributes<HTMLElement> {
  /** Nivel de la escala. «tecnico» (monoespaciada del sistema) solo para huellas y códigos largos. */
  nivel?: NivelTexto;
  /** Cifra en la familia de marca a este tamaño (precios, fechas, conteos). Nunca se parte. */
  mono?: boolean;
  /** «verde» es Verde Pino, nunca Verde Trébol. «error» solo en formularios. */
  tono?: TonoTexto;
  /** Elemento HTML. Por defecto h1/h2/h3 para esos niveles y p para el resto. */
  como?: ElementType;
  centrado?: boolean;
  balanceado?: boolean;
  children?: ReactNode;
}

const elementoPorNivel: Partial<Record<NivelTexto, ElementType>> = { h1: "h1", h2: "h2", h3: "h3" };
const claseTono: Record<TonoTexto, string | false> = {
  normal: false,
  secundario: "cl-texto-2",
  verde: "cl-texto-verde",
  error: "cl-texto-error",
};

/** Texto de la escala de Clover (cl-display … cl-rotulo, cl-mono). */
export function Texto({
  nivel = "cuerpo",
  mono = false,
  tono = "normal",
  como,
  centrado,
  balanceado,
  className,
  children,
  ...resto
}: TextoProps) {
  const Elemento = como ?? elementoPorNivel[nivel] ?? "p";
  const esDato = nivel === "dato" || nivel === "precio" || nivel === "monumental" || mono;
  return (
    <Elemento
      className={cx(
        `cl-${nivel}`,
        mono && nivel !== "dato" && nivel !== "rotulo" && "cl-mono",
        esDato && "cl-sin-partir",
        claseTono[tono],
        centrado && "cl-centrado",
        balanceado && "cl-balanceado",
        className,
      )}
      {...resto}
    >
      {children}
    </Elemento>
  );
}
