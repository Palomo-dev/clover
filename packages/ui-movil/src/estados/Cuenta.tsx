import { View, type StyleProp, type ViewStyle } from "react-native";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";

export interface CuentaProps {
  /** Tiempo ya formateado: «09:42». */
  children: string;
  icono?: NombreIcono;
  /** 40 px (cl-cuenta--grande). */
  grande?: boolean;
  /** Nombre accesible («La reserva vence en 9 minutos y 42 segundos»). */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cuenta regresiva de la reserva o del sorteo (equivale a cl-cuenta), en mono. La pantalla la actualiza. */
export function Cuenta({ children, icono, grande = false, etiqueta, style, testID }: CuentaProps) {
  return (
    <View
      testID={testID}
      role="timer"
      accessible
      accessibilityLabel={etiqueta ?? children}
      style={[{ flexDirection: "row", alignItems: "center", gap: 6 }, style]}
    >
      {icono ? <Icono nombre={icono} tamano={grande ? 32 : 16} /> : null}
      <Texto nivel={grande ? "h1" : "dato"} mono>
        {children}
      </Texto>
    </View>
  );
}
