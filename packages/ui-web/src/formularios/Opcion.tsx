"use client";
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { useGrupoOpciones } from "./GrupoOpciones";

export interface OpcionProps extends Omit<ComponentPropsWithRef<"input">, "type" | "checked" | "disabled" | "children"> {
  seleccionada: boolean;
  alElegir: () => void;
  /** Texto de apoyo debajo: «Con cédula de ciudadanía». */
  descripcion?: string;
  deshabilitado?: boolean;
  children: ReactNode;
}

/** Opción única (radio) dentro de GrupoOpciones: tarjeta chica (cl-opcion); la elegida, Menta con borde Pino. */
export function Opcion({ seleccionada, alElegir, descripcion, deshabilitado, className, onChange, name, children, ...resto }: OpcionProps) {
  const grupo = useGrupoOpciones();
  const idDescripcion = `${useId()}descripcion`;
  const inactiva = deshabilitado ?? grupo?.deshabilitado ?? false;
  return (
    <label className={cx(
        "cl-casilla cl-opcion",
        seleccionada && "is-elegida",
        grupo?.invalido && "is-error",
        inactiva && "is-deshabilitado",
        className,
      )}>
      <input
        type="radio"
        name={name ?? grupo?.nombre}
        checked={seleccionada}
        disabled={inactiva}
        aria-describedby={descripcion ? idDescripcion : undefined}
        onChange={(e) => {
          onChange?.(e);
          if (e.target.checked) alElegir();
        }}
        {...resto}
      />
      <span className="cl-casilla__texto">
        {children}
        {descripcion && (
          <small className="cl-campo__ayuda" id={idDescripcion}>
            {descripcion}
          </small>
        )}
      </span>
    </label>
  );
}
