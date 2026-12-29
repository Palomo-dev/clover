import { Platform, type TextStyle } from "react-native";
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

/** Cifra (familia de marca, tabular) al nivel que se pida. */
export const estiloDato = (nivel: Exclude<NivelTexto, "rotulo" | "cuerpo-fuerte" | "tecnico"> = "dato"): TextStyle =>
  estiloTexto(nivel, true);
