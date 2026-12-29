import type { SVGAttributes } from "react";
import { HOJA_GIRO, hojasPatron } from "@clover/tokens/patron";
import { cx } from "../utilidades/cx";

export interface PatronGiroProps extends Omit<SVGAttributes<SVGSVGElement>, "children"> {
  /** Área del dibujo en px. El SVG llena su contenedor y recorta lo que sobra. */
  ancho?: number;
  alto?: number;
  /** Distancia entre hojas. */
  paso?: number;
  /** Radio de cada hoja. */
  radioHoja?: number;
}

/**
 * Patrón Giro: hojas del símbolo a baja densidad, del tono hundido del fondo, y una sola en Verde Trébol.
 * Es decorativo. Va detrás de un ícono o en un borde libre del bloque, nunca detrás de texto.
 */
export function PatronGiro({ ancho = 390, alto = 240, paso = 48, radioHoja = 10, className, ...resto }: PatronGiroProps) {
  const escala = radioHoja / 10;
  return (
    <svg
      className={cx("cl-patron", className)}
      viewBox={`0 0 ${ancho} ${alto}`}
      preserveAspectRatio="xMaxYMin slice"
      aria-hidden="true"
      focusable="false"
      {...resto}
    >
      {hojasPatron({ ancho, alto, paso }).map((h) => (
        <path
          key={`${h.x}-${h.y}`}
          d={HOJA_GIRO}
          transform={`translate(${h.x} ${h.y}) rotate(${h.giro}) scale(${escala})`}
          className={h.acento ? "cl-patron__acento" : undefined}
          fill={h.acento ? undefined : "currentColor"}
        />
      ))}
    </svg>
  );
}
