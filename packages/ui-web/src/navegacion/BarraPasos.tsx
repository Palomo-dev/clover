import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface BarraPasosProps extends HTMLAttributes<HTMLDivElement> {
  /** Paso actual, desde 1. */
  actual: number;
  total: number;
  /** Nombre del paso actual: «Números y precio». */
  titulo?: string;
  /** Algo corto a la derecha («Guardado 09:41»). Con esta prop, el nombre va junto al paso: «Paso 2 de 6 · Números y precio». */
  nota?: string;
}

/** Barra segmentada del asistente (cl-pasos-barra): hecho y actual en Trébol, y «Paso 2 de 6» siempre escrito. */
export function BarraPasos({ actual, total, titulo, nota, className, ...resto }: BarraPasosProps) {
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
        <span>{nota !== undefined && titulo ? `${texto} · ${titulo}` : texto}</span>
        {nota !== undefined ? nota && <span>{nota}</span> : titulo && <span>{titulo}</span>}
      </div>
    </div>
  );
}
