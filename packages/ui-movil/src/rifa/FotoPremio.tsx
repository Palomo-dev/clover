import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina } from "@clover/tokens";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";

export type ProporcionFoto = "4:3" | "1:1" | "16:9" | "16:10";

export interface FotoPremioProps {
  /** `16:10` es un añadido móvil (la destacada). */
  proporcion?: ProporcionFoto;
  /** Nota visible en mono («FOTO DEL PREMIO»), como en la web. */
  etiqueta?: string;
  /** Foto real del premio (URL). Nunca fotos de terceros. */
  imagen?: string;
  /** Texto accesible de la foto; sin él, es decorativa. */
  alt?: string;
  /** Añadido móvil: tamaño del ícono de premio. */
  tamanoIcono?: TamanoIcono;
  /** Añadido móvil: gris 200 (dentro de tarjetas grises). */
  tono?: "normal" | "fuerte";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const RAZON: Record<ProporcionFoto, number> = { "4:3": 4 / 3, "1:1": 1, "16:9": 16 / 9, "16:10": 16 / 10 };

/** Marcador gris de la foto del premio (equivale a cl-foto). Nunca fotos de terceros. */
export function FotoPremio({
  proporcion = "1:1",
  etiqueta,
  imagen,
  alt,
  tamanoIcono = 32,
  tono = "normal",
  style,
  testID,
}: FotoPremioProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  const fondo = enNegativo ? color.neutro[800] : tono === "fuerte" ? color.neutro[200] : tema.superficie2;
  return (
    <View
      testID={testID}
      accessible={Boolean(alt)}
      accessibilityRole={alt ? "image" : undefined}
      accessibilityLabel={alt}
      style={[estilos.foto, esquina.s, { aspectRatio: RAZON[proporcion], backgroundColor: fondo }, style]}
    >
      {imagen ? (
        <Image source={{ uri: imagen }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Icono nombre="premio" tamano={tamanoIcono} color={enNegativo ? color.neutro[400] : tema.texto2} />
      )}
      {etiqueta && !imagen ? (
        <Texto nivel="pie" mono tono="secundario" numberOfLines={1} style={estilos.nota}>
          {etiqueta}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  foto: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  nota: { position: "absolute", left: 8, right: 8, bottom: 6, letterSpacing: 0.48 },
});
