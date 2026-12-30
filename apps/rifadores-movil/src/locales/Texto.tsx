import { ProveedorTema, sinRecorte, traducirHijos, useTema, useTraduccion } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { Text, type AccessibilityRole, type TextProps } from "react-native";
import { estilosTexto, fuerte, mono as estiloMono, negativo, type NivelTexto } from "../tema";

export { ProveedorTema, useTema };

/** `secundario` = gris de apoyo; `verde` = Pino (Menta sobre oscuro). Los `sobreTinta` son para negro o Pino a mano. */
export type Tono = "primario" | "secundario" | "verde" | "error" | "deshabilitado" | "sobreTinta" | "sobreTinta2";

export interface PropsTexto extends TextProps {
  nivel?: NivelTexto;
  tono?: Tono;
  /** Cifra en la familia de marca, sin cambiar el tamaño del nivel. */
  mono?: boolean;
  centrado?: boolean;
  children?: ReactNode;
}

const ROLES: Partial<Record<NivelTexto, AccessibilityRole>> = { display: "header", h1: "header", h2: "header", h3: "header" };

/** Texto de Clover: solo los niveles de la escala. Los títulos se anuncian como encabezado. */
export function Texto({ nivel = "cuerpo", tono = "primario", mono, centrado, style, accessibilityRole, accessibilityLabel, children, ...resto }: PropsTexto) {
  const tema = useTema();
  const traducir = useTraduccion();
  const colores: Record<Tono, string> = {
    primario: tema.texto,
    secundario: tema.textoTerciario,
    verde: tema.textoSecundario,
    error: tema.alertaTexto,
    deshabilitado: tema.textoDeshabilitado,
    sobreTinta: negativo.texto,
    sobreTinta2: negativo.textoTerciario,
  };
  return (
    <Text
      accessibilityRole={accessibilityRole ?? ROLES[nivel]}
      maxFontSizeMultiplier={1.6}
      accessibilityLabel={accessibilityLabel && traducir ? traducir(accessibilityLabel) : accessibilityLabel}
      style={sinRecorte([estilosTexto[nivel], mono ? estiloMono : null, { color: colores[tono] }, centrado ? { textAlign: "center" } : null, style])}
      {...resto}
    >
      {traducirHijos(children, traducir)}
    </Text>
  );
}

/** Cifra en línea dentro de un Texto: `<Texto>Pagas <Cifra>$ 18.240.000</Cifra></Texto>`. */
export function Cifra({ style, ...resto }: TextProps) {
  return <Text style={[estiloMono, style]} {...resto} />;
}

/** Texto en seminegrita dentro de otro Texto. */
export function Fuerte({ style, ...resto }: TextProps) {
  return <Text style={[fuerte, style]} {...resto} />;
}
