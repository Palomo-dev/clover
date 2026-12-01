import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface CuentaProps extends HTMLAttributes<HTMLSpanElement> {
  /** Tiempo ya formateado, en mono: «09:42». */
  children: ReactNode;
  /** Ícono de 16 antes del tiempo (por ejemplo, «reloj»). */
  icono?: NombreIcono;
  /** 40 px (cl-cuenta--grande). */
  grande?: boolean;
}

/** Cuenta regresiva de la reserva o del sorteo (cl-cuenta), en mono con cifras tabulares. */
export function Cuenta({ children, icono, grande, className, ...resto }: CuentaProps) {
  return (
    <span className={cx("cl-cuenta", grande && "cl-cuenta--grande", className)} {...resto}>
      {icono && <Icono nombre={icono} tamano={16} />}
      {children}
    </span>
  );
}
