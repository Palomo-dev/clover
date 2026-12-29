import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { anchoEnEm } from "@clover/tokens";
import { cx } from "../utilidades/cx";

export interface CifraMonumentalProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Cifra completa y ya formateada: «0427», «$ 32.000.000». Nunca abreviada. */
  valor: string;
  /** Qué es la cifra: «Tu número», «Recaudo del mes». Va encima, en metadato. */
  etiqueta?: string;
  /** Línea de apoyo debajo. */
  detalle?: ReactNode;
  /** «numero» y «monumental» llegan a 56 (72 en escritorio); «precio», a 28 (40). */
  tamano?: "monumental" | "numero" | "precio";
  /** `verde`: Pino (Menta sobre oscuro), para lo que viene o se está armando. */
  tono?: "normal" | "verde";
}

/** Los mismos espaciados de `base.css`. */
const TRACKING = { monumental: -0.045, precio: -0.03, numero: 0 } as const;

/** Cifra que llena el ancho disponible sin partirse ni salirse (cl-cifra-monumental). */
export function CifraMonumental({ valor, etiqueta, detalle, tamano = "monumental", tono = "normal", className, style, ...resto }: CifraMonumentalProps) {
  return (
    <div
      className={cx("cl-cifra-monumental", tamano !== "monumental" && `cl-cifra-monumental--${tamano}`, className)}
      style={{ "--cl-ancho-em": Math.round(anchoEnEm(valor, TRACKING[tamano]) * 100) / 100, ...style } as CSSProperties}
      {...resto}
    >
      {etiqueta && <span className="cl-metadato cl-texto-secundario">{etiqueta}</span>}
      <span className={cx("cl-cifra-monumental__valor", tono === "verde" && "cl-texto-secundario")}>{valor}</span>
      {detalle && <span className="cl-compacto cl-texto-secundario">{detalle}</span>}
    </div>
  );
}
