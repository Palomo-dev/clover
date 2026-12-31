import { useState } from "react";
import { type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { useReducirMovimiento } from "../base/movimiento";
import { CeldaNumero, type EstadoNumero } from "./Numero";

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

const HUECO = 6;
/** Ancho mínimo de una celda según sus cifras: a 15 px cada una mide unos 9,5; cinco (rifas de 100.000) piden 60. */
export const anchoMinimoCelda = (cifras: number): number => (cifras > 4 ? 60 : 52);

/** Columnas y ancho de celda para un ancho disponible. */
export function repartirCeldas(ancho: number, cifras: number): { columnas: number; celda: number } {
  const minimo = anchoMinimoCelda(cifras);
  if (ancho <= 0) return { columnas: 1, celda: minimo };
  const columnas = Math.max(1, Math.floor((ancho + HUECO) / (minimo + HUECO)));
  return { columnas, celda: (ancho - HUECO * (columnas - 1)) / columnas };
}

/**
 * Cuadrícula de números (equivale a cl-numeros): columnas que llenan el ancho, de al menos 52 px (60 con cinco cifras),
 * celdas de 48 de alto. Solo los libres y los seleccionados responden.
 */
export function CuadriculaNumeros({ numeros, alAlternar, etiqueta, style, testID }: CuadriculaNumerosProps) {
  const [ancho, setAncho] = useState(0);
  const reducir = useReducirMovimiento();
  const cifras = numeros.reduce((mayor, n) => Math.max(mayor, n.numero.length), 0);
  const { celda } = repartirCeldas(ancho, cifras);
  const alMedir = (e: LayoutChangeEvent) => setAncho(Math.floor(e.nativeEvent.layout.width));
  return (
    <VistaConEtiqueta
      testID={testID}
      role="grid"
      accessibilityLabel={etiqueta}
      aria-label={etiqueta}
      onLayout={alMedir}
      style={[{ flexDirection: "row", flexWrap: "wrap", gap: HUECO }, style]}
    >
      {numeros.map((n) => (
        <CeldaNumero
          key={n.numero}
          numero={n.numero}
          estado={n.estado}
          ancho={celda}
          reducir={reducir}
          onPress={() => alAlternar(n.numero)}
        />
      ))}
    </VistaConEtiqueta>
  );
}
