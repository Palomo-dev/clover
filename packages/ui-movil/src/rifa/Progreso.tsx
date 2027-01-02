import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio, radio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";
import { useTraduccion } from "../base/traduccion";
import { anchoAvance, formatoMiles, porcentaje, textoPorcentaje } from "../base/formato";

export interface ProgresoProps {
  vendidos: number;
  total: number;
  /** Texto a la derecha; por defecto «640 de 1.000». */
  texto?: string;
  /** Nombre accesible; por defecto «Boletos vendidos». */
  etiqueta?: string;
  /** Añadido móvil: barra de 6 px para listas (cl-progreso--fina). */
  fina?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const RIEL_SOBRE_TREBOL = "rgba(0,0,0,.16)";

/** Avance de ventas (equivale a cl-progreso): riel hundido, avance en Verde Trébol y el dato siempre escrito. */
export function Progreso({ vendidos, total, texto, etiqueta = "Boletos vendidos", fina = false, style, testID }: ProgresoProps) {
  const tema = useTema();
  const traducir = useTraduccion();
  const t = (x: string) => (traducir ? traducir(x) : x);
  // Sobre un bloque Trébol el avance Trébol no se vería.
  const enTrebol = useNombreTema() === "trebol";
  const avance = enTrebol ? color.estructura : color.protagonista;
  const pct = porcentaje(vendidos, total);
  const dicho = textoPorcentaje(vendidos, total);
  const derecha = texto ?? `${formatoMiles(vendidos)} de ${formatoMiles(total)}`;
  return (
    <VistaConEtiqueta
      testID={testID}
      role="progressbar"
      accessible
      accessibilityLabel={t(etiqueta)}
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${t(`${dicho} vendido`)}, ${t(derecha)}` }}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      style={[{ gap: 6 }, style]}
    >
      <View style={[estilos.riel, { height: fina ? 6 : 8, backgroundColor: enTrebol ? RIEL_SOBRE_TREBOL : tema.borde }]}>
        <View style={[estilos.valor, { width: `${anchoAvance(vendidos, total)}%`, backgroundColor: avance }]} />
      </View>
      <View style={estilos.texto}>
        <Texto nivel="metadato" mono tono="secundario">
          <Texto nivel="metadato" mono>
            {dicho}
          </Texto>
          {" vendido"}
        </Texto>
        <Texto nivel="metadato" mono tono="secundario">
          {derecha}
        </Texto>
      </View>
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  riel: { borderRadius: radio.pildora, overflow: "hidden" },
  valor: { height: "100%", borderRadius: radio.pildora },
  texto: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[2] },
});
