"use client";
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface CasillaProps extends Omit<ComponentPropsWithRef<"input">, "type" | "checked" | "disabled" | "children"> {
  marcada: boolean;
  alCambiar: (marcada: boolean) => void;
  /** Qué pasa si no se marca y cómo arreglarlo (rojo funcional, solo formularios). */
  error?: string;
  deshabilitado?: boolean;
  /** Texto de la casilla. */
  children: ReactNode;
}

/** Casilla de verificación de 24 px con esquina ganadora (cl-casilla). Toda la fila es tocable (48 px). */
export function Casilla({ marcada, alCambiar, error, deshabilitado, className, onChange, children, ...resto }: CasillaProps) {
  const idError = `${useId()}error`;
  return (
    <label className={cx("cl-casilla", error && "is-error", deshabilitado && "is-deshabilitado", className)}>
      <input
        type="checkbox"
        checked={marcada}
        disabled={deshabilitado}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? idError : undefined}
        onChange={(e) => {
          onChange?.(e);
          alCambiar(e.target.checked);
        }}
        {...resto}
      />
      <span className="cl-casilla__texto">
        {children}
        {error && (
          <span className="cl-campo__error" id={idError}>
            <Icono nombre="alerta" tamano={16} />
            {error}
          </span>
        )}
      </span>
    </label>
  );
}
