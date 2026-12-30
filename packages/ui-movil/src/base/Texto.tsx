import { Platform, Text, type TextProps } from "react-native";
import { useTema } from "./tema";
import { estiloTexto, sinRecorte, type NivelTexto } from "./tipografia";
import { traducirHijos, useTraduccion } from "./traduccion";

export type TonoTexto = "normal" | "secundario" | "verde" | "error";

export interface TextoProps extends TextProps {
  /** Nivel de la escala (equivale a cl-monumental … cl-legal). `tecnico` solo para huellas y códigos largos. */
  nivel?: NivelTexto;
  /** Cifra en la familia de marca al tamaño del nivel (precios, fechas, números, códigos cortos). */
  mono?: boolean;
  /** `secundario` es el gris de metadatos; `verde`, Verde Pino (Menta sobre oscuro) para subtítulos y datos. */
  tono?: TonoTexto;
  centrado?: boolean;
  /** En la web reparte las líneas (text-wrap: balance). En iOS y Android no tiene efecto. */
  balanceado?: boolean;
}

/**
 * Texto de Clover: aplica la escala estricta, la familia según el peso y el color del tema.
 * Los títulos (h1, h2 y los viejos display y h3) se anuncian como encabezado.
 * Las cifras no se encogen dentro de una fila: nunca se parten ni se abrevian.
 */
export function Texto({
  nivel = "cuerpo",
  mono = false,
  tono = "normal",
  centrado = false,
  balanceado = false,
  style,
  accessibilityRole,
  children,
  ...resto
}: TextoProps) {
  const tema = useTema();
  const traducir = useTraduccion();
  const color =
    tono === "secundario"
      ? tema.textoTerciario
      : tono === "verde" || (nivel === "rotulo" && tono === "normal")
        ? tema.textoSecundario
        : tono === "error"
          ? tema.alertaTexto
          : tema.texto;
  const esTitulo = nivel === "display" || nivel === "h1" || nivel === "h2" || nivel === "h3";
  const esDato = mono || nivel === "dato" || nivel === "precio" || nivel === "monumental";
  return (
    <Text
      accessibilityRole={accessibilityRole ?? (esTitulo ? "header" : undefined)}
      style={sinRecorte([
        estiloTexto(nivel, mono),
        { color },
        esDato ? { flexShrink: 0 } : null,
        centrado ? { textAlign: "center" } : null,
        balanceado && Platform.OS === "web" ? ({ textWrap: "balance" } as object) : null,
        style,
      ])}
      {...resto}
    >
      {traducirHijos(children, traducir)}
    </Text>
  );
}
