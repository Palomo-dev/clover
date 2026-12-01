"use client";
import { useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utilidades/cx";
import { useCapaModal } from "./useCapaModal";

export interface HojaInferiorProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  abierta: boolean;
  /** Escape o tocar el velo. */
  alCerrar: () => void;
  titulo: string;
  /** Algo junto al título, a la derecha: <Cuenta icono="reloj">09:42</Cuenta>. */
  extra?: ReactNode;
  children?: ReactNode;
  /** Botones al pie (cl-grupo-botones apilado). */
  acciones?: ReactNode;
  /** Cerrar al tocar el velo. Por defecto sí. */
  cerrarConVelo?: boolean;
  /** Dibuja la hoja en su lugar (sin portal, velo absoluto y sin atrapar el foco): solo para galerías y maquetas. */
  enLinea?: boolean;
}

/**
 * Hoja inferior modal (cl-velo + cl-hoja, role=dialog). Flota: lleva sombra.
 * Atrapa el foco, cierra con Escape y devuelve el foco a quien la abrió.
 */
export function HojaInferior({
  abierta,
  alCerrar,
  titulo,
  extra,
  children,
  acciones,
  cerrarConVelo = true,
  enLinea = false,
  className,
  ...resto
}: HojaInferiorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const idTitulo = `${useId()}titulo`;
  useCapaModal(ref, abierta, alCerrar, !enLinea);
  if (!abierta) return null;
  const capa = (
    <div
      className={cx("cl-velo", !enLinea && "cl-velo--fijo")}
      onMouseDown={(e) => {
        if (cerrarConVelo && e.target === e.currentTarget) alCerrar();
      }}
    >
      <div
        ref={ref}
        className={cx("cl-hoja", className)}
        role="dialog"
        aria-modal={enLinea ? undefined : true}
        aria-labelledby={idTitulo}
        tabIndex={-1}
        {...resto}
      >
        <div className="cl-seccion__titulo">
          <h2 className="cl-h3" id={idTitulo}>
            {titulo}
          </h2>
          {extra}
        </div>
        {children}
        {acciones && <div className="cl-grupo-botones cl-grupo-botones--apilado">{acciones}</div>}
      </div>
    </div>
  );
  if (enLinea || typeof document === "undefined") return capa;
  return createPortal(capa, document.body);
}
