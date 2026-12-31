import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { espacio, medida } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema, useTemaOscuro } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { estiloFamilia } from "../base/tipografia";
import { RELOJ_CELDA, estiloNumero, nombreEstadoNumero, type EstadoNumero } from "./Numero";

export interface LeyendaNumerosProps {
  /** Estados a explicar, en orden; por defecto los siete. Sin `texto` va el nombre completo del estado. */
  items?: { estado: EstadoNumero; texto?: string }[];
  /** Si empieza desplegada (por defecto sí). */
  abierta?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const POR_DEFECTO: { estado: EstadoNumero; texto?: string }[] = [
  { estado: "libre" },
  { estado: "seleccionado" },
  { estado: "reservado" },
  { estado: "vendido" },
  { estado: "tuyo" },
  { estado: "no-vendido" },
  { estado: "ganador" },
];

/** Celda en pequeño: repite el tachado, el reloj, el borde discontinuo o el anillo, no solo el color. */
function Muestra({ estado }: { estado: EstadoNumero }) {
  const e = estiloNumero(estado, useTemaOscuro());
  return (
    <View
      testID={`muestra-${estado}`}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        estilos.muestra,
        {
          borderWidth: e.grosor,
          borderStyle: e.discontinuo ? "dashed" : "solid",
          borderColor: e.borde,
          backgroundColor: e.fondo,
        },
      ]}
    >
      {e.reloj ? (
        <Icono nombre="reloj" tamano={RELOJ_CELDA} color={e.tinta} />
      ) : (
        <Texto
          nivel="metadato"
          mono
          allowFontScaling={false}
          style={[estiloFamilia(700, "marca"), { color: e.tinta }, e.tachado ? estilos.tachado : null]}
        >
          27
        </Texto>
      )}
    </View>
  );
}

/** Leyenda plegable de la cuadrícula (equivale a cl-leyenda): los siete estados con su nombre completo. */
export function LeyendaNumeros({ items = POR_DEFECTO, abierta = true, style, testID }: LeyendaNumerosProps) {
  const tema = useTema();
  const [visible, setVisible] = useState(abierta);
  return (
    <View testID={testID} style={style}>
      <Pressable
        onPress={() => setVisible((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Qué significa cada número"
        accessibilityState={{ expanded: visible }}
        aria-expanded={visible}
        style={(e: EstadoPulsable) => [estilos.cabeza, estiloFoco(e, tema)]}
      >
        <Texto nivel="compacto" style={estiloFamilia(600)}>
          Qué significa cada número
        </Texto>
        <Icono nombre={visible ? "arriba" : "abajo"} tamano={20} color={tema.textoSecundario} />
      </Pressable>
      {visible ? (
        <View role="list" style={estilos.lista}>
          {items.map(({ estado, texto }) => (
            <View key={estado} role="listitem" style={estilos.item}>
              <Muestra estado={estado} />
              <Texto nivel="metadato" tono="secundario">
                {texto ?? nombreEstadoNumero(estado)}
              </Texto>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabeza: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: espacio[2],
    minHeight: medida.areaTactil,
  },
  lista: { flexDirection: "row", flexWrap: "wrap", rowGap: espacio[2], columnGap: espacio[4], paddingBottom: espacio[2] },
  item: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  muestra: {
    width: 28,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  tachado: { textDecorationLine: "line-through" },
});
