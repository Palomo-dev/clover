import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export interface BarraPasosProps {
  /** Paso en curso, desde 1. */
  actual: number;
  total: number;
  /** Nombre del paso en curso («Números y precio»). */
  titulo?: string;
  /** Algo corto a la derecha («Guardado 09:41»). Con esta prop, el nombre va junto al paso: «Paso 2 de 6 · Números y precio». */
  nota?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Barra segmentada del asistente de creación (equivale a cl-pasos-barra). «Paso 2 de 6» va siempre escrito. */
export function BarraPasos({ actual, total, titulo, nota, style, testID }: BarraPasosProps) {
  const tema = useTema();
  const texto = `Paso ${actual} de ${total}`;
  return (
    <VistaConEtiqueta
      testID={testID}
      role="progressbar"
      accessible
      accessibilityLabel={titulo ? `${texto}: ${titulo}` : texto}
      accessibilityValue={{ min: 1, max: total, now: actual, text: texto }}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={actual}
      style={[{ gap: espacio[2] }, style]}
    >
      <View style={estilos.segmentos}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[
              estilos.segmento,
              {
                backgroundColor: i < actual ? color.protagonista : tema.borde,
              },
            ]}
          />
        ))}
      </View>
      {nota !== undefined ? (
        <View style={estilos.texto}>
          <Texto nivel="rotulo" style={{ flexShrink: 1, color: tema.textoSecundario }}>
            {titulo ? `${texto} · ${titulo}` : texto}
          </Texto>
          {nota ? (
            <Texto nivel="metadato" tono="secundario">
              {nota}
            </Texto>
          ) : null}
        </View>
      ) : (
        <View style={estilos.texto}>
          <Texto nivel="dato">{texto}</Texto>
          {titulo ? (
            <Texto nivel="compacto" tono="secundario" style={{ flexShrink: 1 }}>
              {titulo}
            </Texto>
          ) : null}
        </View>
      )}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  segmentos: { flexDirection: "row", gap: espacio[1] },
  segmento: { flex: 1, height: 6, borderRadius: 3 },
  texto: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3] },
});
