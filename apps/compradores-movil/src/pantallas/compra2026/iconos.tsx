/** Íconos que piden los tableros y todavía no están en `@clover/tokens`: mapa, bandera, mundo y corona. */
import Svg, { Path } from "react-native-svg";
import { View } from "react-native";
import { color, esquina } from "@/tema";

const TRAZOS = {
  mapa: "M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20",
  bandera: "M6 21V4h12l-3 4 3 4H6",
  corona: "M4 8l4 4 4-7 4 7 4-4-1.500 10h-13z",
  mundo: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 2.500 4 5.500 4 9s-1 6.500-4 9c-3-2.500-4-5.500-4-9s1-6.500 4-9z",
} as const;

export type NombreIconoLugar = keyof typeof TRAZOS;

export function IconoLugar({ nombre, tamano = 20, tinta = color.sobreEnergia }: { nombre: NombreIconoLugar; tamano?: number; tinta?: string }) {
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={tamano} height={tamano} viewBox="0 0 24 24" fill="none" stroke={tinta} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={TRAZOS[nombre]} />
      </Svg>
    </View>
  );
}

/** El mismo ícono en su caja Menta de 44, como los demás de una fila. */
export function CajaIconoLugar({ nombre }: { nombre: NombreIconoLugar }) {
  return (
    <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }, esquina.celda]}>
      <IconoLugar nombre={nombre} />
    </View>
  );
}
