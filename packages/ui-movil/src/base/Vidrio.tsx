import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { radio, vidrio, type ModoVidrio, type Tema } from "@clover/tokens";
import { ProveedorTema } from "./tema";
import { useVidrioSolido } from "./ajustes";

export type FormaVidrio = "pildora" | "circulo" | "dock" | "bandeja" | "barra";
/** Cómo se pinta el vidrio en este teléfono. */
export type MaterialVidrio = "nativo" | "desenfoque" | "translucido" | "solido";

export interface VidrioProps {
  /** «oscuro» sobre foto o video; «claro» sobre superficies luminosas. */
  modo?: ModoVidrio;
  /**
   * «pildora» y «circulo» para controles; «dock» para el dock de acción suelto, «bandeja» para el
   * pegado abajo de borde a borde; «barra» para una cabecera fija.
   */
  forma?: FormaVidrio;
  /** El vidrio nativo responde al dedo. Solo si el control completo es de vidrio; fíjalo al montar. */
  interactivo?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** iOS 26 o posterior, compilado con Xcode 26. La segunda consulta evita el cierre de algunas betas (expo#40911). */
export function vidrioNativoDisponible(): boolean {
  try {
    return Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

const webDesenfoca = (): boolean => {
  const { CSS: css } = globalThis as { CSS?: { supports?: (propiedad: string, valor: string) => boolean } };
  return Boolean(css?.supports?.("backdrop-filter", "blur(1px)") || css?.supports?.("-webkit-backdrop-filter", "blur(1px)"));
};

/** El material que corresponde a la plataforma y a los ajustes de la persona. */
export function materialVidrio(solido: boolean, modo: ModoVidrio): MaterialVidrio {
  if (solido) return "solido";
  if (Platform.OS === "ios") return vidrioNativoDisponible() ? "nativo" : "desenfoque";
  if (Platform.OS === "web") return webDesenfoca() ? "desenfoque" : "solido";
  // Android no imita a iOS: velo translúcido sobre video y superficie sólida elevada en lo demás.
  return modo === "oscuro" ? "translucido" : "solido";
}

const redondo = (n: number): ViewStyle => ({ borderRadius: n });
const formas: Record<FormaVidrio, ViewStyle> = {
  pildora: redondo(radio.pildora),
  circulo: redondo(radio.pildora),
  dock: redondo(radio.bloque),
  bandeja: { borderTopLeftRadius: radio.bloque, borderTopRightRadius: radio.bloque },
  barra: {},
};
const LINEA: Partial<Record<FormaVidrio, ViewStyle>> = { barra: { borderBottomWidth: 1 }, bandeja: { borderTopWidth: 1 } };

const ajustes: Record<ModoVidrio, Partial<Tema>> = {
  // Sobre vidrio oscuro solo pasa el blanco; sobre vidrio claro, negro o Pino.
  oscuro: {
    fondo: "transparent",
    superficieHundida: "rgba(255,255,255,.16)",
    superficie2: "rgba(255,255,255,.16)",
    textoSecundario: "#FFFFFF",
    textoTerciario: "#FFFFFF",
    texto2: "#FFFFFF",
    textoVerde: "#FFFFFF",
  },
  claro: { fondo: "transparent", textoTerciario: "#063D27", texto2: "#063D27" },
};

/** Velo sin desenfoque de Android: el blanco pasa 4,5:1 incluso sobre una foto blanca. */
export const VELO_ANDROID = "rgba(18,18,18,.72)";

/**
 * Liquid Glass: la capa de navegación y control que flota sobre el contenido. Una por zona, nunca vidrio
 * sobre vidrio, y nunca para tarjetas, precios, números, formularios ni texto legal.
 *
 * iOS 26: vidrio nativo del sistema (`expo-glass-effect`). iOS anterior: desenfoque (`expo-blur`).
 * Android: velo translúcido sobre video o superficie sólida. Web: `backdrop-filter`, o sólido.
 * No bajes la opacidad de un contenedor con vidrio: en iOS 26 el sistema deja de pintarlo.
 */
export function Vidrio({ modo = "claro", forma = "pildora", interactivo = false, children, style, testID }: VidrioProps) {
  const solido = useVidrioSolido();
  const v = vidrio[modo];
  const material = materialVidrio(solido, modo);
  const esquinas = formas[forma];
  const linea = LINEA[forma] ?? { borderWidth: 1 };
  const adentro = (
    <ProveedorTema nombre={modo === "oscuro" ? "negativo" : "claro"} ajuste={ajustes[modo]}>
      {children}
    </ProveedorTema>
  );

  if (material === "nativo") {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle="regular"
        colorScheme={modo === "oscuro" ? "dark" : "light"}
        tintColor={modo === "oscuro" ? v.velo : undefined}
        isInteractive={interactivo}
        style={[esquinas, style]}
      >
        {adentro}
      </GlassView>
    );
  }
  if (material === "solido" || material === "translucido") {
    return (
      <View
        testID={testID}
        style={[
          esquinas,
          linea,
          {
            backgroundColor: material === "solido" ? v.solido : VELO_ANDROID,
            borderColor: solido ? v.bordeSolido : modo === "oscuro" ? v.borde : "rgba(6,61,39,.10)",
            boxShadow: forma === "barra" ? undefined : "0 8px 24px rgba(6,61,39,.12)",
          },
          style,
        ]}
      >
        {adentro}
      </View>
    );
  }
  const esWeb = Platform.OS === "web";
  return (
    <View
      testID={testID}
      style={[esquinas, linea, { borderColor: v.borde, boxShadow: forma === "barra" ? undefined : v.sombra }, style]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, esquinas, estilos.recorte, esWeb ? estilos.detras : null]}>
        {esWeb ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              esquinas,
              { backdropFilter: vidrio.filtroCss, WebkitBackdropFilter: vidrio.filtroCss } as unknown as ViewStyle,
            ]}
          />
        ) : (
          <BlurView intensity={60} tint={modo === "oscuro" ? "dark" : "light"} style={StyleSheet.absoluteFill} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: v.velo }]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: v.fondo }]} />
      </View>
      {adentro}
    </View>
  );
}

const estilos = StyleSheet.create({
  recorte: { overflow: "hidden" },
  // En la web los <svg> no tienen posición: sin esto el velo quedaría encima de los íconos sueltos.
  detras: { zIndex: -1 },
});
