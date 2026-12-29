import type { ViewStyle } from "react-native";
import { luz } from "@clover/tokens";

/** Luz de un relleno grande (botón de compra, número elegido, bloque). Va encima del `backgroundColor`, que queda de respaldo. */
export const conLuz = (cual: keyof typeof luz): ViewStyle => ({ backgroundImage: luz[cual] });
