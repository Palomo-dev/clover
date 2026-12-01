import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { LOGOS } from "./logos-datos";

/** Logo de Clover tal cual (`diseno/marca/logo`). Firma horizontal a 112 px por defecto (mínimo 96). */
export function Logo({
  variante = "horizontal",
  negativo,
  ancho = 112,
}: {
  variante?: "horizontal" | "simbolo";
  negativo?: boolean;
  ancho?: number;
}) {
  const clave =
    variante === "horizontal" ? (negativo ? "horizontalNegativo" : "horizontalPositivo") : negativo ? "simboloNegativo" : "simboloPositivo";
  const proporcion = variante === "horizontal" ? 2265.35 / 5743.99 : 1;
  const alto = Math.round(ancho * proporcion);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Clover" style={{ width: ancho, height: alto }}>
      <SvgXml xml={LOGOS[clave]} width={ancho} height={alto} />
    </View>
  );
}
