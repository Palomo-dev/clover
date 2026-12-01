"use client";
import { createContext, useContext, useId, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

interface ContextoGrupo {
  nombre: string;
  deshabilitado: boolean;
  invalido: boolean;
}

const GrupoContexto = createContext<ContextoGrupo | null>(null);
export const useGrupoOpciones = (): ContextoGrupo | null => useContext(GrupoContexto);

export interface GrupoOpcionesProps extends HTMLAttributes<HTMLDivElement> {
  /** Pregunta del grupo: «Tipo de persona». */
  etiqueta: string;
  /** name de los radios. Por defecto se genera. */
  nombre?: string;
  error?: string;
  deshabilitado?: boolean;
  /** Opcion. */
  children: ReactNode;
}

/**
 * Grupo de opciones únicas (role=radiogroup, con la etiqueta de cl-campo).
 * Los radios nativos ya dan las flechas para moverse dentro del grupo.
 */
export function GrupoOpciones({ etiqueta, nombre, error, deshabilitado = false, className, children, ...resto }: GrupoOpcionesProps) {
  const base = useId();
  const idEtiqueta = `${base}etiqueta`;
  const idError = `${base}error`;
  return (
    <div
      className={cx("cl-campo", error && "is-error", className)}
      role="radiogroup"
      aria-labelledby={idEtiqueta}
      aria-describedby={error ? idError : undefined}
      aria-invalid={error ? true : undefined}
      {...resto}
    >
      <span className="cl-campo__etiqueta" id={idEtiqueta}>
        {etiqueta}
      </span>
      <GrupoContexto.Provider value={{ nombre: nombre ?? `${base}grupo`, deshabilitado, invalido: Boolean(error) }}>
        {children}
      </GrupoContexto.Provider>
      {error && (
        <span className="cl-campo__error" id={idError}>
          <Icono nombre="alerta" tamano={16} />
          {error}
        </span>
      )}
    </div>
  );
}
