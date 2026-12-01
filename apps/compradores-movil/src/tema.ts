/**
 * Tema de la app de compradores: tokens de `@clover/tokens` y estilos de texto para React Native.
 * Escala estricta del manual (64/40/28/20/16/12 en Geist; 14 solo en Geist Mono para datos).
 */
import { Platform, type TextStyle } from "react-native";
import { color, esquina, espacio, familiaMovil, medida, radio, sombra, temas, tipo, type Tema } from "@clover/tokens";

export { color, esquina, espacio, medida, radio, sombra, temas, tipo };
export type { Tema };

export const claro = temas.claro;
export const negativo = temas.negativo;

export type NivelTexto =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "cuerpo"
  | "cuerpoFuerte"
  | "pie"
  | "pieFuerte"
  | "rotulo"
  | "dato"
  | "datoPie";

/** En web el nombre CSS cubre todos los pesos; en nativo cada peso es una familia registrada. */
const esWeb = Platform.OS === "web";
export const fuente = {
  regular: esWeb ? "Geist" : familiaMovil.sansRegular,
  medio: esWeb ? "Geist" : familiaMovil.sansMedio,
  seminegrita: esWeb ? "Geist" : familiaMovil.sansSeminegrita,
  mono: esWeb ? "GeistMono" : familiaMovil.monoMedio,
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
  pie: { ...base("pie"), fontFamily: fuente.regular, fontWeight: "400" },
  pieFuerte: { ...base("pie"), fontFamily: fuente.medio, fontWeight: "500" },
  /** Rótulo: mono 12 en mayúsculas (cl-rotulo). */
  rotulo: { fontSize: 12, lineHeight: 17, letterSpacing: 0.72, fontFamily: fuente.mono, fontWeight: "500", textTransform: "uppercase" },
  /** Dato: Geist Mono 14/500. */
  dato: { ...base("dato"), fontFamily: fuente.mono, fontWeight: "500" },
  /** Dato pequeño: Geist Mono 12/500 (línea de juego responsable, metadatos). */
  datoPie: { fontSize: 12, lineHeight: 17, letterSpacing: 0.24, fontFamily: fuente.mono, fontWeight: "500" },
};

/** Estilo mono para cifras dentro de otro nivel (mantiene tamaño, cambia familia). */
export const mono: TextStyle = { fontFamily: fuente.mono, fontWeight: "500", fontVariant: ["tabular-nums"] };

export const margen = medida.margenMovil;

/** Alto de la barra de pestañas de la base: 64 + 20 de zona segura dibujada. */
export const ALTO_TABBAR = medida.tabbarAlto;
