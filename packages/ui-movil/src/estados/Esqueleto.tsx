import { useEffect, useState } from "react";
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio, radio } from "@clover/tokens";
import { useTema } from "../base/tema";
import { usarControladorNativo, useReducirMovimiento } from "../base/movimiento";

export interface EsqueletoProps {
  /** `linea` (texto de 12), `titulo` (20, al 70 %), `bloque` (ancho y alto) o `tarjeta` (como una TarjetaRifa). */
  forma?: "linea" | "titulo" | "bloque" | "tarjeta";
  ancho?: DimensionValue;
  alto?: DimensionValue;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function Pulso({ style }: { style: StyleProp<ViewStyle> }) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const o = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    if (reducir) {
      o.setValue(1);
      return;
    }
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.5, duration: 1200, useNativeDriver: usarControladorNativo }),
        Animated.timing(o, { toValue: 1, duration: 1200, useNativeDriver: usarControladorNativo }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [reducir, o]);
  return <Animated.View style={[{ backgroundColor: tema.superficie2, borderRadius: radio.s, opacity: o }, style]} />;
}

/** Marcador de carga (equivale a cl-esqueleto). Pulsa suave; con «reducir movimiento» queda quieto. Oculto al lector. */
export function Esqueleto({ forma = "linea", ancho, alto, style, testID }: EsqueletoProps) {
  const ocultar = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const };
  if (forma === "tarjeta") {
    return (
      <View testID={testID} {...ocultar} style={[estilos.tarjeta, style]}>
        <Pulso style={[{ width: 96, height: 96 }, esquina.s]} />
        <View style={estilos.lineas}>
          <Pulso style={{ height: 20, width: "70%" }} />
          <Pulso style={{ height: 12, width: "50%" }} />
          <Pulso style={{ height: 4, width: "100%" }} />
          <Pulso style={{ height: 12, width: "35%" }} />
        </View>
      </View>
    );
  }
  return (
    <View testID={testID} {...ocultar}>
      <Pulso
        style={[
          {
            height: alto ?? (forma === "linea" ? 12 : forma === "titulo" ? 20 : 96),
            width: ancho ?? (forma === "titulo" ? "70%" : "100%"),
          },
          style,
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { flexDirection: "row", gap: espacio[3] },
  lineas: { flex: 1, gap: 10, paddingTop: espacio[1] },
});
