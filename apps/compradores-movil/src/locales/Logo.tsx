import { ALT_LOGO, logos, type NombreLogo } from "@clover/tokens/logos";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";

/** Logo original de Clover (nunca redibujado). Firma horizontal a 112 px en cabeceras; 104 sobre video. */
export function Logo({ nombre = "horizontal_positivo_sinfondo", ancho = 112 }: { nombre?: NombreLogo; ancho?: number }) {
  const datos = logos[nombre];
  const alto = Math.round(ancho / datos.proporcion);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={ALT_LOGO} style={{ width: ancho, height: alto }}>
      <SvgXml xml={datos.svg} width={ancho} height={alto} />
    </View>
  );
}
