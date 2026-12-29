import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/**
 * La caja donde va siempre `CameraView`, sola. En iPhone, si la vista de la cámara cambia de sitio en la pantalla, su
 * sesión se apaga y la siguiente foto cierra la app (expo/expo#50015). React Native cambia de sitio a los hijos de una
 * vista que no se dibuja; con `collapsable={false}` la caja existe siempre y la cámara nunca se mueve de ella.
 */
export function CajaCamara({ visible = true, children }: { visible?: boolean; children: ReactNode }) {
  return (
    <View collapsable={false} testID="caja-camara" style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]}>
      {children}
    </View>
  );
}
