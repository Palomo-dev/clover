import { useState } from "react";
import { Platform, StyleSheet, TextInput, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { Vidrio } from "../base/Vidrio";

export interface RedactarProps {
  valor: string;
  alCambiar: (valor: string) => void;
  /** Envía el mensaje; el botón se apaga sin texto. */
  alEnviar: () => void;
  /** Muestra el botón de adjuntar. */
  alAdjuntar?: () => void;
  /** Añadido móvil: mientras el asistente responde, el botón de enviar pasa a «Detener». */
  alDetener?: () => void;
  marcador?: string;
  deshabilitado?: boolean;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const LINEA = 22;
const LINEAS_MAX = 5;
const RELLENO = (medida.areaTactil - LINEA) / 2;

/** Caja para escribir en el chat (equivale a cl-redactar): una píldora de vidrio que flota, con adjuntar, mensaje y enviar en Trébol. Crece hasta cinco líneas. */
export function Redactar({
  valor,
  alCambiar,
  alEnviar,
  alAdjuntar,
  alDetener,
  marcador = "Escribe un mensaje",
  deshabilitado = false,
  margenInferior = 0,
  style,
  testID,
}: RedactarProps) {
  const tema = useTema();
  const [alto, setAlto] = useState(LINEA);
  const vacio = valor.trim().length === 0;
  const lineas = vacio ? 1 : Math.min(LINEAS_MAX, Math.max(1, Math.round(alto / LINEA)));
  return (
    <Vidrio testID={testID} forma="pildora" style={[estilos.barra, { marginBottom: Math.max(margenInferior, espacio[3]) }, style]}>
      {alAdjuntar ? <BotonIcono icono="mas" variante="relleno" etiqueta="Adjuntar" onPress={alAdjuntar} deshabilitado={deshabilitado} /> : null}
      <TextInput
        accessibilityLabel="Mensaje"
        value={valor}
        onChangeText={alCambiar}
        placeholder={marcador}
        placeholderTextColor={tema.textoTerciario}
        editable={!deshabilitado}
        multiline
        numberOfLines={1}
        returnKeyType="send"
        submitBehavior="submit"
        onSubmitEditing={() => {
          if (!vacio) alEnviar();
        }}
        // Android y la web cuentan el relleno en el alto del texto; iOS, no.
        onContentSizeChange={(e) => setAlto(e.nativeEvent.contentSize.height - (Platform.OS === "ios" ? 0 : 2 * RELLENO))}
        style={[
          estiloFamilia(500),
          estilos.entrada,
          { color: tema.texto, height: lineas * LINEA + 2 * RELLENO, paddingLeft: alAdjuntar ? espacio[2] : espacio[4] },
          Platform.OS === "web" ? ({ outlineStyle: "none", resize: "none" } as object) : null,
        ]}
      />
      {alDetener ? (
        <BotonIcono icono="pausa" etiqueta="Detener" variante="tinta" onPress={alDetener} />
      ) : (
        <BotonIcono icono="enviar" etiqueta="Enviar" variante="compra" onPress={alEnviar} deshabilitado={deshabilitado || vacio} />
      )}
    </Vidrio>
  );
}

const estilos = StyleSheet.create({
  // Radio fijo: con una línea es una píldora y al crecer no recorta el texto.
  barra: { flexDirection: "row", alignItems: "flex-end", gap: espacio[1], marginTop: espacio[2], marginHorizontal: espacio[3], padding: 5, borderRadius: 30 },
  entrada: { flex: 1, fontSize: 16, lineHeight: LINEA, letterSpacing: 0, paddingTop: RELLENO, paddingBottom: RELLENO, paddingRight: espacio[2], textAlignVertical: "top" },
});
