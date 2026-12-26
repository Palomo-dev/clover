/**
 * Tema de la app: los tokens de `@clover/tokens` y los niveles de texto de la app, resueltos con las fuentes
 * del sistema compartido (`@clover/ui-movil`). Aquí no hay colores ni medidas propias.
 */
import type { TextStyle } from "react-native";
import { color, esquina, espacio, luz, medida, radio, sombra, temas, tipo, type Tema } from "@clover/tokens";
import { conLuz, estiloFamilia, estiloTexto } from "@clover/ui-movil";

export { color, conLuz, esquina, espacio, estiloFamilia, luz, medida, radio, sombra, temas, tipo };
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

export const estilosTexto: Record<NivelTexto, TextStyle> = {
  display: estiloTexto("monumental"),
  h1: estiloTexto("h1"),
  h2: estiloTexto("h2"),
  /** Título de tarjeta: 17/22 en la familia de marca. */
  h3: { ...estiloFamilia(700, "marca"), fontSize: 17, lineHeight: 22, letterSpacing: -0.34 },
  cuerpo: estiloTexto("cuerpo"),
  cuerpoFuerte: estiloTexto("cuerpo-fuerte"),
  /** Apoyo: 14/20. */
  pie: { ...estiloFamilia(500), fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  pieFuerte: { ...estiloFamilia(600), fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  /** Etiqueta pequeña, en frase normal. */
  rotulo: { ...estiloFamilia(600), fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  /** Dato: precios, fechas, números y códigos cortos. */
  dato: { ...estiloFamilia(700, "marca"), fontSize: 16, lineHeight: 22, letterSpacing: -0.16 },
  datoPie: { ...estiloFamilia(500), fontSize: 12, lineHeight: 16, letterSpacing: 0 },
};

/** Cifra dentro de otro nivel: mantiene el tamaño y cambia a la familia de marca. */
export const mono: TextStyle = estiloFamilia(700, "marca");
/** Texto en seminegrita dentro de otro nivel. */
export const fuerte: TextStyle = estiloFamilia(600);

export const margen = medida.margenMovil;
