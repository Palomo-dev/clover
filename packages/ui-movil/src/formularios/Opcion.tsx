import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface OpcionProps {
  seleccionada: boolean;
  alElegir: () => void;
  children: ReactNode;
  descripcion?: string;
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Botón de radio (equivale a cl-casilla con radio). Va dentro de GrupoOpciones. */
export function Opcion({ seleccionada, alElegir, children, descripcion, deshabilitado = false, style, testID }: OpcionProps) {
  const tema = useTema();
  return (
    <Pressable
      testID={testID}
      role="radio"
      aria-checked={seleccionada}
      accessibilityState={{ checked: seleccionada, selected: seleccionada, disabled: deshabilitado }}
      accessibilityHint={descripcion}
      disabled={deshabilitado}
      onPress={alElegir}
      style={(e: EstadoPulsable) => [estilos.fila, estiloFoco(e, tema), style]}
    >
      <View
        style={[
          estilos.circulo,
          {
            borderColor: seleccionada ? tema.accion : tema.lineaControl,
            backgroundColor: seleccionada ? tema.accion : tema.fondo,
            opacity: deshabilitado ? 0.5 : 1,
          },
        ]}
      >
        {seleccionada ? <View style={[estilos.punto, { backgroundColor: tema.sobreAccion }]} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Texto>{children}</Texto> : children}
        {descripcion ? (
          <Texto nivel="pie" tono="secundario">
            {descripcion}
          </Texto>
        ) : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: espacio[3],
    minHeight: medida.areaTactil,
    paddingVertical: espacio[3],
  },
  circulo: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  punto: { width: 10, height: 10, borderRadius: 5 },
});
