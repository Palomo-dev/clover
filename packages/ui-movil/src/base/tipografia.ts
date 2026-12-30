import { Platform, StyleSheet, type StyleProp, type TextStyle } from "react-native";
import { familia, familiaMovil, tipo, type NivelTipo, type Peso } from "@clover/tokens";

/**
 * Niveles de Texto. `tecnico` (monoespaciada del sistema) es solo para huellas y códigos largos.
 * `display`, `h3` y `pie` son de 2025: usa `monumental`, `h2` y `metadato`.
 */
export type NivelTexto = NivelTipo | "cuerpo-fuerte" | "rotulo" | "tecnico";

type FamiliaTexto = "marca" | "texto";

/** En la web (react-native-web) va un respaldo mientras carga la fuente; en nativo el nombre debe ser exacto. */
const conRespaldo = (nombre: string): string => (Platform.OS === "web" ? `"${nombre}", system-ui, sans-serif` : nombre);

const marca = (peso: number): string =>
  peso >= 800 ? familiaMovil.marcaExtra : peso >= 700 ? familiaMovil.marcaNegrita : familiaMovil.marcaSeminegrita;
const texto = (peso: number): string =>
  peso >= 600 ? familiaMovil.textoSeminegrita : peso >= 500 ? familiaMovil.textoMedio : familiaMovil.textoRegular;

/**
 * Familia y peso listos para un `style`. En iOS el texto va con la fuente del sistema (SF Pro), que se pide
 * dejando `fontFamily` sin poner y usando `fontWeight`. En lo demás cada peso es su propia familia.
 */
export function estiloFamilia(peso: Peso, cual: FamiliaTexto = "texto"): TextStyle {
  if (cual === "marca") return { fontFamily: conRespaldo(marca(peso)), fontVariant: ["tabular-nums"] };
  if (Platform.OS === "ios") return { fontWeight: String(peso) as TextStyle["fontWeight"], fontVariant: ["tabular-nums"] };
  return { fontFamily: conRespaldo(texto(peso)), fontVariant: ["tabular-nums"] };
}

/** @deprecated usa `estiloFamilia(peso, "marca" | "texto")`: en iOS el texto es la fuente del sistema y no tiene nombre. */
export function familiaPara(peso: Peso, mono = false): string {
  return conRespaldo(mono ? marca(peso) : texto(peso));
}

/** Estilo de un nivel de la escala. `mono` pone cualquier nivel en la familia de marca (cifras). */
export function estiloTexto(nivel: NivelTexto = "cuerpo", mono = false): TextStyle {
  if (nivel === "tecnico") {
    return {
      fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: familia.tecnica }),
      fontSize: tipo.compacto.tamano,
      lineHeight: tipo.compacto.alturaLinea,
    };
  }
  const base = nivel === "rotulo" ? "metadato" : nivel === "cuerpo-fuerte" ? "cuerpo" : nivel;
  const t = tipo[base];
  const enMarca = mono || t.familia === "marca";
  const peso: Peso = nivel === "cuerpo-fuerte" ? 600 : enMarca && t.peso < 600 ? 600 : t.peso;
  return {
    ...estiloFamilia(peso, enMarca ? "marca" : "texto"),
    fontSize: t.tamano,
    lineHeight: t.alturaLinea,
    letterSpacing: t.espaciadoLetras,
  };
}

/** Con el renglón más bajo que esto respecto a la letra, la cola de la «g» y la «p» se sale de su caja. */
const RENGLON_APRETADO = 1.25;

/**
 * Android corta lo que se sale del renglón: la cola de la «g» y la «p» en los títulos, que van con el interlineado
 * apretado. No basta con `overflow: visible`, porque junto a un botón lo corta igual: la caja crece por dentro lo que
 * mide la cola y se devuelve lo mismo por fuera, así nada de alrededor se mueve.
 */
export function sinRecorte(estilo: StyleProp<TextStyle>): StyleProp<TextStyle> {
  if (Platform.OS !== "android") return estilo;
  const e = StyleSheet.flatten(estilo) ?? {};
  const base: TextStyle = { overflow: "visible" };
  if (!e.fontSize || !e.lineHeight || e.lineHeight >= e.fontSize * RENGLON_APRETADO || e.height !== undefined) return [base, estilo];
  const relleno = e.paddingBottom ?? e.paddingVertical ?? e.padding ?? 0;
  const margen = e.marginBottom ?? e.marginVertical ?? e.margin ?? 0;
  if (typeof relleno !== "number" || typeof margen !== "number") return [base, estilo];
  const cola = Math.ceil(e.fontSize / 5);
  return [base, estilo, { paddingBottom: relleno + cola, marginBottom: margen - cola }];
}

/** Cifra (familia de marca, tabular) al nivel que se pida. */
export const estiloDato = (nivel: Exclude<NivelTexto, "rotulo" | "cuerpo-fuerte" | "tecnico"> = "dato"): TextStyle =>
  estiloTexto(nivel, true);
