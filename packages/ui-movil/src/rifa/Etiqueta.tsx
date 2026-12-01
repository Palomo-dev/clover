import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export type TonoEtiqueta = "activa" | "ganador" | "exito" | "pendiente" | "neutra" | "alerta" | "dato";

export interface EtiquetaProps {
  /**
   * activa: En venta, En vivo · ganador: Ganador, Destacada (único con verde de fondo) ·
   * exito: Autorizada, Pagado (verde de texto, sin fondo) · pendiente: En revisión ·
   * neutra: No ganador, Vencida · alerta: Con observaciones, Rechazado (tinta con borde, nunca rojo) ·
   * dato: códigos y resoluciones en mono.
   */
  tono: TonoEtiqueta;
  icono?: NombreIcono;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Etiqueta de estado de 24 px con esquina ganadora (equivale a cl-etiqueta--*). Dice el estado con palabra. */
export function Etiqueta({ tono, icono, children, style, testID }: EtiquetaProps) {
  const tema = useTema();
  let fondo: string = tema.superficie2;
  let tinta: string = tema.texto;
  let borde = "transparent";
  switch (tono) {
    case "activa":
      fondo = tema.accion;
      tinta = tema.sobreAccion;
      break;
    case "ganador":
      fondo = color.verdeTrebol;
      tinta = color.sobreVerde; // nunca blanco sobre verde
      break;
    case "exito":
      fondo = tema.fondo;
      borde = tema.linea;
      tinta = tema.textoVerde;
      break;
    case "neutra":
      fondo = tema.fondo;
      borde = tema.linea;
      tinta = tema.texto2;
      break;
    case "alerta":
      fondo = tema.fondo;
      borde = tema.texto;
      break;
    default:
      break;
  }
  return (
    <View
      testID={testID}
      style={[estilos.etiqueta, esquina.s, { backgroundColor: fondo, borderColor: borde }, style]}
    >
      {icono ? <Icono nombre={icono} tamano={16} color={tinta} /> : null}
      <Texto nivel={tono === "dato" ? "rotulo" : "pie"} numberOfLines={1} style={{ color: tinta }}>
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: espacio[1],
    height: 24,
    paddingHorizontal: espacio[2],
    borderWidth: 1,
  },
});
