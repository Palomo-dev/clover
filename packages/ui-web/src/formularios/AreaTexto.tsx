"use client";
import type { ChangeEvent, ComponentPropsWithRef } from "react";
import { cx } from "../utilidades/cx";
import { unirIds, useCampo } from "./contextoCampo";

export interface AreaTextoProps extends Omit<ComponentPropsWithRef<"textarea">, "value" | "disabled" | "rows"> {
  valor?: string;
  alCambiar?: (valor: string) => void;
  /** Filas visibles. La altura mínima del diseño es de 96 px. */
  filas?: number;
  error?: boolean;
  deshabilitado?: boolean;
}

/** Texto largo (cl-entrada con textarea). Va dentro de un Campo. */
export function AreaTexto({
  valor,
  alCambiar,
  filas,
  error,
  deshabilitado,
  className,
  onChange,
  id,
  "aria-labelledby": etiquetadoPor,
  "aria-describedby": descritoPor,
  ...resto
}: AreaTextoProps) {
  const campo = useCampo();
  const manejar = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange?.(e);
    alCambiar?.(e.target.value);
  };
  return (
    <span className={cx("cl-entrada", className)}>
      <textarea
        {...resto}
        id={id ?? campo?.idControl}
        rows={filas}
        value={valor}
        onChange={manejar}
        disabled={deshabilitado ?? campo?.deshabilitado}
        aria-invalid={error || campo?.invalido || undefined}
        aria-labelledby={etiquetadoPor ?? (resto["aria-label"] ? undefined : campo?.idEtiqueta)}
        aria-describedby={unirIds(campo?.describedBy, descritoPor)}
      />
    </span>
  );
}
