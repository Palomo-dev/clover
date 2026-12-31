import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { color } from "@clover/tokens";
import { useReducirMovimiento } from "../base/movimiento";
import { ModalCapa } from "./ModalCapa";

interface VeloProps {
  abierto: boolean;
  alCerrar: () => void;
  /** Dónde se apoya el contenido: abajo (hoja) o al centro (diálogo). */
  alineacion: ViewStyle["justifyContent"];
  /** Tocar el velo cierra (por defecto sí). */
  cerrarConVelo?: boolean;
  /** Sobre un video que sigue: solo oscurece arriba, para que se siga viendo. */
  sobreVideo?: boolean;
  children: ReactNode;
  testID?: string;
}

/**
 * Capa modal con velo negro al 58 % (equivale a cl-velo).
 * Modal da el foco atrapado y Escape en la web (react-native-web) y el botón Atrás en Android.
 * Tocar el velo cierra. Con «reducir movimiento» aparece sin animación.
 */
export function Velo({ abierto, alCerrar, alineacion, cerrarConVelo = true, sobreVideo = false, children, testID }: VeloProps) {
  const reducir = useReducirMovimiento();
  return (
    <ModalCapa
      transparent
      visible={abierto}
      onRequestClose={alCerrar}
      animationType={reducir ? "none" : "fade"}
      statusBarTranslucent
      testID={testID}
    >
      <View style={[estilos.velo, sobreVideo ? estilos.sobreVideo : null, { justifyContent: alineacion }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={cerrarConVelo ? alCerrar : undefined}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        {children}
      </View>
    </ModalCapa>
  );
}

const estilos = StyleSheet.create({
  velo: { flex: 1, backgroundColor: color.veloModal },
  sobreVideo: { backgroundColor: "transparent", backgroundImage: "linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0) 30%)" },
});
