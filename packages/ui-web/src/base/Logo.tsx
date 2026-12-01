import type { ImgHTMLAttributes } from "react";
import { ALT_LOGO, logoDataUri, logos, type NombreLogo } from "@clover/tokens/logos";

export interface LogoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "width" | "height"> {
  /** Archivo de diseno/marca/logo sin el prefijo «clover_». Se usa tal cual. */
  variante?: NombreLogo;
  /** Alto en px; el ancho sale de la proporción del archivo. */
  alto?: number;
  /** Texto alternativo. Vacío ("") si hay un texto «Clover» al lado. */
  alt?: string;
}

/** Logo de Clover: el SVG original, nunca redibujado, recoloreado, rotado ni con sombra. */
export function Logo({ variante = "horizontal_positivo_sinfondo", alto = 28, alt = ALT_LOGO, style, ...resto }: LogoProps) {
  const ancho = Math.round(alto * logos[variante].proporcion);
  return (
    <img
      src={logoDataUri(variante)}
      alt={alt}
      width={ancho}
      height={alto}
      draggable={false}
      style={{ display: "block", ...style }}
      {...resto}
    />
  );
}
