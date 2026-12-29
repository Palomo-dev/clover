import { color } from "@clover/tokens";
import type { SVGProps } from "react";
import {
  coloresInsignia,
  dibujoInsignia,
  ETIQUETA_INSIGNIA,
  type TamanoInsignia,
} from "@clover/tokens/insignia";
import { cx } from "../utilidades/cx";

export interface InsigniaVerificadoProps extends Omit<SVGProps<SVGSVGElement>, "children" | "fill" | "color"> {
  /** 16 junto a un nombre (por defecto), 18–24 en listas y cabeceras, 40 en el perfil. */
  tamano?: TamanoInsignia;
  /** Nombre accesible cuando va sola. Por defecto «Rifador verificado». */
  etiqueta?: string;
  /** «pino» sobre un fondo Menta, donde el Trébol no resalta. Por defecto «trebol». */
  tono?: "trebol" | "pino";
  /** Decorativa cuando al lado ya dice «Rifador verificado». */
  decorativo?: boolean;
}

/**
 * Insignia de rifador verificado: sello ondulado en Verde Trébol con el chulo en tinta.
 * Colores fijos (no hereda currentColor): se ve igual sobre papel, gris y negativo.
 * Reemplaza al escudo del manual por decisión del usuario del 01/12/2026.
 */
export function InsigniaVerificado({
  tamano = 16,
  etiqueta = ETIQUETA_INSIGNIA,
  decorativo = false,
  tono = "trebol",
  className,
  ...resto
}: InsigniaVerificadoProps) {
  const d = dibujoInsignia(tamano);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={d.viewBox}
      width={tamano}
      height={tamano}
      className={cx("cl-insignia-verificado", className)}
      focusable="false"
      {...(decorativo ? { "aria-hidden": true } : { role: "img", "aria-label": etiqueta })}
      {...resto}
    >
      <path fill={tono === "pino" ? color.sobreEnergia : coloresInsignia.silueta} d={d.silueta} />
      <path
        d={d.chulo}
        fill="none"
        stroke={tono === "pino" ? color.energia : coloresInsignia.chulo}
        strokeWidth={d.grosorChulo}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
