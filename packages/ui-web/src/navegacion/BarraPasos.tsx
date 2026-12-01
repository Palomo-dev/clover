import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface BarraPasosProps extends HTMLAttributes<HTMLDivElement> {
  /** Paso actual, desde 1. */
  actual: number;
  total: number;
  /** Nombre del paso actual: «Números y precio». */
  titulo?: string;
}

/** Barra segmentada del asistente de creación (cl-pasos-barra): «Paso 2 de 6». */
export function BarraPasos({ actual, total, titulo, className, ...resto }: BarraPasosProps) {
  const texto = `Paso ${actual} de ${total}`;
  return (
    <div className={cx("cl-pasos-barra", className)} {...resto}>
      <div
        className="cl-pasos-barra__segmentos"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={actual}
        aria-valuetext={titulo ? `${texto}: ${titulo}` : texto}
        aria-label="Avance"
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i + 1 < actual ? "is-hecho" : i + 1 === actual ? "is-actual" : undefined} />
        ))}
      </div>
      <div className="cl-pasos-barra__texto">
        <span>{texto}</span>
        {titulo && <span>{titulo}</span>}
      </div>
    </div>
  );
}
