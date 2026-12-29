import { useId, useMemo, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { ContextoCampo, type DatosCampo } from "./contextoCampo";
import { EtiquetaCampo } from "./EtiquetaCampo";
import { MensajeError } from "./MensajeError";

export interface CampoProps {
  /** Etiqueta visible; también es el nombre accesible del control. */
  etiqueta: string;
  ayuda?: string;
  /** Qué pasó y cómo arreglarlo. Pone el borde del control en alerta. */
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
      <EtiquetaCampo nativeID={idEtiqueta} opcional={opcional}>
        {etiqueta}
      </EtiquetaCampo>
      <ContextoCampo.Provider value={valor}>{children}</ContextoCampo.Provider>
      {error ? (
        <MensajeError nativeID={idDescripcion} accessibilityLiveRegion="polite">
          {error}
        </MensajeError>
      ) : ayuda ? (
        <Texto nivel="metadato" tono="secundario" nativeID={idDescripcion} style={[estiloFamilia(500), { letterSpacing: 0 }]}>
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espacio[2], minWidth: 0 },
});

