"use client";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { claseNumero } from "./claseNumero";

/** Los siete estados. «libre» es el Disponible de `estadosNumero`; «mio» y «tuyo» son el mismo. */
export type EstadoNumero =
  | "libre"
  | "seleccionado"
  | "reservado"
  | "vendido"
  | "mio"
  | "tuyo"
  | "no-vendido"
  | "ganador";

export interface NumeroProps extends Omit<ComponentPropsWithRef<"button">, "children" | "disabled"> {
  /** Número completo, con sus ceros: «0427», «04270». Nunca abreviado. */
  numero: string;
  estado?: EstadoNumero;
  /** Se llama al tocar un número libre o seleccionado. */
  alAlternar?: (numero: string) => void;
  /** Sin botón (cl-numero como <span>): para mostrar «tu boleto» o el ganador fuera de la cuadrícula. */
  estatico?: boolean;
}

const textoEstado: Record<EstadoNumero, string | null> = {
  libre: null,
  seleccionado: null,
  reservado: "reservado",
  vendido: "vendido",
  mio: "tu boleto",
  tuyo: "tu boleto",
  "no-vendido": "no vendido",
  ganador: "ganador",
};

/** ¿El número se puede tocar para elegirlo o soltarlo? */
export const numeroElegible = (estado: EstadoNumero): boolean => estado === "libre" || estado === "seleccionado";

/**
 * Celda de número de 48 px con Esquina Ganadora (cl-numero). Los estados se distinguen también por forma,
 * no solo por color: reservado con reloj, vendido tachado, no vendido con borde discontinuo y ganador con anillo.
 */
export function Numero({ numero, estado = "libre", alAlternar, estatico, className, onClick, ...resto }: NumeroProps) {
  const clase = cx("cl-numero", claseNumero(estado), className);
  const sufijo = textoEstado[estado];
  const etiqueta = sufijo ? `${numero}, ${sufijo}` : undefined;
  const contenido = (
    <>
      {numero}
      {estado === "reservado" && <Icono nombre="reloj" tamano={16} className="cl-numero__reloj" />}
    </>
  );
  if (estatico) {
    return (
      <span className={clase} aria-label={etiqueta} role={etiqueta ? "img" : undefined} style={resto.style} id={resto.id}>
        {contenido}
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
      {contenido}
    </button>
  );
}
