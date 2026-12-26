import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

/** Sin motor de vibración (web, simulador, tableta) no pasa nada: la respuesta visual siempre basta. */
const intenta = (accion: () => Promise<void>): void => {
  if (Platform.OS === "web") return;
  try {
    accion().catch(() => undefined);
  } catch {
    /* el módulo nativo no está en este binario */
  }
};

/** Respuesta háptica leve. Solo al elegir un número, reservar y confirmar; nunca como castigo por un error. */
export const haptica = {
  /** Elegir o soltar un número, cambiar de opción. */
  seleccion: (): void => intenta(() => Haptics.selectionAsync()),
  /** Reservar, guardar. */
  impacto: (): void => intenta(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Pago confirmado, premio verificado. */
  confirmacion: (): void => intenta(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
