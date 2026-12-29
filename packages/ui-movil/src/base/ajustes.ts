import { createContext, useContext, useEffect, useState } from "react";
import { AccessibilityInfo, Platform, type EmitterSubscription } from "react-native";

export interface AjustesClover {
  /** Fuerza el vidrio sólido (ajuste propio de la app o galería). */
  transparenciaReducida?: boolean;
}
/** Ajustes propios de la app, por encima de los del sistema. */
export const ContextoAjustes = createContext<AjustesClover>({});

type Consulta = () => Promise<boolean>;
/** `matchMedia` solo existe en la web; los tipos de React Native no traen el DOM. */
interface MedioWeb {
  matches: boolean;
  addEventListener(evento: "change", al: () => void): void;
  removeEventListener(evento: "change", al: () => void): void;
}
const MEDIOS = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)"];

/**
 * `true` si el vidrio debe ser sólido: la persona pidió «reducir transparencia» o «aumentar contraste»
 * (iOS), «texto de alto contraste» (Android) o sus equivalentes en la web.
 */
export function useVidrioSolido(): boolean {
  const { transparenciaReducida } = useContext(ContextoAjustes);
  const [activos, setActivos] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let vivo = true;
    const pone = (clave: string) => (valor: boolean) => {
      if (vivo) setActivos((a) => (Boolean(a[clave]) === valor ? a : { ...a, [clave]: valor }));
    };
    if (Platform.OS === "web") {
      const { matchMedia } = globalThis as { matchMedia?: (consulta: string) => MedioWeb };
      if (typeof matchMedia !== "function") return;
      const quitar = MEDIOS.map((consulta) => {
        const m = matchMedia(consulta);
        const lee = () => pone(consulta)(m.matches);
        lee();
        m.addEventListener("change", lee);
        return () => m.removeEventListener("change", lee);
      });
      return () => {
        vivo = false;
        quitar.forEach((q) => q());
      };
    }
    const subs: (EmitterSubscription | undefined)[] = [];
    const escucha = (evento: "reduceTransparencyChanged" | "darkerSystemColorsChanged" | "highTextContrastChanged", consulta: Consulta) => {
      consulta().then(pone(evento)).catch(() => undefined);
      subs.push(AccessibilityInfo.addEventListener(evento, pone(evento)));
    };
    if (Platform.OS === "ios") {
      escucha("reduceTransparencyChanged", () => AccessibilityInfo.isReduceTransparencyEnabled());
      escucha("darkerSystemColorsChanged", () => AccessibilityInfo.isDarkerSystemColorsEnabled());
    } else if (Platform.OS === "android") {
      escucha("highTextContrastChanged", () => AccessibilityInfo.isHighTextContrastEnabled());
    }
    return () => {
      vivo = false;
      subs.forEach((s) => s?.remove());
    };
  }, []);
  return transparenciaReducida ?? Object.values(activos).some(Boolean);
}
