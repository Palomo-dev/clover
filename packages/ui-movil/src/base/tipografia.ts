import { Platform, type TextStyle } from "react-native";
import { familiaMovil, tipo, type NivelTipo } from "@clover/tokens";

/** Niveles de Texto: los siete de la escala más «cuerpo-fuerte» y «rotulo», como las clases cl-*. */
export type NivelTexto = NivelTipo | "cuerpo-fuerte" | "rotulo";

type Peso = 400 | 500 | 600;

/**
 * En la web (react-native-web) se añade un respaldo por si Geist aún no carga;
 * en iOS y Android el nombre debe ser exacto (un peso por familia).
 */
const conRespaldo = (familia: string, mono: boolean): string =>
  Platform.OS === "web"
    ? `"${familia}", ${mono ? "ui-monospace, monospace" : "system-ui, sans-serif"}`
    : familia;

/** Familia registrada para un peso. Geist Mono solo existe en 500. */
export function familiaPara(peso: Peso, mono = false): string {
  if (mono) return conRespaldo(familiaMovil.monoMedio, true);
  const familia =
    peso === 600 ? familiaMovil.sansSeminegrita : peso === 500 ? familiaMovil.sansMedio : familiaMovil.sansRegular;
  return conRespaldo(familia, false);
}

/** Tracking del manual en px absolutos. Mono lleva 0,02 em (0,06 em en rótulos). */
const tracking = (tamano: number, em: number): number => Math.round(tamano * em * 100) / 100;

/**
 * Estilo de texto de la escala estricta (64, 40, 28, 20, 16, 12; 14 solo en mono).
 * Nunca usa `fontWeight`: en React Native cada peso es su propia familia.
 */
export function estiloTexto(nivel: NivelTexto = "cuerpo", mono = false): TextStyle {
  if (nivel === "rotulo") {
    return {
      fontFamily: familiaPara(500, true),
      fontSize: tipo.pie.tamano,
      lineHeight: tipo.pie.alturaLinea,
      letterSpacing: tracking(tipo.pie.tamano, 0.06),
      textTransform: "uppercase",
    };
  }
  if (nivel === "cuerpo-fuerte") {
    return {
      fontFamily: familiaPara(mono ? 500 : 600, mono),
      fontSize: tipo.cuerpo.tamano,
      lineHeight: tipo.cuerpo.alturaLinea,
      letterSpacing: mono ? tracking(tipo.cuerpo.tamano, 0.02) : 0,
    };
  }
  const t = tipo[nivel];
  const esMono = mono || t.mono;
  return {
    fontFamily: familiaPara(t.peso, esMono),
    fontSize: t.tamano,
    lineHeight: t.alturaLinea,
    letterSpacing: esMono ? tracking(t.tamano, 0.02) : t.espaciadoLetras,
    ...(esMono ? { fontVariant: ["tabular-nums"] as TextStyle["fontVariant"] } : null),
  };
}

/** Atajo: texto de dato (Geist Mono 500) al tamaño de la escala que se pida. */
export const estiloDato = (nivel: Exclude<NivelTexto, "rotulo" | "cuerpo-fuerte"> = "dato"): TextStyle =>
  estiloTexto(nivel, true);
