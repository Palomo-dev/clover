import { useId, useMemo, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { familiaPara } from "../base/tipografia";
import { ContextoCampo, type DatosCampo } from "./contextoCampo";

export interface CampoProps {
  /** Etiqueta visible; también es el nombre accesible del control. */
  etiqueta: string;
  ayuda?: string;
  /** Qué pasó y cómo arreglarlo. Pone el control en rojo (el rojo es solo para formularios). */
  error?: string;
  opcional?: boolean;
  /** Atenúa y deshabilita el control. */
  deshabilitado?: boolean;
  /** El control: Entrada, AreaTexto, Selector o CodigoVerificacion. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Campo de formulario (equivale a cl-campo): etiqueta, control, ayuda y error.
 * Enlaza la etiqueta y la ayuda o el error con el control hijo por contexto.
 */
export function Campo({ etiqueta, ayuda, error, opcional = false, deshabilitado = false, children, style, testID }: CampoProps) {
  const tema = useTema();
  const base = useId();
  const idEtiqueta = `${base}-etiqueta`;
  const idDescripcion = error || ayuda ? `${base}-descripcion` : undefined;
  const valor = useMemo<DatosCampo>(
    () => ({
      etiqueta: opcional ? `${etiqueta} (opcional)` : etiqueta,
      pista: error ? `Error: ${error}` : ayuda,
      error: Boolean(error),
      deshabilitado,
      idDescripcion,
      idEtiqueta,
    }),
    [etiqueta, opcional, error, ayuda, deshabilitado, idDescripcion, idEtiqueta],
  );
  return (
    <View style={[estilos.campo, style]} testID={testID}>
      <Texto nivel="pie" nativeID={idEtiqueta} importantForAccessibility="no" accessibilityElementsHidden>
        {etiqueta}
        {opcional ? <Texto nivel="pie" tono="secundario"> (opcional)</Texto> : null}
      </Texto>
      <ContextoCampo.Provider value={valor}>{children}</ContextoCampo.Provider>
      {error ? (
        <View style={estilos.error} nativeID={idDescripcion} accessibilityLiveRegion="polite">
          <Icono nombre="alerta" tamano={16} color={tema.error} />
          <Texto nivel="pie" tono="error" style={estilos.textoError}>
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto nivel="pie" tono="secundario" nativeID={idDescripcion} style={{ fontFamily: familiaPara(400) }}>
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: 6, minWidth: 0 },
  error: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  textoError: { flex: 1 },
});

