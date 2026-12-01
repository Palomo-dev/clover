import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface CasillaProps {
  marcada: boolean;
  alCambiar: (marcada: boolean) => void;
  /** Texto de la casilla. */
  children: ReactNode;
  /** Añadido móvil: mensaje de error bajo el texto (cl-casilla.is-error). */
  error?: string;
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Casilla de verificación (equivale a cl-casilla con checkbox). Toda la fila es el objetivo táctil. */
export function Casilla({ marcada, alCambiar, children, error, deshabilitado = false, style, testID }: CasillaProps) {
  const tema = useTema();
  const borde = error ? tema.error : marcada ? tema.accion : tema.lineaControl;
  return (
    <Pressable
      testID={testID}
      role="checkbox"
      aria-checked={marcada}
      accessibilityState={{ checked: marcada, disabled: deshabilitado }}
      accessibilityHint={error ? `Error: ${error}` : undefined}
      disabled={deshabilitado}
      onPress={() => alCambiar(!marcada)}
      style={(e: EstadoPulsable) => [estilos.fila, estiloFoco(e, tema), style]}
    >
      <View
        style={[
          estilos.caja,
          {
            borderColor: borde,
            borderWidth: error ? 2 : 1.5,
            backgroundColor: marcada ? tema.accion : tema.fondo,
            opacity: deshabilitado ? 0.5 : 1,
          },
        ]}
      >
        {marcada ? <Icono nombre="check" tamano={16} color={tema.sobreAccion} /> : null}
      </View>
      <View style={estilos.texto}>
        {typeof children === "string" ? <Texto>{children}</Texto> : children}
        {error ? (
          <View style={estilos.error}>
            <Icono nombre="alerta" tamano={16} color={tema.error} />
            <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
              {error}
            </Texto>
          </View>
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
  caja: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 6,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 6,
  },
  texto: { flex: 1, gap: espacio[1] },
  error: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
});
