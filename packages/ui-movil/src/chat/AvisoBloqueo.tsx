import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export interface AvisoBloqueoProps {
  /** «Ocultamos un número de teléfono. Por tu seguridad, habla y paga solo dentro de Clover.» */
  children: ReactNode;
  /** Añadido móvil: primera frase en seminegrita. */
  titulo?: string;
  /** Añadido móvil: ícono; por defecto el candado. */
  icono?: NombreIcono;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Aviso dentro de la conversación cuando se bloquea un dato (equivale a cl-chat__bloqueo). */
export function AvisoBloqueo({ children, titulo, icono = "candado", style, testID }: AvisoBloqueoProps) {
  const tema = useTema();
  return (
    <View
      testID={testID}
      role="note"
      accessibilityLiveRegion="polite"
      style={[estilos.aviso, esquina.s, { backgroundColor: tema.superficie, borderColor: tema.linea }, style]}
    >
      <Icono nombre={icono} tamano={20} />
      <Texto style={{ flex: 1 }}>
        {titulo ? <Texto nivel="cuerpo-fuerte">{`${titulo} `}</Texto> : null}
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    flexDirection: "row",
    alignItems: "flex-start",
    alignSelf: "stretch",
    gap: espacio[2],
    padding: espacio[3],
    borderWidth: 1,
  },
});
