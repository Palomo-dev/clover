import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export interface FilaResumen {
  etiqueta: string;
  /** Ya formateado: "$ 160.000", "0427 · 0428". */
  valor: string;
  fuerte?: boolean;
}

export interface ResumenProps {
  filas: FilaResumen[];
  total?: { etiqueta: string; valor: string };
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Resumen de compra (equivale a cl-resumen): etiquetas en gris, valores en mono; total en 20. */
export function Resumen({ filas, total, style, testID }: ResumenProps) {
  const tema = useTema();
  return (
    <View testID={testID} role="list" style={[{ gap: espacio[2] }, style]}>
      {filas.map((f) => (
        <View key={f.etiqueta} role="listitem" accessible accessibilityLabel={`${f.etiqueta}: ${f.valor}`} style={estilos.fila}>
          <Texto nivel={f.fuerte ? "cuerpo-fuerte" : "cuerpo"} tono={f.fuerte ? "normal" : "secundario"} style={{ flex: 1 }}>
            {f.etiqueta}
          </Texto>
          <Texto nivel="dato" numberOfLines={1} style={{ textAlign: "right" }}>
            {f.valor}
          </Texto>
        </View>
      ))}
      {total ? (
        <View
          role="listitem"
          accessible
          accessibilityLabel={`${total.etiqueta}: ${total.valor}`}
          style={[estilos.fila, estilos.total, { borderTopColor: tema.linea }]}
        >
          <Texto nivel="cuerpo-fuerte" style={{ flex: 1 }}>
            {total.etiqueta}
          </Texto>
          <Texto nivel="h3" mono>
            {total.valor}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[3] },
  total: { paddingTop: espacio[3], borderTopWidth: 1 },
});
