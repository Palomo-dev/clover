import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";

export interface CuentaProps {
  /** Tiempo ya formateado: «09:42». */
  children: string;
  /** Por defecto, el reloj. */
  icono?: NombreIcono;
  /** Cifra de 28 (cl-cuenta--grande). */
  grande?: boolean;
  /** Nombre accesible («La reserva vence en 9 minutos y 42 segundos»). */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cuenta regresiva de la reserva (equivale a cl-cuenta): cápsula amarilla, el único amarillo de Clover. La pantalla la actualiza. */
export function Cuenta({ children, icono = "reloj", grande = false, etiqueta, style, testID }: CuentaProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      role="timer"
      accessible
      accessibilityLabel={etiqueta ?? children}
      style={[estilos.capsula, grande ? estilos.grande : null, style]}
    >
      <Icono nombre={icono} tamano={grande ? 24 : 16} color={color.sobreReserva} />
      <Texto nivel={grande ? "h1" : "dato"} accessibilityRole="text" style={{ color: color.sobreReserva }}>
        {children}
      </Texto>
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  capsula: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: espacio[1],
    paddingHorizontal: espacio[3],
    borderRadius: radio.pildora,
    backgroundColor: color.reserva,
  },
  grande: { gap: espacio[2], paddingVertical: espacio[2], paddingHorizontal: espacio[4] },
});
