import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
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
import { useEtiqueta } from "../base/traduccion";
import { useAlEnfocar } from "../teclado/DesplazableTeclado";
import { ariaWeb, useCampo } from "./contextoCampo";
import { estiloCaja, estiloEscritura, useColorAlerta } from "./control";

export type TipoEntrada = "texto" | "correo" | "telefono" | "numero" | "clave" | "buscar";

export interface EntradaProps
  extends Omit<
    TextInputProps,
    "value" | "onChangeText" | "editable" | "style" | "secureTextEntry" | "inputMode" | "placeholder"
  > {
  tipo?: TipoEntrada;
  valor: string;
  onChangeText?: (texto: string) => void;
  /** Igual que onChangeText (mismo nombre que en la web). */
  alCambiar?: (texto: string) => void;
  /** Texto fijo antes del valor, como cifra (p. ej. "$"). */
  prefijo?: string;
  /** Texto fijo después del valor, como cifra (p. ej. "COP"). */
  sufijo?: string;
  /** Ícono al inicio. `tipo="buscar"` pone la lupa sola y la caja en píldora. */
  icono?: NombreIcono;
  /** Ícono al final (p. ej. "abajo"). */
  iconoFinal?: NombreIcono;
  marcador?: string;
  /** Un control al final, dentro de la caja (borrar, ver la clave). */
  final?: ReactNode;
  /** Si va dentro de un Campo con error, se marca solo. */
  error?: boolean;
  deshabilitado?: boolean;
  /** Cifras en la familia de marca: cédula, montos, códigos. */
  mono?: boolean;
  /** Nombre accesible si no va dentro de un Campo. */
  etiqueta?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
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

const TECLADOS_DE_NUMEROS = ["number-pad", "phone-pad", "decimal-pad", "numeric", "ascii-capable-number-pad", "tel", "decimal"];

/**
 * La tecla de abajo del teclado. El de números de iPhone no la tiene: si se pide una, iOS pone encima una barra propia
 * con «Done», que separa el teclado de la pantalla. Por eso ahí no se pide nunca. Se guarda al tocar fuera.
 */
export function teclaFinal(p: Pick<TextInputProps, "inputMode" | "keyboardType" | "returnKeyType">): TextInputProps["returnKeyType"] {
  if (Platform.OS === "ios" && TECLADOS_DE_NUMEROS.includes(p.inputMode ?? p.keyboardType ?? "")) return undefined;
  return p.returnKeyType ?? "done";
}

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
  final,
  error,
  deshabilitado: deshabilitadoProp,
  mono = false,
  etiqueta,
  ref,
  style,
  onFocus,
  onBlur,
  testID,
  ...resto
}: EntradaProps) {
  const tema = useTema();
  const decir = useEtiqueta();
  const colorAlerta = useColorAlerta();
  const campo = useCampo();
  const alEnfocar = useAlEnfocar();
  const [foco, setFoco] = useState(false);
  const conError = error ?? campo?.error ?? false;
  const deshabilitado = deshabilitadoProp ?? campo?.deshabilitado ?? false;
  const pildora = tipo === "buscar" || icono === "buscar";
  const iconoInicio = icono ?? (tipo === "buscar" ? "buscar" : undefined);
  return (
    <View style={[estiloCaja(tema, { foco, error: conError, deshabilitado, colorAlerta, pildora }), style]}>
      {iconoInicio ? <Icono nombre={iconoInicio} tamano={20} color={tema.textoTerciario} /> : null}
      {prefijo ? (
        <Texto nivel="dato" tono="secundario">
          {prefijo}
        </Texto>
      ) : null}
      <TextInput
        ref={ref}
        testID={testID}
        value={valor}
        onChangeText={(t) => {
          onChangeText?.(t);
          alCambiar?.(t);
        }}
        editable={!deshabilitado}
        placeholder={decir(marcador)}
        placeholderTextColor={tema.textoTerciario}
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
        style={estiloEscritura(tema, mono, deshabilitado, pildora)}
        {...PORTIPO[tipo]}
        {...ariaWeb(campo, conError, Platform.OS === "web")}
        {...resto}
        returnKeyType={teclaFinal({ ...PORTIPO[tipo], ...resto })}
      />
      {sufijo ? (
        <Texto nivel="dato" tono="secundario">
          {sufijo}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={tema.textoTerciario} /> : null}
      {final}
    </View>
  );
}
