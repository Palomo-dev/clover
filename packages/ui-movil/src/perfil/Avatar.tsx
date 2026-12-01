import { Image, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { familiaPara, type NivelTexto } from "../base/tipografia";

export type TamanoAvatar = 32 | 40 | 48 | 64 | 72;

export interface AvatarProps {
  nombre: string;
  /** 72 es un añadido móvil (cl-avatar--l del diseño). */
  tamano?: TamanoAvatar;
  /** URL de la foto; sin ella van las iniciales. */
  imagen?: string;
  /** Rifadores y empresas llevan esquina ganadora; personas, redondo. */
  rifador?: boolean;
  /** Iniciales propias; por defecto salen del nombre. */
  iniciales?: string;
  /** Oculto al lector de pantalla (cuando el nombre ya está escrito al lado). */
  decorativo?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Iniciales: primeras letras de las dos primeras palabras con mayúscula («Motos del Valle S.A.S.» → «MV»). */
export const iniciales = (nombre: string): string =>
  nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑÜ]/.test(p) && !p.includes("."))
    .slice(0, 2)
    .map((p) => p[0])
    .join("") || nombre.slice(0, 1).toUpperCase();

const NIVEL: Record<TamanoAvatar, NivelTexto> = { 32: "pie", 40: "cuerpo-fuerte", 48: "cuerpo-fuerte", 64: "h3", 72: "h3" };

/** Avatar (equivale a cl-avatar): gris 200 con iniciales en tinta, o la foto. */
export function Avatar({
  nombre,
  tamano = 40,
  imagen,
  rifador = false,
  iniciales: propias,
  decorativo = false,
  style,
  testID,
}: AvatarProps) {
  const forma = rifador ? (tamano >= 64 ? esquina.m : esquina.s) : { borderRadius: tamano / 2 };
  return (
    <View
      testID={testID}
      accessible={!decorativo}
      accessibilityRole={decorativo ? undefined : "image"}
      accessibilityLabel={decorativo ? undefined : nombre}
      accessibilityElementsHidden={decorativo}
      importantForAccessibility={decorativo ? "no-hide-descendants" : "yes"}
      style={[
        { width: tamano, height: tamano, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: color.neutro[200] },
        forma,
        style,
      ]}
    >
      {imagen ? (
        <Image source={{ uri: imagen }} style={{ width: tamano, height: tamano }} accessibilityIgnoresInvertColors />
      ) : (
        <Texto
          nivel={NIVEL[tamano]}
          style={[{ color: color.tinta }, tamano === 32 ? { fontFamily: familiaPara(600) } : null]}
          importantForAccessibility="no"
        >
          {propias ?? iniciales(nombre)}
        </Texto>
      )}
    </View>
  );
}
