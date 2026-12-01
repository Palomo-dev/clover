import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, radio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";
import { formatoMiles, porcentaje } from "../base/formato";

export interface ProgresoProps {
  vendidos: number;
  total: number;
  /** Texto a la derecha; por defecto «640 de 1.000». */
  texto?: string;
  /** Nombre accesible; por defecto «Boletos vendidos». */
  etiqueta?: string;
  /** Añadido móvil: barra de 4 px para listas (cl-progreso--fina). */
  fina?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Barra de progreso de ventas (equivale a cl-progreso): Verde Trébol sobre gris 200, datos en mono. */
export function Progreso({ vendidos, total, texto, etiqueta = "Boletos vendidos", fina = false, style, testID }: ProgresoProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  const pct = porcentaje(vendidos, total);
  const derecha = texto ?? `${formatoMiles(vendidos)} de ${formatoMiles(total)}`;
  return (
    <View
      testID={testID}
      role="progressbar"
      accessible
      accessibilityLabel={etiqueta}
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct} % vendido, ${derecha}` }}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      style={[{ gap: 6 }, style]}
    >
      <View
        style={[
          estilos.barra,
          { height: fina ? 4 : 8, backgroundColor: enNegativo ? "rgba(255,255,255,0.22)" : color.neutro[200] },
        ]}
      >
        <View style={[estilos.valor, { width: `${pct}%` }]} />
      </View>
      <View style={estilos.texto}>
        <Texto nivel="pie" mono tono="secundario">
          <Texto nivel="pie" mono>
            {`${pct} %`}
          </Texto>
          {" vendido"}
        </Texto>
        <Texto nivel="pie" mono tono="secundario" style={{ color: tema.texto2 }}>
          {derecha}
        </Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { borderRadius: radio.pildora, overflow: "hidden" },
  valor: { height: "100%", borderRadius: radio.pildora, backgroundColor: color.verdeTrebol },
  texto: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[2] },
});
