import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface VerificadoProps extends HTMLAttributes<HTMLSpanElement> {
  /** Texto visible: «Verificado» (por defecto) o «Rifador verificado». */
  etiqueta?: string;
  /** Solo el ícono (junto a un nombre): el texto queda como nombre accesible del ícono. */
  soloIcono?: boolean;
}

/** Insignia de verificado en Verde Texto (cl-verificado). La pone el sistema, nunca el usuario. */
export function Verificado({ etiqueta = "Verificado", soloIcono, className, ...resto }: VerificadoProps) {
  return (
    <span className={cx("cl-verificado", className)} {...resto}>
      {soloIcono ? <Icono nombre="verificado" tamano={16} etiqueta={etiqueta} /> : <Icono nombre="verificado" tamano={16} />}
      {!soloIcono && etiqueta}
    </span>
  );
}
