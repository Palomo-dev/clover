import { type ReactNode } from "react";
import { Text, type TextProps, type TextStyle } from "react-native";
import { claro, estilosTexto, mono as estiloMono, negativo, type NivelTexto } from "../tema";

export type Tono = "primario" | "secundario" | "verde" | "error" | "deshabilitado" | "sobreTinta" | "sobreTinta2";

const colores: Record<Tono, string> = {
  primario: claro.texto,
  secundario: claro.texto2,
  verde: claro.textoVerde,
  error: claro.error,
  deshabilitado: claro.texto3,
  sobreTinta: negativo.texto,
  sobreTinta2: negativo.texto2,
};

export interface PropsTexto extends TextProps {
  nivel?: NivelTexto;
  tono?: Tono;
  /** Cifras en Geist Mono 500, sin cambiar el tamaño del nivel. */
  mono?: boolean;
  centrado?: boolean;
  children?: ReactNode;
}

/** Texto de Clover. Los títulos llevan rol de encabezado para el lector de pantalla. */
export function Texto({ nivel = "cuerpo", tono = "primario", mono, centrado, style, children, ...resto }: PropsTexto) {
  const esTitulo = nivel === "display" || nivel === "h1" || nivel === "h2" || nivel === "h3";
  const estilo: TextStyle[] = [estilosTexto[nivel], { color: colores[tono] }];
  if (mono) estilo.push(estiloMono);
  if (centrado) estilo.push({ textAlign: "center" });
  return (
    <Text accessibilityRole={esTitulo ? "header" : undefined} style={[estilo, style]} {...resto}>
      {children}
    </Text>
  );
}

/** Cifra en línea dentro de un Texto: `<Texto>Pagas <Cifra>$ 18.240.000</Cifra></Texto>`. */
export function Cifra({ children, style, ...resto }: TextProps) {
  return (
    <Text style={[estiloMono, style]} {...resto}>
      {children}
    </Text>
  );
}

/** Texto en negrita dentro de otro Texto. */
export function Fuerte({ children, style, ...resto }: TextProps) {
  return (
    <Text style={[{ fontFamily: estilosTexto.cuerpoFuerte.fontFamily, fontWeight: "600" }, style]} {...resto}>
      {children}
    </Text>
  );
}
