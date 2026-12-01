import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";

export interface SelloGarantiasProps {
  /** Con resolución dice «Autorizada · Res. 0000 de 2026»; sin ella, «Garantías 5/5». */
  resolucion?: string;
  /** Añadido móvil: cuántas garantías tiene («5/5»). Una rifa en venta siempre tiene las cinco. */
  cuenta?: string;
  /** Añadido móvil: fondo transparente dentro de una TarjetaRifa. */
  transparente?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Sello compacto de garantías (equivale a cl-sello). En tarjeta, video y boleto. */
export function SelloGarantias({ resolucion, cuenta = "5/5", transparente = false, style, testID }: SelloGarantiasProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  const fondo = enNegativo ? "rgba(0,0,0,0.4)" : transparente ? "transparent" : tema.fondo;
  const borde = enNegativo ? "rgba(255,255,255,0.28)" : tema.linea;
  const tinta = enNegativo ? color.papel : tema.texto;
  const verde = enNegativo ? color.verdeTrebol : tema.textoVerde;
  const [a, b] = cuenta.split("/");
  const nombre = resolucion ? `Autorizada, ${resolucion}` : `Garantías ${a ?? cuenta} de ${b ?? 5}`;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={nombre}
      style={[estilos.sello, esquina.s, { backgroundColor: fondo, borderColor: borde }, style]}
    >
      <Icono nombre={resolucion ? "autorizacion" : "verificado"} tamano={16} color={verde} />
      <Texto nivel="pie" style={{ color: tinta }}>
        {resolucion ? "Autorizada · " : "Garantías "}
        <Texto nivel="pie" mono style={{ color: tinta }}>
          {resolucion ?? cuenta}
        </Texto>
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  sello: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    minHeight: 24,
    paddingVertical: 3,
    paddingLeft: 6,
    paddingRight: 8,
    borderWidth: 1,
  },
});
