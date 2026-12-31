import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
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

/** Resumen de compra (equivale a cl-resumen): etiquetas en gris, valores como cifra y el total al tamaño del precio. */
export function Resumen({ filas, total, style, testID }: ResumenProps) {
  const tema = useTema();
  return (
    <View testID={testID} role="list" style={[{ gap: espacio[2] }, style]}>
      {filas.map((f) => (
        <VistaConEtiqueta key={f.etiqueta} role="listitem" accessible accessibilityLabel={`${f.etiqueta}: ${f.valor}`} style={estilos.fila}>
          <Texto nivel={f.fuerte ? "cuerpo-fuerte" : "cuerpo"} tono={f.fuerte ? "normal" : "secundario"} style={estilos.etiqueta}>
            {f.etiqueta}
          </Texto>
          <Texto nivel="dato" style={estilos.valor}>
            {f.valor}
          </Texto>
        </VistaConEtiqueta>
      ))}
      {total ? (
        <VistaConEtiqueta
          role="listitem"
          accessible
          accessibilityLabel={`${total.etiqueta}: ${total.valor}`}
          style={[estilos.fila, estilos.total, { borderTopColor: tema.borde }]}
        >
          <Texto nivel="cuerpo-fuerte" style={estilos.etiqueta}>
            {total.etiqueta}
          </Texto>
          <Texto nivel="precio" style={estilos.valor}>
            {total.valor}
          </Texto>
        </VistaConEtiqueta>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", columnGap: espacio[3] },
  // El valor nunca se corta: si no cabe al lado de su etiqueta, baja completo a la línea siguiente.
  etiqueta: { flexShrink: 1 },
  valor: { flexShrink: 1, marginLeft: "auto", textAlign: "right" },
  total: { paddingTop: espacio[3], borderTopWidth: 1 },
});
