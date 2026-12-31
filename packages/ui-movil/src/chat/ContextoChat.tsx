import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import { espacio, esquina, medida } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { useReducirMovimiento } from "../base/movimiento";
import { FotoPremio } from "../rifa/FotoPremio";

export interface ContextoChatProps {
  /** Rifa de la que se habla. */
  titulo: string;
  /** "$ 80.000 · 15/01/2027", en la familia de marca. */
  detalle: string;
  /** Miniatura del premio, de 48. Por defecto, el marcador. */
  foto?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Franja con la rifa de la conversación (equivale a cl-chat__contexto): superficie hundida, sin líneas. */
export function ContextoChat({ titulo, detalle, foto, onPress, style, testID }: ContextoChatProps) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const base = [estilos.franja, { backgroundColor: tema.superficieHundida }];
  const contenido = (
    <>
      {foto ? <View style={[estilos.foto, esquina.celda, { overflow: "hidden" }]}>{foto}</View> : <FotoPremio style={estilos.foto} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpo-fuerte" numberOfLines={1}>
          {titulo}
        </Texto>
        <Texto nivel="dato" tono="secundario">
          {detalle}
        </Texto>
      </View>
      {onPress ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${detalle}`}
      accessibilityHint="Abre la rifa"
      style={(e: EstadoPulsable) => [base, estiloPulsado(e, reducir), estiloFoco(e, tema, -2), style]}
    >
      {contenido}
    </Pressable>
  ) : (
    <VistaConEtiqueta testID={testID} accessible accessibilityLabel={`${titulo}, ${detalle}`} style={[base, style]}>
      {contenido}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  franja: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    paddingVertical: espacio[2],
    paddingHorizontal: medida.margenMovil,
  },
  foto: { width: 48, height: 48, aspectRatio: undefined },
});
