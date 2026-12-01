"use client";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../utilidades/cx";

export type EstadoNumero = "libre" | "reservado" | "vendido" | "seleccionado" | "mio" | "ganador";

export interface NumeroProps extends Omit<ComponentPropsWithRef<"button">, "children" | "disabled"> {
  /** Número de cuatro cifras: «0427». */
  numero: string;
  estado?: EstadoNumero;
  /** Se llama al tocar un número libre o seleccionado. */
  alAlternar?: (numero: string) => void;
  /** Sin botón (cl-numero como <span>): para mostrar «tu boleto» o el ganador fuera de la cuadrícula. */
  estatico?: boolean;
}

const textoEstado: Record<EstadoNumero, string | null> = {
  libre: null,
  reservado: "reservado",
  vendido: "vendido",
  seleccionado: null,
  mio: "tu boleto",
  ganador: "ganador",
};

/** ¿El número se puede tocar para elegirlo o soltarlo? */
export const numeroElegible = (estado: EstadoNumero): boolean => estado === "libre" || estado === "seleccionado";

/**
 * Celda de número de 48 px con esquina ganadora (cl-numero). Los estados se distinguen por forma,
 * no solo por color: reservado con borde discontinuo, vendido tachado.
 */
export function Numero({ numero, estado = "libre", alAlternar, estatico, className, onClick, ...resto }: NumeroProps) {
  const clase = cx("cl-numero", estado !== "libre" && `is-${estado}`, className);
  const sufijo = textoEstado[estado];
  const etiqueta = sufijo ? `${numero}, ${sufijo}` : undefined;
  if (estatico) {
    return (
      <span className={clase} aria-label={etiqueta} role={etiqueta ? "img" : undefined} style={resto.style} id={resto.id}>
        {numero}
      </span>
    );
  }
  const elegible = numeroElegible(estado);
  return (
    <button
      type="button"
      className={clase}
      aria-pressed={elegible ? estado === "seleccionado" : undefined}
      aria-disabled={elegible ? undefined : true}
      aria-label={etiqueta}
      onClick={(e) => {
        onClick?.(e);
        if (elegible) alAlternar?.(numero);
      }}
      {...resto}
    >
      {numero}
    </button>
  );
}
