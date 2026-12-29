"use client";
import type { ChangeEvent, ComponentPropsWithRef, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { unirIds, useCampo } from "./contextoCampo";

export type TipoEntrada = "texto" | "correo" | "telefono" | "numero" | "clave" | "buscar";

export interface EntradaProps extends Omit<ComponentPropsWithRef<"input">, "type" | "value" | "prefix" | "disabled"> {
  tipo?: TipoEntrada;
  /** Valor controlado. Sin valor, la entrada es libre (usa defaultValue si quieres). */
  valor?: string;
  alCambiar?: (valor: string) => void;
  /** Texto fijo antes del valor: «$». */
  prefijo?: string;
  /** Texto fijo después del valor: «COP». */
  sufijo?: string;
  /** Ícono antes del valor (20 px): «buscar». */
  icono?: NombreIcono;
  /** Ícono después del valor (20 px). */
  iconoFinal?: NombreIcono;
  /** Un botón al final de la caja: borrar, mostrar la clave. */
  final?: ReactNode;
  /** Error sin Campo: marca aria-invalid. Dentro de un Campo, lo pone el Campo. */
  error?: boolean;
  deshabilitado?: boolean;
  /** Valor en la familia de marca, con cifras tabulares: cédula, montos, códigos. */
  mono?: boolean;
}

const tipoHtml: Record<TipoEntrada, { type: string; inputMode?: "numeric" | "tel" | "email" | "search" }> = {
  texto: { type: "text" },
  correo: { type: "email", inputMode: "email" },
  telefono: { type: "tel", inputMode: "tel" },
  // Sin type=number: el navegador no debe redondear ni cambiar montos con la rueda.
  numero: { type: "text", inputMode: "numeric" },
  clave: { type: "password" },
  buscar: { type: "search", inputMode: "search" },
};

/** Caja de texto de 56 px (40 en el panel) (cl-entrada); la de buscar va en píldora. Va dentro de un Campo para tener etiqueta. */
export function Entrada({
  tipo = "texto",
  valor,
  alCambiar,
  prefijo,
  sufijo,
  icono,
  iconoFinal,
  final,
  error,
  deshabilitado,
  mono,
  className,
  onChange,
  id,
  "aria-labelledby": etiquetadoPor,
  "aria-describedby": descritoPor,
  ...resto
}: EntradaProps) {
  const campo = useCampo();
  const html = tipoHtml[tipo];
  const manejar = (e: ChangeEvent<HTMLInputElement>) => {
    onChange?.(e);
    alCambiar?.(e.target.value);
  };
  return (
    <span className={cx("cl-entrada", mono && "cl-entrada--mono", (tipo === "buscar" || icono === "buscar") && "cl-entrada--buscar", className)}>
      {icono && <Icono nombre={icono} tamano={20} />}
      {prefijo && (
        <span className="cl-entrada__prefijo">
          {prefijo}
        </span>
      )}
      <input
        {...resto}
        id={id ?? campo?.idControl}
        type={html.type}
        inputMode={html.inputMode}
        value={valor}
        onChange={manejar}
        disabled={deshabilitado ?? campo?.deshabilitado}
        aria-invalid={error || campo?.invalido || undefined}
        aria-labelledby={etiquetadoPor ?? (resto["aria-label"] ? undefined : campo?.idEtiqueta)}
        aria-describedby={unirIds(campo?.describedBy, descritoPor)}
      />
      {sufijo && (
        <span className="cl-entrada__sufijo">
          {sufijo}
        </span>
      )}
      {iconoFinal && <Icono nombre={iconoFinal} tamano={20} />}
      {final}
    </span>
  );
}
