import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface EsqueletoProps extends HTMLAttributes<HTMLElement> {
  /** «linea» (texto de 12), «titulo» (20), «bloque» (ancho × alto) o «tarjeta» (la tarjeta de rifa de lista). */
  forma?: "linea" | "titulo" | "bloque" | "tarjeta";
  ancho?: number | string;
  alto?: number | string;
}

/** Marcador con la forma de lo que llega (cl-esqueleto). Lo recorre un brillo suave; quieto con «reducir movimiento». */
export function Esqueleto({ forma = "linea", ancho, alto, className, style, ...resto }: EsqueletoProps) {
  if (forma === "tarjeta") {
    return (
      <div className={cx("cl-esqueleto-tarjeta", className)} style={style} aria-hidden="true" {...resto}>
        <span className="cl-esqueleto cl-esqueleto-tarjeta__foto" />
        <div className="cl-esqueleto-tarjeta__texto">
          <span className="cl-esqueleto cl-esqueleto--titulo" />
          <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: "50%" }} />
          <span className="cl-esqueleto cl-esqueleto--texto" />
        </div>
      </div>
    );
  }
  const estilo: CSSProperties = { ...style };
  if (ancho !== undefined) estilo.width = ancho;
  if (alto !== undefined) estilo.height = alto;
  return (
    <span
      className={cx(
        "cl-esqueleto",
        forma === "linea" && "cl-esqueleto--texto",
        forma === "titulo" && "cl-esqueleto--titulo",
        className,
      )}
      style={estilo}
      aria-hidden="true"
      {...resto}
    />
  );
}
