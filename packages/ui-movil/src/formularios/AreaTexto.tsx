import { useState } from "react";
import { Platform, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { useTema } from "../base/tema";
import { useEtiqueta } from "../base/traduccion";
import { useAlEnfocar } from "../teclado/DesplazableTeclado";
import { ariaWeb, useCampo } from "./contextoCampo";
import { ALTO_CAMPO, estiloCaja, estiloEscritura, useColorAlerta } from "./control";

export interface AreaTextoProps
  extends Omit<TextInputProps, "value" | "onChangeText" | "editable" | "style" | "multiline" | "placeholder"> {
  valor: string;
  onChangeText?: (texto: string) => void;
  /** Igual que onChangeText (mismo nombre que en la web). */
  alCambiar?: (texto: string) => void;
  /** Líneas visibles (24 px cada una). Por defecto 4 (96 px). */
  filas?: number;
  marcador?: string;
  error?: boolean;
  deshabilitado?: boolean;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
}

/** Texto de varias líneas (equivale a cl-entrada con textarea). */
export function AreaTexto({
  valor,
  onChangeText,
  alCambiar,
  filas = 4,
  marcador,
  error,
  deshabilitado: deshabilitadoProp,
  etiqueta,
  style,
  onFocus,
  onBlur,
  ...resto
}: AreaTextoProps) {
  const tema = useTema();
  const decir = useEtiqueta();
  const colorAlerta = useColorAlerta();
  const campo = useCampo();
  const alEnfocar = useAlEnfocar();
  const [foco, setFoco] = useState(false);
  const conError = error ?? campo?.error ?? false;
  const deshabilitado = deshabilitadoProp ?? campo?.deshabilitado ?? false;
  return (
    <View style={[estiloCaja(tema, { foco, error: conError, deshabilitado, colorAlerta }), { alignItems: "stretch" }, style]}>
      <TextInput
        multiline
        value={valor}
        onChangeText={(t) => {
          onChangeText?.(t);
          alCambiar?.(t);
        }}
        editable={!deshabilitado}
        placeholder={decir(marcador)}
        placeholderTextColor={tema.textoTerciario}
        numberOfLines={filas}
        textAlignVertical="top"
        accessibilityLabel={decir(etiqueta ?? campo?.etiqueta)}
        accessibilityHint={decir(campo?.pista)}
        accessibilityState={{ disabled: deshabilitado }}
        onFocus={(e) => {
          setFoco(true);
          alEnfocar(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFoco(false);
          alEnfocar(false);
          onBlur?.(e);
        }}
        style={[
          estiloEscritura(tema, false, deshabilitado),
          { minHeight: Math.max(ALTO_CAMPO - 4, filas * 24 + espacio[3] * 2), paddingVertical: espacio[3], lineHeight: 24 },
        ]}
        {...ariaWeb(campo, conError, Platform.OS === "web")}
        {...resto}
      />
    </View>
  );
}
