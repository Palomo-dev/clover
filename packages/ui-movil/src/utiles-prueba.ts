/** Ayudas para las pruebas de @clover/ui-movil (no se exportan en el paquete). */
import { StyleSheet, type TextStyle } from "react-native";
import { color, familiaMovil } from "@clover/tokens";

interface ConEstilo {
  props: { style?: unknown };
}

/** Estilo aplanado de un elemento del árbol de prueba. */
export const estilo = (el: ConEstilo): TextStyle & Record<string, unknown> =>
  (StyleSheet.flatten(el.props.style as TextStyle) ?? {}) as TextStyle & Record<string, unknown>;

/** ¿El elemento usa la familia de marca (cifras y titulares)? */
export const esMono = (el: ConEstilo): boolean =>
  [familiaMovil.marcaSeminegrita, familiaMovil.marcaNegrita, familiaMovil.marcaExtra].some((f) =>
    String(estilo(el).fontFamily ?? "").includes(f),
  );

const BLANCOS = new Set(["#FFFFFF", "#FFF", "WHITE"]);
/** Regla de marca: nunca texto blanco sobre Verde Trébol. */
export const esBlancoSobreVerde = (texto: ConEstilo, fondo: ConEstilo): boolean =>
  BLANCOS.has(String(estilo(texto).color ?? "").toUpperCase()) &&
  String(estilo(fondo).backgroundColor ?? "").toUpperCase() === color.protagonista.toUpperCase();
