import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export type TonoEtiqueta = "activa" | "ganador" | "exito" | "pendiente" | "neutra" | "alerta" | "dato";

export interface EtiquetaProps extends HTMLAttributes<HTMLSpanElement> {
  /**
   * «activa» negra (En venta); «ganador» verde con texto negro (Ganador, Destacada);
   * «exito» Verde Texto (Autorizada, Pagado); «pendiente» gris; «neutra» con borde;
   * «alerta» negra con borde (Rechazado, Riesgo alto: nunca roja); «dato» en mono (Res. 0000 de 2026).
   */
  tono: TonoEtiqueta;
  /** Ícono de 16 px antes del texto. */
  icono?: NombreIcono;
  children: ReactNode;
}

/** Etiqueta de estado de 24 px con esquina ganadora (cl-etiqueta). Dice el estado con palabra, no solo con color. */
export function Etiqueta({ tono, icono, className, children, ...resto }: EtiquetaProps) {
  return (
    <span className={cx("cl-etiqueta", `cl-etiqueta--${tono}`, className)} {...resto}>
      {icono && <Icono nombre={icono} tamano={16} />}
      {children}
    </span>
  );
}
