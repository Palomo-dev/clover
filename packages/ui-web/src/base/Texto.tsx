import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export type NivelTexto = "display" | "h1" | "h2" | "h3" | "cuerpo" | "cuerpo-fuerte" | "pie" | "dato" | "rotulo";
export type TonoTexto = "normal" | "secundario" | "verde" | "error";

export interface TextoProps extends HTMLAttributes<HTMLElement> {
  /** Estilo de la escala: 64, 40, 28, 20, 16 y 12 (14 solo en mono con «dato»). Por defecto «cuerpo». */
  nivel?: NivelTexto;
  /** Geist Mono a este tamaño (precios, fechas, conteos). Un dato en mono nunca se parte. */
  mono?: boolean;
  /** «verde» es Verde Texto (#00804A), nunca Verde Trébol. «error» solo en formularios. */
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
  const esDato = nivel === "dato" || mono;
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
