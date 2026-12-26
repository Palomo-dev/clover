import { useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, esquina } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { useAlEnfocar } from "../teclado/DesplazableTeclado";
import { useTeclaListo } from "../teclado/listo";
import { ariaWeb, useCampo } from "./contextoCampo";
import { estiloSuperficie, useColorAlerta } from "./control";

export interface CodigoVerificacionProps {
  /** Cifras del código (6 por defecto). */
  longitud?: number;
  valor: string;
  alCambiar: (valor: string) => void;
  /** Cuando están todas las cifras. */
  alCompletar?: (valor: string) => void;
  error?: boolean;
  deshabilitado?: boolean;
  /** Nombre accesible si no va dentro de un Campo. */
  etiqueta?: string;
  /** Abre el teclado al llegar (por defecto no). */
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Código de verificación de seis cifras (equivale a cl-codigo).
 * Un solo TextInput invisible recibe lo escrito (y el autocompletado de SMS: one-time-code);
 * las casillas solo lo muestran. Así el lector de pantalla oye un campo, no seis.
 */
export function CodigoVerificacion({
  longitud = 6,
  valor,
  alCambiar,
  alCompletar,
  error,
  deshabilitado = false,
  etiqueta,
  autoFocus = false,
  style,
  testID,
}: CodigoVerificacionProps) {
  const tema = useTema();
  const colorAlerta = useColorAlerta();
  const campo = useCampo();
  const alEnfocar = useAlEnfocar();
  const teclaListo = useTeclaListo({ inputMode: "numeric" });
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [foco, setFoco] = useState(false);
  const conError = error ?? campo?.error ?? false;
  const inactivo = deshabilitado || (campo?.deshabilitado ?? false);
  const cifras = valor.slice(0, longitud).split("");
  const actual = Math.min(cifras.length, longitud - 1);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessible={false} style={style}>
      <View style={estilos.fila} pointerEvents="none">
        {Array.from({ length: longitud }, (_, i) => {
          const resaltada = foco && i === actual;
          return (
            <View
              key={i}
              style={[
                estilos.casilla,
                estiloSuperficie(tema, { foco: resaltada, error: conError, deshabilitado: inactivo, colorAlerta }),
              ]}
            >
              {/* Tope de 1,4: con la letra al máximo la cifra no cabría en la celda. El campo real no tiene tope. */}
              <Texto nivel="precio" maxFontSizeMultiplier={1.4} style={inactivo ? { color: tema.textoDeshabilitado } : null}>
                {cifras[i] ?? ""}
              </Texto>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        testID={testID}
        value={valor}
        onChangeText={(t) => {
          const limpio = t.replace(/\D/g, "").slice(0, longitud);
          alCambiar(limpio);
          if (limpio.length === longitud) alCompletar?.(limpio);
        }}
        editable={!inactivo}
        maxLength={longitud}
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        accessibilityLabel={etiqueta ?? campo?.etiqueta ?? "Código de verificación"}
        accessibilityHint={campo?.pista ?? `${longitud} cifras`}
        autoFocus={autoFocus}
        {...teclaListo}
        onFocus={() => {
          setFoco(true);
          alEnfocar(true);
        }}
        onBlur={() => {
          setFoco(false);
          alEnfocar(false);
        }}
        caretHidden
        style={[StyleSheet.absoluteFill, estilos.invisible]}
        {...ariaWeb(campo, conError, Platform.OS === "web")}
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", gap: espacio[2] },
  casilla: { flex: 1, minHeight: 60, ...esquina.celda, alignItems: "center", justifyContent: "center" },
  invisible: { opacity: 0, color: "transparent" },
});
