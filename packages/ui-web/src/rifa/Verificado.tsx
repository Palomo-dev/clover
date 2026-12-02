import type { HTMLAttributes } from "react";
import { ETIQUETA_INSIGNIA } from "@clover/tokens/insignia";
import { cx } from "../utilidades/cx";
import { InsigniaVerificado } from "../base/InsigniaVerificado";

export interface VerificadoProps extends HTMLAttributes<HTMLSpanElement> {
  /** Texto visible: «Verificado» (por defecto) o «Rifador verificado». */
  etiqueta?: string;
  /** Solo la insignia (junto a un nombre): el texto queda como su nombre accesible («Rifador verificado» por defecto). */
  soloIcono?: boolean;
}

/**
 * Insignia de rifador verificado con su texto en Verde Texto (cl-verificado). La pone el sistema, nunca el usuario.
 * Desde el 01/12/2026 usa el sello ondulado (InsigniaVerificado) en vez del escudo del manual.
 */
export function Verificado({ etiqueta, soloIcono, className, ...resto }: VerificadoProps) {
  return (
    <span className={cx("cl-verificado", className)} {...resto}>
      {soloIcono ? (
        <InsigniaVerificado tamano={16} etiqueta={etiqueta ?? ETIQUETA_INSIGNIA} />
      ) : (
        <InsigniaVerificado tamano={16} decorativo />
      )}
      {!soloIcono && (etiqueta ?? "Verificado")}
    </span>
  );
}
