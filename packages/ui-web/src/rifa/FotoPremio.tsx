import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono, type TamanoIcono } from "../base/Icono";

export interface FotoPremioProps extends HTMLAttributes<HTMLDivElement> {
  /** 1:1 por defecto (tarjeta de lista). */
  proporcion?: "1:1" | "4:3" | "16:9";
  /** Nota en mono abajo a la izquierda: «FOTO DEL PREMIO». */
  etiqueta?: string;
  /** Tamaño del ícono de premio: 20 en miniaturas, 32 en listas, 48 en la destacada. */
  tamanoIcono?: TamanoIcono;
  /** Foto propia de la rifa (la sube el rifador). Sin ella se ve el marcador gris; nunca fotos de terceros. */
  imagen?: string;
  /** Texto alternativo de la foto. */
  alt?: string;
}

const claseProporcion = { "1:1": false, "4:3": "cl-foto--4x3", "16:9": "cl-foto--16x9" } as const;

/** Marcador de la foto del premio (cl-foto). Decorativo salvo que lleve imagen con alt. */
export function FotoPremio({
  proporcion = "1:1",
  etiqueta,
  tamanoIcono = 32,
  imagen,
  alt = "",
  className,
  ...resto
}: FotoPremioProps) {
  return (
    <div className={cx("cl-foto", claseProporcion[proporcion], className)} aria-hidden={imagen && alt ? undefined : true} {...resto}>
      {imagen ? (
        <img src={imagen} alt={alt} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <Icono nombre="premio" tamano={tamanoIcono} />
      )}
      {etiqueta && <span className="cl-foto__nota">{etiqueta}</span>}
    </div>
  );
}
