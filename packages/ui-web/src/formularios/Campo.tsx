"use client";
import { useId, useMemo, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { CampoContexto, unirIds } from "./contextoCampo";

export interface CampoProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** Texto de la etiqueta, arriba del control: 15 seminegrita (14 en escritorio). */
  etiqueta: string;
  /** Ayuda debajo del control (aria-describedby). */
  ayuda?: string;
  /** Qué pasó y cómo arreglarlo. Pinta el campo en Alerta, con ícono. */
  error?: string;
  /** Suma «(opcional)» a la etiqueta. */
  opcional?: boolean;
  /** Atenúa el campo y deshabilita el control. */
  deshabilitado?: boolean;
  /**
   * «grupo» para controles con varias entradas (CodigoVerificacion): un div con role=group
   * en lugar de la etiqueta que envuelve. Por defecto «etiqueta», como en el diseño.
   */
  como?: "etiqueta" | "grupo";
  /** id del control. Por defecto se genera. */
  idControl?: string;
  /** Entrada, AreaTexto, Selector o CodigoVerificacion. */
  children: ReactNode;
}

/** Campo de formulario (cl-campo): etiqueta, control, ayuda y error enlazados. */
export function Campo({
  etiqueta,
  ayuda,
  error,
  opcional,
  deshabilitado = false,
  como = "etiqueta",
  idControl,
  className,
  children,
  ...resto
}: CampoProps) {
  const base = useId();
  const id = idControl ?? `${base}control`;
  const idEtiqueta = `${base}etiqueta`;
  const idAyuda = ayuda ? `${base}ayuda` : undefined;
  const idError = error ? `${base}error` : undefined;
  const valor = useMemo(
    () => ({
      idControl: id,
      idEtiqueta,
      describedBy: unirIds(idAyuda, idError),
      invalido: Boolean(error),
      deshabilitado,
    }),
    [id, idEtiqueta, idAyuda, idError, error, deshabilitado],
  );
  const clase = cx("cl-campo", error && "is-error", deshabilitado && "is-deshabilitado", className);
  const contenido = (
    <>
      <span className="cl-campo__etiqueta" id={idEtiqueta}>
        {etiqueta}
        {opcional && <span className="cl-campo__opcional"> (opcional)</span>}
      </span>
      <CampoContexto.Provider value={valor}>{children}</CampoContexto.Provider>
      {ayuda && (
        <span className="cl-campo__ayuda" id={idAyuda}>
          {ayuda}
        </span>
      )}
      {error && (
        <span className="cl-campo__error" id={idError}>
          <Icono nombre="alerta" tamano={16} />
          {error}
        </span>
      )}
    </>
  );
  if (como === "grupo") {
    return (
      <div className={clase} role="group" aria-labelledby={idEtiqueta} {...resto}>
        {contenido}
      </div>
    );
  }
  return (
    <label className={clase} {...resto}>
      {contenido}
    </label>
  );
}
