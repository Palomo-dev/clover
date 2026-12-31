/**
 * Piezas internas del área «avanzados». No se exportan desde el paquete salvo los formatos.
 * Tipografía con los tokens (vía `familiaPara` de la base, que añade respaldo en la web) y formato de pesos.
 */
import type { ReactNode } from "react";
import { type StyleProp, type TextStyle } from "react-native";
import { Text } from "../base/nativo";
import { tipo, type NivelTipo } from "@clover/tokens";
import { estiloFamilia, familiaPara, useTema } from "../base";

/* ---------- Tipografía ---------- */

type Peso = "regular" | "medio" | "seminegrita";
const PESO: Record<Peso, 400 | 500 | 600> = { regular: 400, medio: 500, seminegrita: 600 };

/** Título de una pieza: familia de marca, 17/24. */
export const titular = (peso: 700 | 800 = 700): TextStyle => ({
  ...estiloFamilia(peso, "marca"),
  fontSize: 17,
  lineHeight: 24,
  letterSpacing: -0.34,
});

/** Estilo de Inter para hablar, en un nivel de la escala. */
export const sans = (nivel: Exclude<NivelTipo, "dato">, peso?: Peso): TextStyle => {
  const t = tipo[nivel];
  return {
    fontFamily: familiaPara(peso ? PESO[peso] : t.peso),
    fontSize: t.tamano,
    lineHeight: t.alturaLinea,
    letterSpacing: t.espaciadoLetras,
  };
};

/** Tamaños permitidos para la familia de marca: los de la escala más 14 (solo en mono). */
export type TamanoMono = 12 | 14 | 16 | 20 | 28;
const ALTURA_MONO: Record<TamanoMono, number> = { 12: 17, 14: 18, 16: 24, 20: 25, 28: 32 };

/** Familia de marca en seminegrita para toda cifra. */
export const mono = (tamano: TamanoMono = 14): TextStyle => ({
  fontFamily: familiaPara(600, true),
  fontSize: tamano,
  lineHeight: ALTURA_MONO[tamano],
  letterSpacing: Math.round(tamano * -0.01 * 100) / 100,
  fontVariant: ["tabular-nums"],
});

/** Un dato en una sola línea: nunca se parte ni se abrevia (sin elipsis). */
export function Dato({
  children,
  tamano = 14,
  colorTexto,
  style,
  testID,
}: {
  children: ReactNode;
  tamano?: TamanoMono;
  colorTexto?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const tema = useTema();
  return (
    <Text
      testID={testID}
      numberOfLines={1}
      ellipsizeMode="clip"
      style={[mono(tamano), { color: colorTexto ?? tema.texto, flexShrink: 0 }, style]}
    >
      {children}
    </Text>
  );
}

/* ---------- Formato ---------- */

/** Signo menos tipográfico, como en la web. Los lectores lo leen «menos». */
const MENOS = "−";

/** «1.000»: entero con punto de miles; negativos con signo menos («−2.000»). Igual que `formatoNumero` de la web. */
export const formatoNumero = (valor: number): string => {
  const n = Math.round(Math.abs(valor));
  return `${valor < 0 && n !== 0 ? MENOS : ""}${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

/** «$ 80.000»: pesos sin centavos, con punto de miles. Negativos: «−$ 2.000.000». Igual que en la web. */
export const formatoPesos = (valor: number): string => {
  const n = Math.round(Math.abs(valor));
  return `${valor < 0 && n !== 0 ? MENOS : ""}$ ${formatoNumero(n)}`;
};

/** Para un dato dentro de una frase: cambia los espacios por espacios duros para que nunca se parta. */
export const sinCorte = (texto: string): string => texto.replace(/ /g, " ");

/* ---------- Juego responsable ---------- */

/** Línea de juego responsable (equivale a `cl-responsable`). Interna mientras la base no publique `LineaResponsable`. */
export function LineaResponsableInterna({ children = "Juega con responsabilidad · +18 · Aplican condiciones" }: { children?: string }) {
  const tema = useTema();
  return <Text style={[mono(12), { color: tema.textoTerciario, textAlign: "center" }]}>{children}</Text>;
}
