import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface CuentaProps extends HTMLAttributes<HTMLSpanElement> {
  /** Tiempo ya formateado: «09:42». */
  children: ReactNode;
  /** Ícono de 16 antes del tiempo. Por defecto «reloj». */
  icono?: NombreIcono;
  /** Versión grande, de 36 px (cl-cuenta--grande). */
  grande?: boolean;
}

/** Cuenta regresiva (cl-cuenta): cápsula de Reserva con texto negro y reloj. Es el único amarillo del sistema. */
export function Cuenta({ children, icono = "reloj", grande, className, ...resto }: CuentaProps) {
  return (
    <span className={cx("cl-cuenta", grande && "cl-cuenta--grande", className)} {...resto}>
      <Icono nombre={icono} tamano={16} />
      {children}
    </span>
  );
}
