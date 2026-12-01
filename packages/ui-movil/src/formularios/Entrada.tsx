import { useState } from "react";
import {
  Platform,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { ariaWeb, useCampo } from "./contextoCampo";
import { estiloCaja, estiloEscritura } from "./control";

export type TipoEntrada = "texto" | "correo" | "telefono" | "numero" | "clave" | "buscar";

export interface EntradaProps
  extends Omit<
    TextInputProps,
    "value" | "onChangeText" | "editable" | "style" | "secureTextEntry" | "keyboardType" | "inputMode" | "placeholder"
  > {
  tipo?: TipoEntrada;
  valor: string;
  onChangeText?: (texto: string) => void;
  /** Igual que onChangeText (mismo nombre que en la web). */
  alCambiar?: (texto: string) => void;
  /** Texto fijo antes del valor, en mono (p. ej. "$"). */
  prefijo?: string;
  /** Texto fijo después del valor, en mono (p. ej. "COP"). */
  sufijo?: string;
  /** Ícono al inicio. `tipo="buscar"` pone la lupa sola. */
  icono?: NombreIcono;
  /** Ícono al final (p. ej. "abajo"). */
  iconoFinal?: NombreIcono;
  marcador?: string;
  /** Si va dentro de un Campo con error, se marca solo. */
  error?: boolean;
  deshabilitado?: boolean;
  /** Geist Mono: cédula, montos, códigos. */
  mono?: boolean;
  /** Nombre accesible si no va dentro de un Campo. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
}

const PORTIPO: Record<TipoEntrada, Partial<TextInputProps>> = {
  texto: {},
  correo: { inputMode: "email", autoCapitalize: "none", autoComplete: "email", autoCorrect: false },
  telefono: { inputMode: "tel", autoComplete: "tel" },
  numero: { inputMode: "numeric" },
  clave: { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false },
  buscar: { inputMode: "search", returnKeyType: "search", autoCorrect: false },
};

/** Entrada de texto (equivale a cl-entrada). Va sola o dentro de un Campo. */
export function Entrada({
  tipo = "texto",
  valor,
  onChangeText,
  alCambiar,
  prefijo,
  sufijo,
  icono,
  iconoFinal,
  marcador,
  error,
  deshabilitado: deshabilitadoProp,
  mono = false,
  etiqueta,
  style,
  onFocus,
  onBlur,
  testID,
  ...resto
}: EntradaProps) {
  const tema = useTema();
  const campo = useCampo();
  const [foco, setFoco] = useState(false);
  const conError = error ?? campo?.error ?? false;
  const deshabilitado = deshabilitadoProp ?? campo?.deshabilitado ?? false;
  const iconoInicio = icono ?? (tipo === "buscar" ? "buscar" : undefined);
  return (
    <View style={[estiloCaja(tema, { foco, error: conError, deshabilitado }), style]}>
      {iconoInicio ? <Icono nombre={iconoInicio} tamano={20} color={tema.texto2} /> : null}
      {prefijo ? (
        <Texto nivel="dato" tono="secundario">
          {prefijo}
        </Texto>
      ) : null}
      <TextInput
        testID={testID}
        value={valor}
        onChangeText={(t) => {
          onChangeText?.(t);
          alCambiar?.(t);
        }}
        editable={!deshabilitado}
        placeholder={marcador}
        placeholderTextColor={tema.texto2}
        accessibilityLabel={etiqueta ?? campo?.etiqueta}
        accessibilityHint={campo?.pista}
        accessibilityState={{ disabled: deshabilitado }}
        onFocus={(e) => {
          setFoco(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFoco(false);
          onBlur?.(e);
        }}
        style={estiloEscritura(tema, mono, deshabilitado)}
        {...PORTIPO[tipo]}
        {...ariaWeb(campo, conError, Platform.OS === "web")}
        {...resto}
      />
      {sufijo ? (
        <Texto nivel="dato" tono="secundario">
          {sufijo}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={tema.texto2} /> : null}
    </View>
  );
}
