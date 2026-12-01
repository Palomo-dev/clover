import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { useTema } from "../base/tema";
import { Entrada } from "../formularios/Entrada";

export interface RedactarProps {
  valor: string;
  alCambiar: (valor: string) => void;
  /** Envía el mensaje; el botón se apaga sin texto. */
  alEnviar: () => void;
  /** Muestra el botón de adjuntar. */
  alAdjuntar?: () => void;
  marcador?: string;
  deshabilitado?: boolean;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Caja para escribir en el chat (equivale a cl-redactar): adjuntar, mensaje y enviar. */
export function Redactar({
  valor,
  alCambiar,
  alEnviar,
  alAdjuntar,
  marcador = "Escribe un mensaje",
  deshabilitado = false,
  margenInferior = 0,
  style,
  testID,
}: RedactarProps) {
  const tema = useTema();
  const vacio = valor.trim().length === 0;
  return (
    <View
      testID={testID}
      style={[
        estilos.barra,
        { borderTopColor: tema.linea, backgroundColor: tema.fondo, paddingBottom: espacio[2] + margenInferior },
        style,
      ]}
    >
      {alAdjuntar ? <BotonIcono icono="adjuntar" etiqueta="Adjuntar" onPress={alAdjuntar} deshabilitado={deshabilitado} /> : null}
      <Entrada
        etiqueta="Mensaje"
        valor={valor}
        alCambiar={alCambiar}
        marcador={marcador}
        deshabilitado={deshabilitado}
        returnKeyType="send"
        onSubmitEditing={() => {
          if (!vacio) alEnviar();
        }}
        style={estilos.entrada}
      />
      <BotonIcono icono="enviar" etiqueta="Enviar" variante="tinta" onPress={alEnviar} deshabilitado={deshabilitado || vacio} />
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: espacio[2],
    paddingTop: espacio[2],
    paddingHorizontal: espacio[2],
    borderTopWidth: 1,
  },
  entrada: { flex: 1, borderRadius: 24 },
});
