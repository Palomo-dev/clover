"use client";
import { createContext, useContext } from "react";

/** Lo que un Campo le pasa a su control para enlazar etiqueta, ayuda y error. */
export interface ContextoCampo {
  idControl: string;
  idEtiqueta: string;
  /** ids de ayuda y error, separados por espacio, para aria-describedby. */
  describedBy?: string;
  invalido: boolean;
  deshabilitado: boolean;
}

export const CampoContexto = createContext<ContextoCampo | null>(null);

export const useCampo = (): ContextoCampo | null => useContext(CampoContexto);

/** Une ids para aria-describedby, sin vacíos. */
export const unirIds = (...ids: (string | false | null | undefined)[]): string | undefined => {
  const lista = ids.filter(Boolean).join(" ");
  return lista.length > 0 ? lista : undefined;
};
