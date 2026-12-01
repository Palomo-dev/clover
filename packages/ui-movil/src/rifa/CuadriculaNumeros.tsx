import { useState } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { Numero, type EstadoNumero } from "./Numero";

export interface NumeroCuadricula {
  numero: string;
  estado: EstadoNumero;
}

export interface CuadriculaNumerosProps {
  numeros: NumeroCuadricula[];
  /** Elige o suelta un número libre. */
  alAlternar: (numero: string) => void;
  /** Nombre accesible de la cuadrícula («Números de la rifa Moto Yamaha MT-03 2027»). */
  etiqueta: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const MINIMO = 52;
const HUECO = 6;

/**
 * Cuadrícula de números (equivale a cl-numeros): columnas de al menos 52 px que llenan el ancho,
 * celdas de 48 de alto. Solo los libres y los seleccionados responden.
 */
export function CuadriculaNumeros({ numeros, alAlternar, etiqueta, style, testID }: CuadriculaNumerosProps) {
  const [ancho, setAncho] = useState(0);
  const columnas = ancho > 0 ? Math.max(1, Math.floor((ancho + HUECO) / (MINIMO + HUECO))) : 6;
  const celda = ancho > 0 ? (ancho - HUECO * (columnas - 1)) / columnas : MINIMO;
  const alMedir = (e: LayoutChangeEvent) => setAncho(Math.floor(e.nativeEvent.layout.width));
  return (
    <View
      testID={testID}
      role="grid"
      accessibilityLabel={etiqueta}
      aria-label={etiqueta}
      onLayout={alMedir}
      style={[{ flexDirection: "row", flexWrap: "wrap", gap: HUECO }, style]}
    >
      {numeros.map((n) => (
        <Numero key={n.numero} numero={n.numero} estado={n.estado} ancho={celda} onPress={() => alAlternar(n.numero)} />
      ))}
    </View>
  );
}
