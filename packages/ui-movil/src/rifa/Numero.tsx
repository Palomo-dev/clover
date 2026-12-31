import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { esquina, estadosNumero, medida, sombra, type EstadoNumeroToken } from "@clover/tokens";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema, useTemaOscuro } from "../base/tema";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { conLuz } from "../base/luz";
import { haptica } from "../base/haptica";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFamilia } from "../base/tipografia";

/** `tuyo` y `mio` son el mismo estado: se ven y se leen igual. */
export type EstadoNumero =
  | "libre"
  | "reservado"
  | "vendido"
  | "seleccionado"
  | "tuyo"
  | "mio"
  | "no-vendido"
  | "ganador";

export interface NumeroProps {
  /** Con todas sus cifras: "0427", "00427". */
  numero: string;
  estado?: EstadoNumero;
  onPress?: () => void;
  /** Sin interacción («tu boleto», número ganador): se lee como texto. */
  estatico?: boolean;
  /** Nombre accesible propio («Quitar el 0427»). */
  etiqueta?: string;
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
  tuyo: "tu boleto",
  mio: "tu boleto",
  "no-vendido": "no vendido",
  ganador: "número ganador",
};

const TOKEN: Record<EstadoNumero, EstadoNumeroToken> = {
  libre: "disponible",
  reservado: "reservado",
  vendido: "vendido",
  seleccionado: "seleccionado",
  tuyo: "tuyo",
  mio: "tuyo",
  "no-vendido": "no-vendido",
  ganador: "ganador",
};

/** Nombre completo del estado, el de la leyenda («Disponible», «No vendido»). */
export const nombreEstadoNumero = (estado: EstadoNumero): string => estadosNumero[TOKEN[estado]].nombre;

/**
 * Colores y forma de cada estado, iguales en los tres productos. Se distinguen también sin color: reservado lleva
 * reloj, vendido va tachado, no vendido tiene borde discontinuo y el elegido se levanta.
 */
export function estiloNumero(estado: EstadoNumero, oscuro = false) {
  const c = estadosNumero[TOKEN[estado]];
  return {
    fondo: c.fondo,
    tinta: c.texto,
    // Sobre negro o Pino, el borde del seleccionado no se vería. El ganador no lleva contorno.
    borde: oscuro && estado === "seleccionado" ? "#FFFFFF" : estado === "ganador" ? c.fondo : c.borde,
    grosor: 1,
    discontinuo: estado === "no-vendido",
    tachado: estado === "vendido",
    reloj: estado === "reservado",
  };
}

/** El reloj del reservado mide 12: el tipo de Icono empieza en 16, pero el dibujo es vectorial. */
export const RELOJ_CELDA = 12 as TamanoIcono;

export interface CeldaNumeroProps extends NumeroProps {
  /** «Reducir movimiento», leído una sola vez por quien pinta muchas celdas. */
  reducir: boolean;
  /** Al tocar un número que no se puede elegir: la pantalla explica por qué. */
  alTocarOcupado?: () => void;
}

/** La celda sin suscripciones propias: la cuadrícula pinta cientos y lee «reducir movimiento» una vez. */
export function CeldaNumero({ numero, estado = "libre", onPress, estatico = false, etiqueta, ancho, style, testID, reducir, alTocarOcupado }: CeldaNumeroProps) {
  const tema = useTema();
  const e = estiloNumero(estado, useTemaOscuro());
  const tocable = !estatico && (estado === "libre" || estado === "seleccionado");
  const alPulsar =
    tocable && onPress
      ? () => {
          haptica.seleccion();
          onPress();
        }
      : undefined;
  const explicar = !tocable && !estatico ? alTocarOcupado : undefined;
  return (
    <Pressable
      testID={testID}
      onPress={alPulsar ?? explicar}
      disabled={!alPulsar && !explicar}
      accessibilityRole={estatico ? "text" : "button"}
      accessibilityLabel={etiqueta ?? `Número ${numero}, ${NOMBRE_ESTADO_NUMERO[estado]}`}
      accessibilityState={{ selected: estado === "seleccionado", disabled: !tocable }}
      style={(p: EstadoPulsable) => [
        estilos.celda,
        esquina.celda,
        {
          borderWidth: e.grosor,
          borderColor: e.borde,
          borderStyle: e.discontinuo ? "dashed" : "solid",
          backgroundColor: alPulsar && estado === "libre" && (p.hovered || p.pressed) ? tema.superficieHundida : e.fondo,
        },
        estado === "libre" ? sombra.numero : null,
        estado === "seleccionado" ? [conLuz("numeroElegido"), sombra.numeroElegido] : null,
        ancho !== undefined ? { width: ancho } : null,
        alPulsar ? estiloPulsado(p, reducir) : null,
        estiloFoco(p, tema),
        style,
      ]}
    >
      {e.reloj ? (
        <View style={estilos.reloj}>
          <Icono nombre="reloj" tamano={RELOJ_CELDA} color={e.tinta} />
        </View>
      ) : null}
      <Texto
        nivel="dato"
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        style={[estiloFamilia(800, "marca"), estilos.cifra, { color: e.tinta }, e.tachado ? estilos.tachado : null]}
      >
        {numero}
      </Texto>
    </Pressable>
  );
}

/** Celda de número de 48 con Esquina Ganadora y sus siete estados (equivale a cl-numero). Elegir o soltar vibra leve. */
export function Numero(props: NumeroProps) {
  return <CeldaNumero {...props} reducir={useReducirMovimiento()} />;
}

const estilos = StyleSheet.create({
  celda: {
    height: medida.areaTactil,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  cifra: { maxWidth: "100%", textAlign: "center" },
  tachado: { textDecorationLine: "line-through" },
  // Arriba a la derecha, donde la celda es recta: no toca las cifras ni se sale.
  reloj: { position: "absolute", top: 3, right: 4 },
});
