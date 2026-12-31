import type { ReactNode } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";

export interface ChatProps {
  /** Nombre de la conversación («Conversación con Motos del Valle S.A.S.»). */
  etiqueta: string;
  /** DiaChat, Burbuja, AvisoBloqueo… */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Conversación (equivale a cl-chat): role=log, los mensajes nuevos se anuncian con cortesía.
 * El desplazamiento (ScrollView o FlatList invertida) lo pone la pantalla.
 */
export function Chat({ etiqueta, children, style, testID }: ChatProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      role="log"
      aria-label={etiqueta}
      accessibilityLabel={etiqueta}
      accessibilityLiveRegion="polite"
      style={[{ gap: espacio[2] }, style]}
    >
      {children}
    </VistaConEtiqueta>
  );
}
