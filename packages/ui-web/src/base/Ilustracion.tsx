import { createElement, type ReactNode, type SVGProps } from "react";
import { CAJA_ILUSTRACION, colorear, ilustraciones, type NodoIlustracion, type NombreCategoria, type PapelIlustracion } from "@clover/tokens/categorias";
import { cx } from "../utilidades/cx";

export interface IlustracionProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  categoria: NombreCategoria;
  /** 44 en los intereses; 28 a 48 en el marcador de una rifa sin foto. */
  tamano?: number;
  /** Sobre un relleno Verde Trébol el acento pasa a blanco. */
  sobreTrebol?: boolean;
  /** Sobre Pino o negro el dibujo pasa a Menta. */
  sobreOscuro?: boolean;
}

const pintar = (nodos: readonly NodoIlustracion[], colores: Record<PapelIlustracion, string>): ReactNode[] =>
  nodos.map((n, i) => createElement(n.tipo, { key: i, ...colorear(n, colores) }, n.hijos ? pintar(n.hijos, colores) : undefined));

/** Dibujo de una categoría de premio (cl-ilustracion), en negro con acento Trébol. Es decorativo: la categoría se dice con palabra. */
export function Ilustracion({ categoria, tamano = 44, sobreTrebol = false, sobreOscuro = false, className, ...resto }: IlustracionProps) {
  const colores = {
    tinta: sobreOscuro ? "var(--cl-energia)" : "var(--cl-estructura)",
    acento: sobreTrebol ? "var(--cl-lienzo)" : "var(--cl-protagonista)",
    fondo: sobreTrebol ? "var(--cl-protagonista)" : sobreOscuro ? "var(--cl-sobre-energia)" : "var(--cl-lienzo)",
  };
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={CAJA_ILUSTRACION} width={tamano} height={tamano} className={cx("cl-ilustracion", className)} aria-hidden focusable="false" {...resto}>
      {pintar(ilustraciones[categoria], colores)}
    </svg>
  );
}
