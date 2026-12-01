import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** El controlador nativo de Animated no existe en la web. */
export const usarControladorNativo = Platform.OS !== "web";

/**
 * `true` si la persona pidió «reducir movimiento» (iOS, Android y `prefers-reduced-motion` en la web).
 * Mientras no se sabe, se asume que sí: es más seguro empezar quieto.
 */
export function useReducirMovimiento(): boolean {
  const [reducir, setReducir] = useState(true);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (vivo) setReducir(v);
      })
      .catch(() => {
        if (vivo) setReducir(false);
      });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducir);
    return () => {
      vivo = false;
      sub?.remove();
    };
  }, []);
  return reducir;
}
