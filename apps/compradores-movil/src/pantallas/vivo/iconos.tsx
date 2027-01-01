/** Dibujos del en vivo que no están en el juego de íconos de la marca: el corazón y el chinche de la lámina. */
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { color } from "@/tema";

const OCULTO = { importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

export function IconoCorazon({ lleno }: { lleno: boolean }) {
  return (
    <View {...OCULTO}>
      <Svg width={24} height={24} viewBox="0 0 24 24">
        <Path
          d="M12 20.2C5.5 15.6 3 12.4 3 8.9 3 6.2 5 4.3 7.5 4.3c1.8 0 3.4 1 4.5 2.7 1.1-1.7 2.7-2.7 4.5-2.7C19 4.3 21 6.2 21 8.9c0 3.5-2.5 6.7-9 11.3z"
          fill={lleno ? color.protagonista : "none"}
          stroke={lleno ? color.protagonista : color.lienzo}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

export function IconoFijar({ tinta }: { tinta: string }) {
  return (
    <View {...OCULTO}>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={tinta} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 3.5H15L14 9L17.5 13H6.5L10 9Z" />
        <Path d="M12 13V20.5" />
      </Svg>
    </View>
  );
}
