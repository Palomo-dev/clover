import type { HTMLAttributes } from "react";
import { esCategoria, type NombreCategoria } from "@clover/tokens/categorias";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Ilustracion } from "../base/Ilustracion";
import { PatronGiro } from "../base/PatronGiro";

export interface FotoPremioProps extends HTMLAttributes<HTMLDivElement> {
  /** 1:1 por defecto (tarjeta de lista). */
  proporcion?: "1:1" | "4:3" | "16:9";
  /** Nota abajo a la izquierda, en frase normal: «Foto del premio pendiente». */
  etiqueta?: string;
  /** Tamaño base del ícono del marcador. En pantalla se ajusta a la caja, que crece con la foto hasta 72 px. */
  tamanoIcono?: TamanoIcono;
  /** Foto propia de la rifa (la sube el rifador). Sin ella se ve el marcador; nunca fotos de terceros. */
  imagen?: string;
  /** Texto alternativo de la foto. */
  alt?: string;
  /** Categoría del premio («motos»), para dibujarla en el marcador; o un ícono. Por defecto «premio». */
  categoria?: NombreCategoria | NombreIcono;
}

const claseProporcion = { "1:1": false, "4:3": "cl-foto--4x3", "16:9": "cl-foto--16x9" } as const;

/**
 * Foto del premio (cl-foto). Sin foto pinta el marcador: bloque Menta con el Patrón Giro y el ícono de la
 * categoría en una caja blanca. Es decorativa salvo que lleve foto con alt.
 */
export function FotoPremio({
  proporcion = "1:1",
  etiqueta,
  tamanoIcono = 32,
  imagen,
  alt = "",
  categoria = "premio",
  className,
  ...resto
}: FotoPremioProps) {
  return (
    <div
      className={cx("cl-foto", !imagen && "cl-foto--marcador cl-bloque--menta", claseProporcion[proporcion], className)}
      aria-hidden={imagen && alt ? undefined : true}
      {...resto}
    >
      {imagen ? (
        <img className="cl-foto__imagen" src={imagen} alt={alt} />
      ) : (
        <>
          <span className="cl-foto__caja">
            {esCategoria(categoria) ? <Ilustracion categoria={categoria} /> : <Icono nombre={categoria} tamano={tamanoIcono} />}
          </span>
          <span className="cl-foto__patron">
            <PatronGiro ancho={240} alto={150} />
          </span>
        </>
      )}
      {etiqueta && <span className="cl-foto__nota">{etiqueta}</span>}
    </div>
  );
}
