"use client";
import { useId, type ComponentPropsWithRef } from "react";
import { cx } from "../utilidades/cx";

export interface InterruptorProps extends Omit<ComponentPropsWithRef<"input">, "type" | "checked" | "disabled" | "children"> {
  activo: boolean;
  alCambiar: (activo: boolean) => void;
  /** Texto visible a la izquierda: «Avisarme el día del sorteo». */
  etiqueta: string;
  deshabilitado?: boolean;
}

/**
 * Interruptor (cl-interruptor, role=switch) con su etiqueta a la izquierda, en una fila de 48 px.
 * Activo: Trébol con un chulo negro dentro de la perilla, para no depender del color.
 */
export function Interruptor({ activo, alCambiar, etiqueta, deshabilitado, className, onChange, id, ...resto }: InterruptorProps) {
  const idPropio = useId();
  const idControl = id ?? `${idPropio}interruptor`;
  return (
    <div className={cx("cl-fila cl-fila--entre cl-interruptor-fila", className)}>
      <label htmlFor={idControl} className="cl-cuerpo">
        {etiqueta}
      </label>
      <input
        type="checkbox"
        role="switch"
        id={idControl}
        className="cl-interruptor"
        checked={activo}
        aria-checked={activo}
        disabled={deshabilitado}
        onChange={(e) => {
          onChange?.(e);
          alCambiar(e.target.checked);
        }}
        {...resto}
      />
    </div>
  );
}
