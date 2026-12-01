import { useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, medida, movimiento, radio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { usarControladorNativo, useReducirMovimiento } from "../base/movimiento";

export interface InterruptorProps {
  activo: boolean;
  alCambiar: (activo: boolean) => void;
  /** Texto visible a la izquierda y nombre accesible del interruptor. */
  etiqueta: string;
  deshabilitado?: boolean;
  /** Añadido móvil: `false` oculta el texto (cuando la fila ya lo dice, p. ej. en ElementoLista). */
  etiquetaVisible?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const curva = Easing.bezier(...movimiento.giro.curva);

/** Interruptor (equivale a cl-interruptor) con su etiqueta. Toda la fila responde (48 de alto). */
export function Interruptor({
  activo,
  alCambiar,
  etiqueta,
  deshabilitado = false,
  etiquetaVisible = true,
  style,
  testID,
}: InterruptorProps) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const x = useState(() => new Animated.Value(activo ? 1 : 0))[0];
  useEffect(() => {
    if (reducir) {
      x.setValue(activo ? 1 : 0);
      return;
    }
    const a = Animated.timing(x, { toValue: activo ? 1 : 0, duration: 150, easing: curva, useNativeDriver: usarControladorNativo });
    a.start();
    return () => a.stop();
  }, [activo, reducir, x]);

  return (
    <Pressable
      testID={testID}
      role="switch"
      aria-checked={activo}
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: activo, disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={() => alCambiar(!activo)}
      style={(e: EstadoPulsable) => [estilos.fila, estiloFoco(e, tema), style]}
    >
      {etiquetaVisible ? (
        <Texto style={{ flex: 1 }} tono={deshabilitado ? "secundario" : "normal"}>
          {etiqueta}
        </Texto>
      ) : null}
      <View
        style={[
          estilos.via,
          { backgroundColor: activo ? tema.accion : color.neutro[400], opacity: deshabilitado ? 0.5 : 1 },
        ]}
      >
        <Animated.View
          style={[
            estilos.perilla,
            {
              backgroundColor: activo ? tema.sobreAccion : color.papel,
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: medida.areaTactil },
  via: { width: 48, height: 28, borderRadius: radio.pildora, padding: 3 },
  perilla: { width: 22, height: 22, borderRadius: 11 },
});
