/**
 * Tema de la app: tokens de `@clover/tokens` y estilos de texto listos para React Native.
 * Escala estricta del manual (64/40/28/20/16/12 en Geist; 14 solo en Geist Mono).
 */
import { Platform, type TextStyle } from "react-native";
import { color, esquina, espacio, familiaMovil, medida, radio, sombra, temas, tipo } from "@clover/tokens";

export { color, esquina, espacio, medida, radio, sombra, temas, tipo };

export const claro = temas.claro;
export const negativo = temas.negativo;

export type NivelTexto = "display" | "h1" | "h2" | "h3" | "cuerpo" | "cuerpoFuerte" | "pie" | "rotulo" | "dato";

/** En web el nombre CSS cubre los pesos; en nativo cada peso es una familia registrada. */
const esWeb = Platform.OS === "web";
/** Nombres con que se registran las fuentes (expo-font). */
export const nombreFuente = {
  regular: esWeb ? "Geist" : familiaMovil.sansRegular,
  medio: esWeb ? "Geist" : familiaMovil.sansMedio,
  seminegrita: esWeb ? "Geist" : familiaMovil.sansSeminegrita,
  mono: esWeb ? "GeistMono" : familiaMovil.monoMedio,
} as const;
/** Familia para los estilos: en web lleva respaldo mientras Geist llega (la pantalla no espera a la fuente). */
export const fuente = {
  regular: esWeb ? "Geist, system-ui, sans-serif" : nombreFuente.regular,
  medio: esWeb ? "Geist, system-ui, sans-serif" : nombreFuente.medio,
  seminegrita: esWeb ? "Geist, system-ui, sans-serif" : nombreFuente.seminegrita,
  mono: esWeb ? "GeistMono, ui-monospace, monospace" : nombreFuente.mono,
} as const;

const base = (n: keyof typeof tipo): TextStyle => ({
  fontSize: tipo[n].tamano,
  lineHeight: tipo[n].alturaLinea,
  letterSpacing: tipo[n].espaciadoLetras,
});

export const estilosTexto: Record<NivelTexto, TextStyle> = {
  display: { ...base("display"), fontFamily: fuente.seminegrita, fontWeight: "600" },
  h1: { ...base("h1"), fontFamily: fuente.seminegrita, fontWeight: "600" },
  h2: { ...base("h2"), fontFamily: fuente.seminegrita, fontWeight: "600" },
  h3: { ...base("h3"), fontFamily: fuente.seminegrita, fontWeight: "600" },
  cuerpo: { ...base("cuerpo"), fontFamily: fuente.regular, fontWeight: "400" },
  cuerpoFuerte: { ...base("cuerpo"), fontFamily: fuente.seminegrita, fontWeight: "600" },
  pie: { ...base("pie"), fontFamily: fuente.medio, fontWeight: "500" },
  rotulo: { ...base("pie"), fontFamily: fuente.medio, fontWeight: "500", textTransform: "uppercase", letterSpacing: 0.6 },
  dato: { ...base("dato"), fontFamily: fuente.mono, fontWeight: "500" },
};

/** Estilo mono para cifras dentro de otro nivel (mantiene tamaño, cambia familia). */
export const mono: TextStyle = { fontFamily: fuente.mono, fontWeight: "500" };

export const margen = medida.margenMovil;
