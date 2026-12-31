import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { color, esquina, sombra } from "@clover/tokens";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { Icono } from "../base/Icono";
import { Ilustracion } from "../base/Ilustracion";
import { Texto } from "../base/Texto";
import { ProveedorTema } from "../base/tema";

export interface TarjetaInteresProps {
  categoria: NombreCategoria;
  /** «Motos», «Deportes y bicis». */
  texto: string;
  elegida: boolean;
  alAlternar: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Losa de un interés (equivale a cl-interes): su dibujo, su nombre y la marca. Elegida, a Verde Trébol pleno. */
export function TarjetaInteres({ categoria, texto, elegida, alAlternar, style, testID }: TarjetaInteresProps) {
  return (
    <ProveedorTema nombre={elegida ? "trebol" : "claro"}>
      <Pressable
        testID={testID}
        onPress={alAlternar}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: elegida }}
        accessibilityLabel={texto}
        style={({ pressed }) => [estilos.losa, esquina.tarjeta, sombra.tarjeta, { backgroundColor: elegida ? color.protagonista : color.lienzo, opacity: pressed ? 0.85 : 1 }, style]}
      >
        <View style={estilos.arriba}>
          <Ilustracion categoria={categoria} sobreTrebol={elegida} />
          <View style={[estilos.marca, elegida ? estilos.marcada : null]}>{elegida ? <Icono nombre="check" tamano={16} color={color.lienzo} /> : null}</View>
        </View>
        <Texto nivel="h3" numberOfLines={2} style={estilos.nombre}>
          {texto}
        </Texto>
      </Pressable>
    </ProveedorTema>
  );
}

const estilos = StyleSheet.create({
  losa: { minHeight: 100, justifyContent: "space-between", gap: 4, paddingVertical: 12, paddingLeft: 14, paddingRight: 12 },
  arriba: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  marca: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#C4CFC9" },
  marcada: { borderWidth: 0, backgroundColor: color.estructura },
  nombre: { fontSize: 15, lineHeight: 18 },
});
