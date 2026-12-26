import type { HTMLAttributes, ReactNode } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

export interface CifraProps extends HTMLAttributes<HTMLDivElement> {
  /** El número, ya formateado y sin abreviar: «$ 51.200.000», «159». */
  valor: string;
  /** Qué es: «Pendientes», «Premio frente al total de boletos». */
  etiqueta: string;
  /** Línea de contexto: «en 11 colas», «Mínimo 40 %». */
  detalle?: ReactNode;
  /** Variación ya formateada: «+12 % frente a la semana pasada». */
  cambio?: string;
  /** El cambio es bueno: en verde y con flecha arriba. */
  cambioBueno?: boolean;
  /** Barra bajo la cifra, de 0 a 100, con la marca del límite. `cumple` la pinta en Trébol. */
  medida?: { valor: number; limite?: number; cumple?: boolean };
}

/** Cifra (cl-cifra): el nombre arriba, el valor grande y, si hay un límite, la barra que lo compara. */
export function Cifra({ valor, etiqueta, detalle, cambio, cambioBueno = false, medida, className, ...resto }: CifraProps) {
  const cumple = medida?.cumple ?? true;
  const tope = (n: number) => `${Math.min(100, Math.max(0, n))}%`;
  return (
    <div className={cx("cl-cifra", className)} {...resto}>
      <span className="cl-cifra__nombre">{etiqueta}</span>
      <span className="cl-cifra__valor">{valor}</span>
      {detalle && <span className={cx("cl-cifra__detalle", !cumple && "is-alerta")}>{detalle}</span>}
      {cambio && (
        <span className={cx("cl-cifra__cambio", cambioBueno && "cl-texto-verde")}>
          {cambioBueno && <Icono nombre="arriba" tamano={16} />}
          {cambio}
        </span>
      )}
      {medida && (
        // El valor y el límite ya están escritos: la barra solo los dibuja.
        <span className="cl-cifra__medida" aria-hidden="true">
          <span className={cx("cl-cifra__avance", !cumple && "is-falla")} style={{ width: tope(medida.valor) }} />
          {medida.limite !== undefined && <span className="cl-cifra__limite" style={{ left: tope(medida.limite) }} />}
        </span>
      )}
    </div>
  );
}
