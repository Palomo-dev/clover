import { ProveedorTema, sinRecorte, traducirHijos, useTema, useTraduccion } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { Text, type AccessibilityRole, type StyleProp, type TextProps, type TextStyle } from "react-native";
import { estilosTexto, type NivelTexto } from "../tema";

export { ProveedorTema, useTema };

export interface PropsTexto extends TextProps {
  nivel?: NivelTexto;
  /** «2» = gris de apoyo; «3» = deshabilitado; «verde» = Verde Pino (Menta sobre oscuro); «error» = alerta. */
  tono?: "1" | "2" | "3" | "verde" | "error";
  alineacion?: "left" | "center" | "right";
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
}

const ROLES: Partial<Record<NivelTexto, AccessibilityRole>> = { display: "header", h1: "header", h2: "header" };

/** Texto de Clover: solo los niveles de la escala. Los títulos se anuncian como encabezado. */
export function Texto({ nivel = "cuerpo", tono = "1", alineacion, style, accessibilityRole, children, ...resto }: PropsTexto) {
  const tema = useTema();
  const traducir = useTraduccion();
  const colorTono =
    tono === "2"
      ? tema.textoTerciario
      : tono === "3"
        ? tema.textoDeshabilitado
        : tono === "verde"
          ? tema.textoSecundario
          : tono === "error"
            ? tema.alertaTexto
            : tema.texto;
  return (
    <Text
      accessibilityRole={accessibilityRole ?? ROLES[nivel]}
      maxFontSizeMultiplier={1.6}
      style={sinRecorte([estilosTexto[nivel], { color: colorTono }, alineacion ? { textAlign: alineacion } : null, style])}
      {...resto}
    >
      {traducirHijos(children, traducir)}
    </Text>
  );
}
