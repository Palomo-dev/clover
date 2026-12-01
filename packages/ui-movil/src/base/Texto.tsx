import { Platform, Text, type TextProps } from "react-native";
import { useTema } from "./tema";
import { estiloTexto, type NivelTexto } from "./tipografia";

export type TonoTexto = "normal" | "secundario" | "verde" | "error";

export interface TextoProps extends TextProps {
  /** Nivel de la escala (equivale a cl-display … cl-dato, cl-cuerpo-fuerte y cl-rotulo). */
  nivel?: NivelTexto;
  /** Geist Mono 500 al tamaño del nivel: para todo dato (precios, fechas, números, códigos). */
  mono?: boolean;
  /** `verde` usa el verde de texto del tema (#00804A en papel, Verde Trébol en negativo). */
  tono?: TonoTexto;
  centrado?: boolean;
  /** En la web reparte las líneas (text-wrap: balance). En iOS y Android no tiene efecto. */
  balanceado?: boolean;
}

/**
 * Texto de Clover: aplica la escala estricta, la familia según el peso y el color del tema.
 * Los títulos (display, h1, h2, h3) se anuncian como encabezado.
 * Los datos (mono) no se encogen dentro de una fila: nunca se parten ni se abrevian.
 */
export function Texto({
  nivel = "cuerpo",
  mono = false,
  tono = "normal",
  centrado = false,
  balanceado = false,
  style,
  accessibilityRole,
  ...resto
}: TextoProps) {
  const tema = useTema();
  const color =
    tono === "secundario" || (nivel === "rotulo" && tono === "normal")
      ? tema.texto2
      : tono === "verde"
        ? tema.textoVerde
        : tono === "error"
          ? tema.error
          : tema.texto;
  const esTitulo = nivel === "display" || nivel === "h1" || nivel === "h2" || nivel === "h3";
  const esDato = mono || nivel === "dato";
  return (
    <Text
      accessibilityRole={accessibilityRole ?? (esTitulo ? "header" : undefined)}
      style={[
        estiloTexto(nivel, mono),
        { color },
        esDato ? { flexShrink: 0 } : null,
        centrado ? { textAlign: "center" } : null,
        balanceado && Platform.OS === "web" ? ({ textWrap: "balance" } as object) : null,
        style,
      ]}
      {...resto}
    />
  );
}
