import { View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "./Icono";
import { useTema } from "./tema";

export interface CajaIconoProps {
  icono: NombreIcono;
  /** `m` = 40 px (esquina 8); `l` = 64 px (esquina 16). */
  tamano?: "m" | "l";
  /** `gris` (superficie 2), `tinta` (acción) o `verde` (Verde Trébol con ícono en tinta, nunca blanco). */
  tono?: "gris" | "tinta" | "verde";
  tamanoIcono?: TamanoIcono;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Contenedor de ícono con esquina ganadora (equivale a cl-icono-caja). Decorativo. */
export function CajaIcono({ icono, tamano = "m", tono = "gris", tamanoIcono, style, testID }: CajaIconoProps) {
  const tema = useTema();
  const lado = tamano === "l" ? 64 : 40;
  const fondo = tono === "tinta" ? tema.accion : tono === "verde" ? color.verdeTrebol : tema.superficie2;
  const tinta = tono === "tinta" ? tema.sobreAccion : tono === "verde" ? color.sobreVerde : tema.texto;
  return (
    <View
      testID={testID}
      style={[
        { width: lado, height: lado, alignItems: "center", justifyContent: "center", backgroundColor: fondo },
        tamano === "l" ? esquina.m : esquina.s,
        style,
      ]}
    >
      <Icono nombre={icono} tamano={tamanoIcono ?? (tamano === "l" ? 32 : 24)} color={tinta} />
    </View>
  );
}
