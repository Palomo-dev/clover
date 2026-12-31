import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { color, espacio, medida, movimiento, radio } from "@clover/tokens";
import { haptica } from "../base/haptica";
import { Icono } from "../base/Icono";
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

const curva = Easing.bezier(...movimiento.curva);

/** Interruptor (equivale a cl-interruptor) con su etiqueta. Activo: Trébol con un chulo en la perilla, para no depender del color. Toda la fila responde (48). */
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
    const a = Animated.timing(x, { toValue: activo ? 1 : 0, duration: movimiento.microMs, easing: curva, useNativeDriver: usarControladorNativo });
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
      onPress={() => {
        haptica.seleccion();
        alCambiar(!activo);
      }}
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
          { backgroundColor: activo ? color.protagonista : tema.bordeControl, opacity: deshabilitado ? 0.5 : 1 },
        ]}
      >
        <Animated.View
          style={[
            estilos.perilla,
            {
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }],
            },
          ]}
        >
          {activo ? <Icono nombre="check" tamano={16} color={color.sobreProtagonista} /> : null}
        </Animated.View>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: medida.areaTactil },
  via: { width: 52, height: 32, borderRadius: radio.pildora, padding: 3 },
  perilla: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.lienzo,
  },
});
