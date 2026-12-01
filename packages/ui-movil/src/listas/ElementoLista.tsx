import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface ElementoListaProps {
  titulo: string;
  detalle?: string;
  /** Dato a la derecha, en mono y completo ("$ 160.000"). */
  dato?: string;
  icono?: NombreIcono;
  /** Lo que va al final (Interruptor, Etiqueta…). Si hay onPress y no hay final, va la flecha. */
  final?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Fila de lista de al menos 56 px (equivale a cl-lista__fila). */
export function ElementoLista({ titulo, detalle, dato, icono, final, onPress, style, testID }: ElementoListaProps) {
  const tema = useTema();
  const contenido = (
    <>
      {icono ? <Icono nombre={icono} tamano={24} /> : null}
      <View style={estilos.texto}>
        <Texto>{titulo}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {dato ? <Texto nivel="dato">{dato}</Texto> : null}
      {final ?? (onPress ? <Icono nombre="adelante" tamano={20} color={tema.texto2} /> : null)}
    </>
  );
  const base = [estilos.fila, { borderBottomColor: tema.linea }];
  return onPress ? (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[titulo, detalle, dato].filter(Boolean).join(", ")}
      onPress={onPress}
      style={(e: EstadoPulsable) => [base, e.pressed || e.hovered ? { backgroundColor: tema.superficie } : null, estiloFoco(e, tema, -2), style]}
    >
      {contenido}
    </Pressable>
  ) : (
    <View testID={testID} role="listitem" style={[base, style]}>
      {contenido}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    minHeight: 56,
    paddingVertical: espacio[2],
    borderBottomWidth: 1,
  },
  texto: { flex: 1, minWidth: 0 },
});
