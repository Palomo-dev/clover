import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "./Icono";
import { useTema } from "./tema";

export interface CajaIconoProps {
  icono: NombreIcono;
  /** `m` = 44 (esquina 14); `l` = 72 (esquina 24). */
  tamano?: "m" | "l";
  /** `verde` (Menta con ícono en Pino, por defecto), `gris` (hundida, lo pendiente) o `tinta` (acción). */
  tono?: "gris" | "tinta" | "verde";
  tamanoIcono?: TamanoIcono;
  /** Dibujo propio en vez del ícono (la insignia de verificado). */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Contenedor de ícono con esquina ganadora (equivale a cl-icono-caja). Decorativo. */
export function CajaIcono({ icono, tamano = "m", tono = "verde", tamanoIcono, children, style, testID }: CajaIconoProps) {
  const tema = useTema();
  const lado = tamano === "l" ? 72 : 44;
  const fondo = tono === "tinta" ? tema.accion : tono === "verde" ? color.energia : tema.superficieHundida;
  const tinta = tono === "tinta" ? tema.sobreAccion : tono === "verde" ? color.sobreEnergia : tema.textoTerciario;
  return (
    <View
      testID={testID}
      style={[
        { width: lado, height: lado, alignItems: "center", justifyContent: "center", backgroundColor: fondo },
        tamano === "l" ? esquina.tarjeta : esquina.celda,
        style,
      ]}
    >
      {children ?? <Icono nombre={icono} tamano={tamanoIcono ?? (tamano === "l" ? 32 : 24)} color={tinta} />}
    </View>
  );
}
