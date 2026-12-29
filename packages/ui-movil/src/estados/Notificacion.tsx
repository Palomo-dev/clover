import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, medida, radio, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { BotonIcono } from "../base/BotonIcono";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { ProveedorTema } from "../base/tema";

export interface NotificacionProps {
  children: ReactNode;
  /** Un Boton de texto («Deshacer»). */
  accion?: ReactNode;
  alCerrar?: () => void;
  /** Añadido móvil: ícono (Menta sobre negro); por defecto "check". */
  icono?: NombreIcono;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Aviso emergente (equivale a cl-toast): cápsula negra flotante, texto blanco e ícono en Menta.
 * Se anuncia como estado. Dónde aparece y cuándo se va lo decide la pantalla.
 */
export function Notificacion({ children, accion, alCerrar, icono = "check", style, testID }: NotificacionProps) {
  return (
    <ProveedorTema nombre="negativo">
      <View
        testID={testID}
        role="status"
        accessibilityLiveRegion="polite"
        style={[estilos.toast, sombra.flotante, style]}
      >
        <Icono nombre={icono} tamano={20} color={color.energia} />
        <View style={{ flex: 1 }}>{typeof children === "string" ? <Texto>{children}</Texto> : children}</View>
        {accion}
        {alCerrar ? <BotonIcono icono="cerrar" etiqueta="Cerrar aviso" onPress={alCerrar} style={{ margin: -espacio[2] }} /> : null}
      </View>
    </ProveedorTema>
  );
}

const estilos = StyleSheet.create({
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    paddingVertical: espacio[3],
    paddingHorizontal: espacio[4],
    minHeight: medida.controlAltoGrande,
    // 28 es píldora con una línea y sigue siendo una forma limpia con dos o tres.
    borderRadius: radio.hoja,
    backgroundColor: color.estructura,
  },
});
