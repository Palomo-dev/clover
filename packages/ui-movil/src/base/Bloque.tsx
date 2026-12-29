import type { ReactNode } from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { espacio, esquina, temaDeBloque, temas, type TonoBloque } from "@clover/tokens";
import { conLuz } from "./luz";
import { ProveedorTema } from "./tema";
import { PatronGiro } from "./PatronGiro";

export interface BloqueProps extends ViewProps {
  /** Trébol y negro en Clover; Menta y Pino en Rifadores. */
  tono: TonoBloque;
  /** Patrón Giro de textura. Úsalo solo si el texto no queda encima de las hojas. */
  patron?: boolean;
  /** De borde a borde de la pantalla: sin esquinas. */
  aSangre?: boolean;
  children?: ReactNode;
}

/** Bloque protagonista: color pleno con lo más importante de la pantalla. Uno por pantalla. */
export function Bloque({ tono, patron = false, aSangre = false, style, children, ...resto }: BloqueProps) {
  const nombre = temaDeBloque[tono];
  return (
    <ProveedorTema nombre={nombre}>
      <View
        style={[estilos.bloque, { backgroundColor: temas[nombre].fondo }, tono === "menta" ? null : conLuz(tono), aSangre ? null : esquina.bloque, style]}
        {...resto}
      >
        {patron ? <PatronGiro style={StyleSheet.absoluteFill} /> : null}
        {children}
      </View>
    </ProveedorTema>
  );
}

const estilos = StyleSheet.create({ bloque: { overflow: "hidden", padding: espacio[5], gap: espacio[3] } });
