import { createContext, useContext, type ReactNode } from "react";
import { Text, type AccessibilityRole, type StyleProp, type TextProps, type TextStyle } from "react-native";
import { claro, estilosTexto, type NivelTexto, type Tema } from "../tema";

/** Tema activo (claro o negativo) para que el texto y los íconos tomen su color sin pasarlo a mano. */
export const ContextoTema = createContext<Tema>(claro);
export const useTema = (): Tema => useContext(ContextoTema);

export function ProveedorTema({ tema, children }: { tema: Tema; children: ReactNode }) {
  return <ContextoTema.Provider value={tema}>{children}</ContextoTema.Provider>;
}

export interface PropsTexto extends TextProps {
  nivel?: NivelTexto;
  /** «2» = texto secundario; «verde» = Verde Texto (solo sobre blanco); «error» = rojo de formulario. */
  tono?: "1" | "2" | "3" | "verde" | "error";
  alineacion?: "left" | "center" | "right";
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
}

const ROLES: Partial<Record<NivelTexto, AccessibilityRole>> = { display: "header", h1: "header", h2: "header" };

/** Texto de Clover: solo los niveles de la escala del manual. Los títulos se anuncian como encabezado. */
export function Texto({ nivel = "cuerpo", tono = "1", alineacion, style, accessibilityRole, ...resto }: PropsTexto) {
  const tema = useTema();
  const colorTono =
    tono === "2" ? tema.texto2 : tono === "3" ? tema.texto3 : tono === "verde" ? tema.textoVerde : tono === "error" ? tema.error : tema.texto;
  return (
    <Text
      accessibilityRole={accessibilityRole ?? ROLES[nivel]}
      maxFontSizeMultiplier={1.6}
      style={[estilosTexto[nivel], { color: colorTono }, alineacion ? { textAlign: alineacion } : null, style]}
      {...resto}
    />
  );
}
