import type { HTMLAttributes, ReactNode } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

export interface CifraProps extends HTMLAttributes<HTMLDivElement> {
  /** El número, ya formateado y sin abreviar: «$ 51.200.000», «159». */
  valor: string;
  /** Qué es: «Pendientes», «Ventas de la semana». */
  etiqueta: string;
  /** Línea de contexto en mono: «en 11 colas», «Lotería de Medellín · 23:00». */
  detalle?: ReactNode;
  /** Variación ya formateada: «+12 % frente a la semana pasada». */
  cambio?: string;
  /** El cambio es bueno: va en Verde Texto con flecha arriba. Si no, en gris. */
  cambioBueno?: boolean;
}

/** Cifra del tablero (cl-cifra): valor en Geist Mono 28 y su nombre. */
export function Cifra({ valor, etiqueta, detalle, cambio, cambioBueno = false, className, ...resto }: CifraProps) {
  return (
    <div className={cx("cl-cifra", className)} {...resto}>
      <span className="cl-cifra__valor">{valor}</span>
      <span className="cl-cifra__nombre">{etiqueta}</span>
      {detalle && <span className="cl-pie cl-mono cl-texto-2 cl-cifra__detalle">{detalle}</span>}
      {cambio && (
        <span className={cx("cl-cifra__cambio", cambioBueno ? "cl-texto-verde" : "cl-texto-2")}>
          {cambioBueno && <Icono nombre="arriba" tamano={16} />}
          {cambio}
        </span>
      )}
    </div>
  );
}
