import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

/** `tinta` es un añadido móvil (cl-aviso--tinta). */
export type TonoAviso = "info" | "exito" | "alerta" | "tinta";

export interface AvisoProps {
  tono?: TonoAviso;
  /** Primera frase en seminegrita («Pago aprobado.»). */
  titulo?: string;
  children?: ReactNode;
  /** Un Boton de texto o un enlace. */
  accion?: ReactNode;
  /** Añadido móvil: otro ícono (p. ej. "reloj" para la reserva). */
  icono?: NombreIcono;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ICONO: Record<TonoAviso, NombreIcono> = { info: "info", exito: "check-circulo", alerta: "alerta", tinta: "info" };

/** Aviso en línea (equivale a cl-aviso). `alerta` se anuncia como alerta; los demás como estado. Nunca rojo. */
export function Aviso({ tono = "info", titulo, children, accion, icono, style, testID }: AvisoProps) {
  const tema = useTema();
  const fondo = tono === "info" ? tema.superficie : tono === "tinta" ? tema.accion : tema.fondo;
  const borde = tono === "exito" ? tema.linea : tono === "alerta" ? tema.texto : "transparent";
  const tinta = tono === "tinta" ? tema.sobreAccion : tema.texto;
  const colorIcono = tono === "exito" ? tema.textoVerde : tinta;
  return (
    <View
      testID={testID}
      role={tono === "alerta" ? "alert" : "status"}
      accessibilityLiveRegion={tono === "alerta" ? "assertive" : "polite"}
      style={[estilos.aviso, esquina.m, { backgroundColor: fondo, borderColor: borde }, style]}
    >
      <Icono nombre={icono ?? ICONO[tono]} tamano={20} color={colorIcono} />
      <View style={estilos.texto}>
        <Texto style={{ color: tinta }}>
          {titulo ? <Texto nivel="cuerpo-fuerte" style={{ color: tinta }}>{`${titulo} `}</Texto> : null}
          {children}
        </Texto>
        {accion}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: espacio[3],
    paddingVertical: espacio[3],
    paddingHorizontal: espacio[4],
    borderWidth: 1,
  },
  texto: { flex: 1, gap: espacio[2], paddingTop: 2 },
});
