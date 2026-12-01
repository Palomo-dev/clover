import { createElement, type ReactNode, type SVGProps } from "react";
import { iconos, type NodoIcono, type NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";

export type TamanoIcono = 16 | 20 | 24 | 32 | 48;

export interface IconoProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  nombre: NombreIcono;
  /** 24 en interfaz, 20 en listas densas, 16 en etiquetas y sellos, 32–48 en estados vacíos. */
  tamano?: TamanoIcono;
  /** Si el ícono comunica algo por sí solo, su texto accesible. Sin etiqueta es decorativo. */
  etiqueta?: string;
}

const pintar = (nodos: readonly NodoIcono[]): ReactNode[] =>
  nodos.map((n, i) => createElement(n.tipo, { key: i, ...n.atributos }, n.hijos ? pintar(n.hijos) : undefined));

/** Ícono de Clover (cl-icono). Color: currentColor. */
export function Icono({ nombre, tamano = 24, etiqueta, className, ...resto }: IconoProps) {
  const datos = iconos[nombre];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={datos.viewBox}
      className={cx("cl-icono", tamano !== 24 && `cl-icono--${tamano}`, className)}
      focusable="false"
      {...(etiqueta ? { role: "img", "aria-label": etiqueta } : { "aria-hidden": true })}
      {...resto}
    >
      {pintar(datos.nodos)}
    </svg>
  );
}
