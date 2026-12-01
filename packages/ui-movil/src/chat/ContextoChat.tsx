import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { FotoPremio } from "../rifa/FotoPremio";

export interface ContextoChatProps {
  /** Rifa de la que se habla. */
  titulo: string;
  /** "$ 80.000 · 15/01/2027", en mono. */
  detalle: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Franja con la rifa de la conversación (equivale a cl-chat__contexto). */
export function ContextoChat({ titulo, detalle, onPress, style, testID }: ContextoChatProps) {
  const tema = useTema();
  const base = [estilos.franja, { backgroundColor: tema.superficie, borderBottomColor: tema.linea }];
  const contenido = (
    <>
      <FotoPremio tono="fuerte" tamanoIcono={20} style={estilos.foto} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpo-fuerte" numberOfLines={1}>
          {titulo}
        </Texto>
        <Texto nivel="dato" tono="secundario">
          {detalle}
        </Texto>
      </View>
      {onPress ? <Icono nombre="adelante" tamano={20} color={tema.texto2} /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${detalle}`}
      accessibilityHint="Abre la rifa"
      style={(e: EstadoPulsable) => [base, estiloFoco(e, tema, -2), style]}
    >
      {contenido}
    </Pressable>
  ) : (
    <View testID={testID} accessible accessibilityLabel={`${titulo}, ${detalle}`} style={[base, style]}>
      {contenido}
    </View>
  );
}

const estilos = StyleSheet.create({
  franja: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    paddingVertical: espacio[2],
    paddingHorizontal: medida.margenMovil,
    borderBottomWidth: 1,
  },
  foto: { width: 48, height: 48, aspectRatio: undefined },
});
