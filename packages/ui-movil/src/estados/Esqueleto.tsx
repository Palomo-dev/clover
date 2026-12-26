import { useEffect, useState } from "react";
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio, movimiento, radio, sombra } from "@clover/tokens";
import { useTema } from "../base/tema";
import { usarControladorNativo, useReducirMovimiento } from "../base/movimiento";

export interface EsqueletoProps {
  /** `linea` (texto de 12), `titulo` (20, al 70 %), `bloque` (ancho y alto) o `tarjeta` (como una TarjetaRifa: foto 16:10 a sangre y texto debajo). */
  forma?: "linea" | "titulo" | "bloque" | "tarjeta";
  ancho?: DimensionValue;
  alto?: DimensionValue;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Radio de una línea de texto en espera. */
const BARRA = 6;
/** Medio ciclo del brillo: lento, para que no llame la atención. */
const BRILLO_MS = movimiento.celebracionMs * 2;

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
        Animated.timing(o, { toValue: 0.55, duration: BRILLO_MS, useNativeDriver: usarControladorNativo }),
        Animated.timing(o, { toValue: 1, duration: BRILLO_MS, useNativeDriver: usarControladorNativo }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [reducir, o]);
  return <Animated.View style={[{ backgroundColor: tema.borde, borderRadius: BARRA, opacity: o }, style]} />;
}

/** Marcador de carga (equivale a cl-esqueleto) con la forma de lo que llega. Brilla suave; con «reducir movimiento» queda quieto. Oculto al lector. */
export function Esqueleto({ forma = "linea", ancho, alto, style, testID }: EsqueletoProps) {
  const ocultar = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const };
  const tema = useTema();
  if (forma === "tarjeta") {
    return (
      <View testID={testID} {...ocultar} style={[estilos.tarjeta, esquina.tarjeta, sombra.tarjeta, { backgroundColor: tema.superficieElevada }, style]}>
        <Pulso style={estilos.foto} />
        <View style={estilos.lineas}>
          <Pulso style={{ height: 20, width: "70%" }} />
          <Pulso style={{ height: 12, width: "45%" }} />
          <View style={estilos.fila}>
            <Pulso style={{ height: 24, width: "35%" }} />
            <Pulso style={{ height: 12, width: "25%" }} />
          </View>
          <Pulso style={{ height: 6, width: "100%" }} />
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
          forma === "bloque" ? { borderRadius: radio.celda } : null,
          style,
        ]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { overflow: "hidden" },
  foto: { width: "100%", aspectRatio: 16 / 10, borderRadius: 0 },
  lineas: { gap: espacio[3], padding: espacio[4] },
  fila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
