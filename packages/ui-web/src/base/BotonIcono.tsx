import type { ComponentPropsWithRef } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono, type TamanoIcono } from "./Icono";

export type VarianteBotonIcono = "normal" | "relleno" | "tinta" | "compra" | "sobre-video";

export interface BotonIconoProps extends Omit<ComponentPropsWithRef<"button">, "children" | "disabled"> {
  icono: NombreIcono;
  /** Texto accesible (aria-label): «Volver», «Cerrar», «Compartir». Obligatorio. */
  etiqueta: string;
  /**
   * «normal» transparente; «relleno» blanco con borde; «tinta» negro; «compra» Trébol (enviar);
   * «sobre-video» es un círculo de vidrio oscuro, para flotar sobre foto o video.
   */
  variante?: VarianteBotonIcono;
  /** Para botones que se prenden y apagan (sonido, guardar): aria-pressed. */
  presionado?: boolean;
  tamanoIcono?: TamanoIcono;
  deshabilitado?: boolean;
}

const claseVariante: Record<VarianteBotonIcono, string | false> = {
  normal: false,
  relleno: "cl-btn-icono--relleno",
  tinta: "cl-btn-icono--tinta",
  compra: "cl-btn-icono--compra",
  "sobre-video": "cl-vidrio cl-vidrio--oscuro cl-vidrio--circulo",
};

/** Botón redondo de 48 × 48 con un solo ícono (cl-btn-icono). */
export function BotonIcono({
  icono,
  etiqueta,
  variante = "normal",
  presionado,
  tamanoIcono = 24,
  deshabilitado,
  className,
  type = "button",
  ...resto
}: BotonIconoProps) {
  return (
    <button
      type={type}
      className={cx("cl-btn-icono", claseVariante[variante], className)}
      aria-label={etiqueta}
      aria-pressed={presionado}
      disabled={deshabilitado}
      {...resto}
    >
      <Icono nombre={icono} tamano={tamanoIcono} />
    </button>
  );
}
