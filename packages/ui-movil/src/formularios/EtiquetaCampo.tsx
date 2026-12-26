import type { ReactNode } from "react";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";

export interface EtiquetaCampoProps {
  children: ReactNode;
  opcional?: boolean;
  nativeID?: string;
}

/** Etiqueta visible de un control o de un grupo (15/600). Oculta al lector: el control ya lleva el nombre. Uso interno. */
export function EtiquetaCampo({ children, opcional = false, nativeID }: EtiquetaCampoProps) {
  return (
    <Texto
      nivel="compacto"
      nativeID={nativeID}
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={estiloFamilia(600)}
    >
      {children}
      {opcional ? (
        <Texto nivel="compacto" tono="secundario">
          {" (opcional)"}
        </Texto>
      ) : null}
    </Texto>
  );
}
