import type { ComponentPropsWithRef, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Icono } from "../base/Icono";

export interface ChipProps extends Omit<ComponentPropsWithRef<"button">, "disabled"> {
  /** Filtro activo (aria-pressed). Sin esta prop el chip no es de alternar (por ejemplo, «Precio ▾»). */
  seleccionado?: boolean;
  /** Ícono de 16 antes del texto. */
  icono?: NombreIcono;
  /** Ícono de 16 después del texto (por ejemplo, «abajo» en un desplegable). */
  iconoFinal?: NombreIcono;
  /** Conteo en mono: «12». */
  cuenta?: number;
  alPresionar?: () => void;
  deshabilitado?: boolean;
  children: ReactNode;
}

/** Chip de filtro de 40 px con área táctil de 48 (cl-chip). El activo va en negro. */
export function Chip({
  seleccionado,
  icono,
  iconoFinal,
  cuenta,
  alPresionar,
  deshabilitado,
  className,
  type = "button",
  onClick,
  children,
  ...resto
}: ChipProps) {
  return (
    <button
      type={type}
      className={cx("cl-chip", className)}
      aria-pressed={seleccionado}
      disabled={deshabilitado}
      onClick={onClick ?? alPresionar}
      {...resto}
    >
      {icono && <Icono nombre={icono} tamano={16} />}
      {children}
      {cuenta !== undefined && (
        <>
          {" "}
          <span className="cl-chip__cuenta">{formatearEntero(cuenta)}</span>
        </>
      )}
      {iconoFinal && (
        <>
          {" "}
          <Icono nombre={iconoFinal} tamano={16} />
        </>
      )}
    </button>
  );
}
