import type { ButtonHTMLAttributes } from "react";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { Icono } from "../base/Icono";
import { Ilustracion } from "../base/Ilustracion";
import { cx } from "../utilidades/cx";

export interface TarjetaInteresProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  categoria: NombreCategoria;
  /** «Motos», «Deportes y bicis». */
  texto: string;
  elegida: boolean;
  alAlternar: () => void;
}

/** Losa de un interés (cl-interes): su dibujo, su nombre y la marca. Elegida, a Verde Trébol pleno. */
export function TarjetaInteres({ categoria, texto, elegida, alAlternar, className, ...resto }: TarjetaInteresProps) {
  return (
    <button type="button" role="checkbox" aria-checked={elegida} className={cx("cl-interes", className)} onClick={alAlternar} {...resto}>
      <span className="cl-interes__arriba">
        <Ilustracion categoria={categoria} sobreTrebol={elegida} />
        <span className="cl-interes__marca">{elegida && <Icono nombre="check" tamano={16} />}</span>
      </span>
      <span className="cl-interes__nombre">{texto}</span>
    </button>
  );
}
