import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { movimiento } from "@clover/tokens";
import { Logo } from "./Logo";
import { useNombreTema } from "./tema";
import { usarControladorNativo, useReducirMovimiento } from "./movimiento";

export interface GiroProps {
  /** Lado del símbolo en px (56 en Cargando, 96 en la pantalla de entrada, 20 en un botón). */
  tamano?: number;
  /** Un solo giro (equivale a cl-giro--una), para revelar un ganador. */
  una?: boolean;
  /** Fuerza el símbolo negativo (blanco); por defecto sigue al tema. */
  negativo?: boolean;
  testID?: string;
}

const curva = Easing.bezier(...movimiento.giro.curva);

/**
 * Símbolo de Clover que gira 12° en 600 ms y vuelve (equivale a cl-giro).
 * Con «reducir movimiento» no gira: solo aparece con un fundido de 150 ms.
 * Es decorativo: quien lo usa pone el texto accesible.
 */
export function Giro({ tamano = 56, una = false, negativo, testID }: GiroProps) {
  const reducir = useReducirMovimiento();
  const nombreTema = useNombreTema();
  const giro = useState(() => new Animated.Value(0))[0];
  const opacidad = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    giro.setValue(0);
    if (reducir) {
      opacidad.setValue(0);
      const fundido = Animated.timing(opacidad, {
        toValue: 1,
        duration: movimiento.reducido.opacidadMs,
        useNativeDriver: usarControladorNativo,
      });
      fundido.start();
      return () => fundido.stop();
    }
    opacidad.setValue(1);
    const paso = (a: number) =>
      Animated.timing(giro, {
        toValue: a,
        duration: movimiento.giro.duracionMs,
        easing: curva,
        useNativeDriver: usarControladorNativo,
      });
    const animacion = una ? paso(1) : Animated.loop(Animated.sequence([paso(1), paso(0)]));
    animacion.start();
    return () => animacion.stop();
  }, [reducir, una, giro, opacidad]);

  const rotacion = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${movimiento.giro.anguloGrados}deg`] });
  const enNegativo = negativo ?? nombreTema === "negativo";
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: tamano, height: tamano, opacity: opacidad, transform: [{ rotate: rotacion }] }}
    >
      <Logo
        variante={enNegativo ? "simbolo_negativo_sinfondo" : "simbolo_positivo_sinfondo"}
        alto={tamano}
        etiqueta={null}
      />
    </Animated.View>
  );
}
