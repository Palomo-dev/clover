import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, radio, sombra } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface OpcionSegmentado<C extends string = string> {
  clave: C;
  etiqueta: string;
}

export interface SegmentadoProps<C extends string = string> {
  opciones: OpcionSegmentado<C>[];
  activa: C;
  alCambiar: (clave: C) => void;
  /** Nombre accesible del grupo (role=tablist). */
  etiqueta: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Control segmentado en píldora (equivale a cl-segmentado): 48 de alto, la activa en blanco con sombra 1. */
export function Segmentado<C extends string = string>({
  opciones,
  activa,
  alCambiar,
  etiqueta,
  style,
  testID,
}: SegmentadoProps<C>) {
  const tema = useTema();
  return (
    <View
      testID={testID}
      role="tablist"
      accessibilityRole="tablist"
      accessibilityLabel={etiqueta}
      style={[estilos.grupo, { backgroundColor: tema.superficie2 }, style]}
    >
      {opciones.map((o) => {
        const sel = o.clave === activa;
        return (
          <Pressable
            key={o.clave}
            role="tab"
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            aria-selected={sel}
            onPress={() => alCambiar(o.clave)}
            style={(e: EstadoPulsable) => [
              estilos.opcion,
              sel ? [{ backgroundColor: tema.fondo }, sombra[1]] : null,
              estiloFoco(e, tema),
            ]}
          >
            <Texto nivel="cuerpo-fuerte" numberOfLines={1} tono={sel ? "normal" : "secundario"}>
              {o.etiqueta}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { flexDirection: "row", padding: espacio[1], gap: espacio[1], borderRadius: radio.pildora },
  opcion: { flex: 1, height: 40, alignItems: "center", justifyContent: "center", borderRadius: radio.pildora },
});
