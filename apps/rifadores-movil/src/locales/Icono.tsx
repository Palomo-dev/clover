import { memo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { claro } from "../tema";
import { ICONOS, type NombreIcono } from "./iconos-datos";

export type { NombreIcono };

export interface PropsIcono {
  nombre: NombreIcono;
  tamano?: 16 | 20 | 24 | 32 | 48;
  color?: string;
  /** Si el ícono comunica algo por sí solo, su nombre para el lector de pantalla. */
  etiqueta?: string;
}

/** Ícono del sistema de Clover (sprites de `diseno/clover/iconos.svg` y de rifa). Decorativo por defecto. */
export const Icono = memo(function Icono({ nombre, tamano = 24, color = claro.texto, etiqueta }: PropsIcono) {
  const xml = ICONOS[nombre];
  return (
    <View
      accessible={Boolean(etiqueta)}
      accessibilityLabel={etiqueta}
      accessibilityRole={etiqueta ? "image" : undefined}
      importantForAccessibility={etiqueta ? "yes" : "no-hide-descendants"}
      style={{ width: tamano, height: tamano }}
    >
      <SvgXml xml={xml} width={tamano} height={tamano} color={color} />
    </View>
  );
});
