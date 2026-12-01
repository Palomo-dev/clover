import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { formatearEntero, porcentaje } from "../utilidades/formato";

export interface ProgresoProps extends HTMLAttributes<HTMLDivElement> {
  vendidos: number;
  total: number;
  /** Texto de la derecha. Por defecto «640 de 1.000». */
  texto?: string;
  /** Nombre accesible de la barra. Por defecto «Boletos vendidos». */
  etiqueta?: string;
  /** Barra de 4 px para listas (cl-progreso--fina). */
  fina?: boolean;
}

/** Barra de progreso de ventas (cl-progreso) en Verde Trébol, con el porcentaje en mono. */
export function Progreso({ vendidos, total, texto, etiqueta = "Boletos vendidos", fina, className, ...resto }: ProgresoProps) {
  const valor = porcentaje(vendidos, total);
  const derecha = texto ?? `${formatearEntero(vendidos)} de ${formatearEntero(total)}`;
  return (
    <div className={cx("cl-progreso", fina && "cl-progreso--fina", className)} {...resto}>
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-label={etiqueta}
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${valor} % vendido, ${formatearEntero(vendidos)} de ${formatearEntero(total)}`}
      >
        <span style={{ "--valor": `${valor}%` } as CSSProperties} />
      </div>
      <div className="cl-progreso__texto">
        <span aria-hidden="true">
          <b>{valor} %</b> vendido
        </span>
        <span aria-hidden={texto === undefined || undefined}>{derecha}</span>
      </div>
    </div>
  );
}
