import { StyleSheet, View, type ViewProps } from "react-native";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";

/** Mensaje de error de un control: ícono y texto, para no depender del color. Uso interno. */
export function MensajeError({ children, style, ...resto }: ViewProps & { children: string }) {
  const tema = useTema();
  return (
    <View style={[estilos.fila, style]} {...resto}>
      <View style={estilos.icono}>
        <Icono nombre="alerta" tamano={16} color={tema.alertaTexto} />
      </View>
      <Texto nivel="metadato" tono="error" style={[estiloFamilia(600), estilos.texto]}>
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  icono: { paddingTop: 0 },
  texto: { flexShrink: 1, letterSpacing: 0 },
});
