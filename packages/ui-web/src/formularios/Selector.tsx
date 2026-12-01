"use client";
import type { ChangeEvent, ComponentPropsWithRef } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { unirIds, useCampo } from "./contextoCampo";

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
}

export interface SelectorProps extends Omit<ComponentPropsWithRef<"select">, "value" | "disabled" | "children"> {
  opciones: readonly OpcionSelector[];
  valor?: string;
  alCambiar?: (valor: string) => void;
  /** Primera opción vacía, no elegible: «Elige una lotería». */
  marcador?: string;
  error?: boolean;
  deshabilitado?: boolean;
}

/** Lista desplegable nativa con la flecha de Clover (cl-entrada con select). Va dentro de un Campo. */
export function Selector({
  opciones,
  valor,
  alCambiar,
  marcador,
  error,
  deshabilitado,
  className,
  onChange,
  id,
  "aria-labelledby": etiquetadoPor,
  "aria-describedby": descritoPor,
  ...resto
}: SelectorProps) {
  const campo = useCampo();
  const manejar = (e: ChangeEvent<HTMLSelectElement>) => {
    onChange?.(e);
    alCambiar?.(e.target.value);
  };
  return (
    <span className={cx("cl-entrada", className)}>
      <select
        {...resto}
        id={id ?? campo?.idControl}
        value={valor}
        onChange={manejar}
        disabled={deshabilitado ?? campo?.deshabilitado}
        aria-invalid={error || campo?.invalido || undefined}
        aria-labelledby={etiquetadoPor ?? (resto["aria-label"] ? undefined : campo?.idEtiqueta)}
        aria-describedby={unirIds(campo?.describedBy, descritoPor)}
      >
        {marcador && (
          <option value="" disabled>
            {marcador}
          </option>
        )}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
      <Icono nombre="abajo" tamano={20} />
    </span>
  );
}
