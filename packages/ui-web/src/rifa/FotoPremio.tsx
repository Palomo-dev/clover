import type { HTMLAttributes } from "react";
import { esCategoria, type NombreCategoria } from "@clover/tokens/categorias";
import { fotoEnAncho, opcionesDeFoto } from "@clover/tokens/fotos";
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
  /** Ancho aproximado en pantalla (como `sizes`): «64px», «50vw». Los navegadores nuevos lo miden solos. */
  medida?: string;
  /** La primera foto de la página: se baja de una. Las demás, cuando se acercan a la pantalla. */
  prioritaria?: boolean;
  /** Área del patrón en px. En celular, la de la tarjeta: las hojas quedan del tamaño de la app. */
  areaPatron?: { ancho: number; alto: number };
  /** No cargó (404, sin red): quien la usa pone el dibujo. */
  alFallar?: () => void;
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
  medida = "(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw",
  prioritaria = false,
  areaPatron = { ancho: 240, alto: 150 },
  alFallar,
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
        <img
          className="cl-foto__imagen"
          loading={prioritaria ? "eager" : "lazy"}
          fetchPriority={prioritaria ? "high" : undefined}
          decoding="async"
          sizes={prioritaria ? medida : `auto, ${medida}`}
          srcSet={opcionesDeFoto(imagen)}
          src={fotoEnAncho(imagen, 800)}
          alt={alt}
          onError={alFallar}
        />
      ) : (
        <>
          <span className="cl-foto__caja">
            {esCategoria(categoria) ? <Ilustracion categoria={categoria} /> : <Icono nombre={categoria} tamano={tamanoIcono} />}
          </span>
          <span className="cl-foto__patron">
            <PatronGiro {...areaPatron} />
          </span>
        </>
      )}
      {etiqueta && <span className="cl-foto__nota">{etiqueta}</span>}
    </div>
  );
}
