import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { anchoEnEm, espacio, tipo } from "@clover/tokens";
import { Texto } from "./Texto";
import { estiloFamilia } from "./tipografia";

export interface CifraMonumentalProps {
  /** Cifra completa y ya formateada: «0427», «$ 32.000.000». Nunca abreviada. */
  valor: string;
  /** Qué es la cifra: «Tu número», «Recaudo del mes». Va encima. */
  etiqueta?: string;
  /** Línea de apoyo debajo. */
  detalle?: string;
  /** «numero», el del boleto, llega a 104; «monumental», a 56; «precio», a 28. */
  tamano?: "monumental" | "numero" | "precio";
  /** `verde`: Pino (Menta sobre oscuro), para lo que viene o se está armando. */
  tono?: "normal" | "verde";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** El número del boleto: lo más grande de la app. */
const NUMERO = { tamano: 104, trackingEm: -0.05 } as const;

/** Tamaño más grande con que la cifra cabe en una línea. */
export const tamanoQueCabe = (cifra: string, ancho: number, tope: number, trackingEm = 0): number =>
  ancho > 0 ? Math.min(tope, Math.floor(ancho / anchoEnEm(cifra, trackingEm))) : tope;

/** Cifra que llena el ancho disponible sin partirse ni salirse, también con el texto del sistema agrandado. */
export function CifraMonumental({ valor, etiqueta, detalle, tamano = "monumental", tono = "normal", style, testID }: CifraMonumentalProps) {
  const [ancho, setAncho] = useState(0);
  const base = tamano === "precio" ? tipo.h1 : tamano === "numero" ? NUMERO : tipo.monumental;
  const t = tamanoQueCabe(valor, ancho, base.tamano, base.trackingEm);
  return (
    <View
      testID={testID}
      onLayout={(e) => setAncho(Math.floor(e.nativeEvent.layout.width))}
      style={[{ gap: espacio[1], alignSelf: "stretch" }, style]}
    >
      {etiqueta ? <Texto nivel="metadato" tono="verde">{etiqueta}</Texto> : null}
      <Texto
        nivel="monumental"
        tono={tono}
        accessibilityRole="text"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          estiloFamilia(800, "marca"),
          {
            fontSize: t,
            lineHeight: Math.ceil(t * (tamano === "numero" ? 1 : 1.1)),
            letterSpacing: Math.round(t * base.trackingEm * 100) / 100,
          },
        ]}
      >
        {valor}
      </Texto>
      {detalle ? <Texto nivel="compacto" tono="verde">{detalle}</Texto> : null}
    </View>
  );
}
