import { createContext, useContext } from "react";

/** Lo que Campo le pasa a su control (Entrada, AreaTexto, Selector, CodigoVerificacion). */
export interface DatosCampo {
  /** Nombre accesible del control: la etiqueta visible. */
  etiqueta: string;
  /** Pista accesible: el error si lo hay; si no, la ayuda. */
  pista?: string;
  error: boolean;
  deshabilitado: boolean;
  /** nativeID de la ayuda o del error (en la web se vuelve `id` y va en aria-describedby). */
  idDescripcion?: string;
  idEtiqueta: string;
}

export const ContextoCampo = createContext<DatosCampo | null>(null);
export const useCampo = (): DatosCampo | null => useContext(ContextoCampo);

/** Atributos solo de la web (react-native-web los pasa al DOM). En iOS y Android no se envían. */
export const ariaWeb = (campo: DatosCampo | null, error: boolean, esWeb: boolean): Record<string, unknown> =>
  esWeb
    ? {
        "aria-invalid": error || undefined,
        "aria-describedby": campo?.idDescripcion,
      }
    : {};
