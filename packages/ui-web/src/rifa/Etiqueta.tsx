import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export type TonoEtiqueta = "activa" | "ganador" | "exito" | "pendiente" | "neutra" | "alerta" | "dato";

export interface EtiquetaProps extends HTMLAttributes<HTMLSpanElement> {
  /**
   * «activa» negra (En venta); «ganador» Trébol con texto negro (Ganador, Destacada);
   * «exito» Menta con texto Pino (Autorizada, Pagado); «pendiente» gris hundida; «neutra» con borde sutil;
   * «alerta» en alerta suave, siempre con ícono (Rechazado, Riesgo alto); «dato» para un código (Res. 0000 de 2026).
   */
  tono: TonoEtiqueta;
  /** Ícono de 16 px antes del texto. La de alerta trae el suyo si no pides otro. */
  icono?: NombreIcono;
  children: ReactNode;
}

/** Etiqueta de estado de 24 px en cápsula (cl-etiqueta). Dice el estado con palabra, no solo con color. */
export function Etiqueta({ tono, icono, className, children, ...resto }: EtiquetaProps) {
  const dibujo = icono ?? (tono === "alerta" ? "alerta" : undefined);
  return (
    <span className={cx("cl-etiqueta", `cl-etiqueta--${tono}`, className)} {...resto}>
      {dibujo && <Icono nombre={dibujo} tamano={16} />}
      <TextoApp>{children}</TextoApp>
    </span>
  );
}
