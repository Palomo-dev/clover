import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina, medida } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export type EstadoNumero = "libre" | "reservado" | "vendido" | "seleccionado" | "mio" | "ganador";

export interface NumeroProps {
  /** Cuatro cifras: "0427". */
  numero: string;
  estado?: EstadoNumero;
  onPress?: () => void;
  /** Sin interacción («tu boleto», número ganador): se lee como texto. */
  estatico?: boolean;
  /** Ancho fijo; por defecto llena su celda. */
  ancho?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const NOMBRE_ESTADO_NUMERO: Record<EstadoNumero, string> = {
  libre: "disponible",
  reservado: "reservado por otra persona",
  vendido: "vendido",
  seleccionado: "seleccionado",
  mio: "tu boleto",
  ganador: "número ganador",
};

/** Colores de cada estado. Se distinguen también por forma: reservado discontinuo, vendido tachado. */
export function estiloNumero(estado: EstadoNumero, tema: ReturnType<typeof useTema>) {
  switch (estado) {
    case "reservado":
      return { borde: color.neutro[400], fondo: tema.superficie, tinta: tema.texto2, discontinuo: true };
    case "vendido":
      return { borde: "transparent", fondo: tema.superficie2, tinta: tema.texto2, discontinuo: false };
    case "seleccionado":
    case "ganador":
      return { borde: color.tinta, fondo: color.verdeTrebol, tinta: color.sobreVerde, discontinuo: false };
    case "mio":
      return { borde: color.tinta, fondo: color.tinta, tinta: color.papel, discontinuo: false };
    default:
      return { borde: tema.lineaControl, fondo: tema.fondo, tinta: tema.texto, discontinuo: false };
  }
}

/** Celda de número de 48 px con esquina ganadora (equivale a cl-numero y sus estados). */
export function Numero({ numero, estado = "libre", onPress, estatico = false, ancho, style, testID }: NumeroProps) {
  const tema = useTema();
  const e = estiloNumero(estado, tema);
  const tocable = !estatico && (estado === "libre" || estado === "seleccionado");
  const celda = (
    <Pressable
      testID={testID}
      onPress={tocable ? onPress : undefined}
      disabled={!tocable || !onPress}
      accessibilityRole={estatico ? "text" : "button"}
      accessibilityLabel={`Número ${numero}, ${NOMBRE_ESTADO_NUMERO[estado]}`}
      accessibilityState={{ selected: estado === "seleccionado", disabled: !tocable }}
      style={(p: EstadoPulsable) => [
        estilos.celda,
        esquina.s,
        {
          borderColor: tocable && (p.hovered || p.pressed) && estado === "libre" ? tema.texto : e.borde,
          borderStyle: e.discontinuo ? "dashed" : "solid",
          backgroundColor: e.fondo,
        },
        ancho !== undefined ? { width: ancho } : null,
        estiloFoco(p, tema),
        estado === "ganador" ? null : style,
      ]}
    >
      <Texto
        nivel="dato"
        numberOfLines={1}
        style={[{ color: e.tinta }, estado === "vendido" ? estilos.tachado : null]}
      >
        {numero}
      </Texto>
    </Pressable>
  );
  if (estado !== "ganador") return celda;
  // Ganador: doble anillo (papel y tinta), como el box-shadow del diseño.
  return (
    <View style={[estilos.anillo, { borderColor: color.tinta, backgroundColor: tema.fondo }, ancho !== undefined ? { width: ancho + 8 } : null, style]}>
      {celda}
    </View>
  );
}

const estilos = StyleSheet.create({
  celda: {
    height: medida.areaTactil,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  tachado: { textDecorationLine: "line-through" },
  anillo: {
    padding: 2,
    borderWidth: 2,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 12,
    borderBottomLeftRadius: 12,
    margin: -4,
  },
});
