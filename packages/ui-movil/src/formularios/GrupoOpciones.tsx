import type { ReactNode } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { ContextoOpcionTarjeta } from "./contextoOpciones";
import { EtiquetaCampo } from "./EtiquetaCampo";

export interface GrupoOpcionesProps {
  /** Pregunta del grupo: visible y nombre accesible del radiogroup. */
  etiqueta: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Grupo de botones de radio (role=radiogroup) con su etiqueta. Cada Opcion va en su tarjeta chica. */
export function GrupoOpciones({ etiqueta, children, style, testID }: GrupoOpcionesProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      role="radiogroup"
      aria-label={etiqueta}
      accessibilityLabel={etiqueta}
      style={[{ gap: espacio[2] }, style]}
    >
      <EtiquetaCampo>{etiqueta}</EtiquetaCampo>
      <ContextoOpcionTarjeta.Provider value>{children}</ContextoOpcionTarjeta.Provider>
    </VistaConEtiqueta>
  );
}
