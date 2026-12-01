import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface EsqueletoProps extends HTMLAttributes<HTMLElement> {
  /** «linea» (texto de 12), «titulo» (20), «bloque» (ancho × alto) o «tarjeta» (la tarjeta de rifa de lista). */
  forma?: "linea" | "titulo" | "bloque" | "tarjeta";
  ancho?: number | string;
  alto?: number | string;
}

/** Marcador de contenido mientras carga (cl-esqueleto). Pulsa suave; quieto con «reducir movimiento». */
export function Esqueleto({ forma = "linea", ancho, alto, className, style, ...resto }: EsqueletoProps) {
  if (forma === "tarjeta") {
    return (
      <div className={cx("cl-rifa", className)} style={{ background: "#fff", padding: 0, ...style }} aria-hidden="true" {...resto}>
        <span className="cl-esqueleto" style={{ width: 96, height: 96, borderRadius: "var(--cl-forma-esquina-s)" }} />
        <div className="cl-pila" style={{ gap: 10, paddingTop: 4 }}>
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
