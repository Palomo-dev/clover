import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface DefPestanaTexto<C extends string = string> {
  clave: C;
  etiqueta: string;
  cuenta?: number;
}

export interface PestanasProps<C extends string = string> {
  pestanas: DefPestanaTexto<C>[];
  activa: C;
  alCambiar: (clave: C) => void;
  /** Nombre accesible del grupo. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Pestañas de texto con raya inferior (equivale a cl-pestanas). La activa en negro, nunca en verde. */
export function Pestanas<C extends string = string>({ pestanas, activa, alCambiar, etiqueta, style, testID }: PestanasProps<C>) {
  const tema = useTema();
  return (
    <View testID={testID} style={[{ borderBottomWidth: 1, borderBottomColor: tema.linea }, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        role="tablist"
        accessibilityRole="tablist"
        accessibilityLabel={etiqueta}
        contentContainerStyle={estilos.fila}
      >
        {pestanas.map((p) => {
          const sel = p.clave === activa;
          return (
            <Pressable
              key={p.clave}
              role="tab"
              accessibilityRole="tab"
              accessibilityState={{ selected: sel }}
              aria-selected={sel}
              accessibilityLabel={p.cuenta !== undefined ? `${p.etiqueta}, ${p.cuenta}` : p.etiqueta}
              onPress={() => alCambiar(p.clave)}
              style={(e: EstadoPulsable) => [
                estilos.pestana,
                { borderBottomColor: sel ? tema.texto : "transparent" },
                estiloFoco(e, tema, -2),
              ]}
            >
              <Texto nivel="cuerpo-fuerte" tono={sel ? "normal" : "secundario"}>
                {p.etiqueta}
              </Texto>
              {p.cuenta !== undefined ? (
                <Texto nivel="pie" mono tono={sel ? "normal" : "secundario"}>
                  {String(p.cuenta)}
                </Texto>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", gap: espacio[5] },
  pestana: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: medida.areaTactil,
    borderBottomWidth: 2,
    marginBottom: -1,
  },
});
