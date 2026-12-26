"use client";
import { useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utilidades/cx";
import { BotonIcono } from "../base/BotonIcono";
import { useCapaModal } from "./useCapaModal";

export interface DialogoProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  abierto: boolean;
  /** Escape, el botón de cerrar o tocar el velo. */
  alCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children?: ReactNode;
  /** Botones al pie, a todo el ancho (cl-grupo-botones). La acción principal primero. */
  acciones?: ReactNode;
  /** Muestra el botón de cerrar arriba a la derecha. Por defecto sí. */
  conCerrar?: boolean;
  /** Cerrar al tocar el velo. Por defecto sí. */
  cerrarConVelo?: boolean;
  /** Dibuja el diálogo en su lugar (sin portal, velo absoluto y sin atrapar el foco): solo para galerías y maquetas. */
  enLinea?: boolean;
}

/**
 * Diálogo modal centrado (cl-velo + tarjeta de radio 28, role=dialog).
 * Atrapa el foco, cierra con Escape y devuelve el foco a quien lo abrió.
 */
export function Dialogo({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
  conCerrar = true,
  cerrarConVelo = true,
  enLinea = false,
  className,
  ...resto
}: DialogoProps) {
  const ref = useRef<HTMLDivElement>(null);
  const base = useId();
  useCapaModal(ref, abierto, alCerrar, !enLinea);
  if (!abierto) return null;
  const capa = (
    <div
      className={cx("cl-velo cl-velo--centro", !enLinea && "cl-velo--fijo")}
      onMouseDown={(e) => {
        if (cerrarConVelo && e.target === e.currentTarget) alCerrar();
      }}
    >
      <div
        ref={ref}
        className={cx("cl-hoja cl-dialogo", className)}
        role="dialog"
        aria-modal={enLinea ? undefined : true}
        aria-labelledby={`${base}titulo`}
        aria-describedby={descripcion ? `${base}descripcion` : undefined}
        tabIndex={-1}
        {...resto}
      >
        <div className="cl-dialogo__cabeza">
          <h2 className="cl-h2" id={`${base}titulo`}>
            {titulo}
          </h2>
          {conCerrar && <BotonIcono icono="cerrar" etiqueta="Cerrar" onClick={alCerrar} />}
        </div>
        {descripcion && (
          <p className="cl-texto-2" id={`${base}descripcion`}>
            {descripcion}
          </p>
        )}
        {children}
        {acciones && <div className="cl-grupo-botones">{acciones}</div>}
      </div>
    </div>
  );
  if (enLinea || typeof document === "undefined") return capa;
  return createPortal(capa, document.body);
}
