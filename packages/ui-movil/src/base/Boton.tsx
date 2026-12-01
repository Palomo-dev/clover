import { Children, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, medida, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "./Icono";
import { Giro } from "./Giro";
import { Texto } from "./Texto";
import { useNombreTema, useTema } from "./tema";
import { estiloFoco, type EstadoPulsable } from "./interaccion";

export type VarianteBoton = "principal" | "compra" | "secundario" | "texto";

export interface BotonProps {
  /** Texto del botón: empieza por verbo, sin signos de exclamación. */
  children?: ReactNode;
  /** `compra` = Verde Trébol con texto en tinta, una por pantalla. */
  variante?: VarianteBoton;
  /** Ocupa todo el ancho (cl-btn--bloque). */
  bloque?: boolean;
  icono?: NombreIcono;
  iconoFinal?: NombreIcono;
  /** Parte en Geist Mono después del texto, p. ej. "$ 160.000". */
  dato?: string;
  cargando?: boolean;
  deshabilitado?: boolean;
  onPress?: () => void;
  /** Texto accesible si el visible no basta. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const HUNDIDO_COMPRA = "#00A35F";

/** Botón en píldora de 48 px (equivale a cl-btn y sus variantes). */
export function Boton({
  children,
  variante = "principal",
  bloque = false,
  icono,
  iconoFinal,
  dato,
  cargando = false,
  deshabilitado = false,
  onPress,
  etiqueta,
  style,
  testID,
}: BotonProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  const inactivo = deshabilitado || cargando;

  let fondo: string = tema.accion;
  let tinta: string = tema.sobreAccion;
  let borde = "transparent";
  if (variante === "compra") {
    fondo = color.verdeTrebol;
    tinta = color.sobreVerde; // nunca blanco sobre verde
  } else if (variante === "secundario") {
    fondo = "transparent";
    tinta = tema.texto;
    borde = tema.texto;
  } else if (variante === "texto") {
    fondo = "transparent";
    tinta = tema.texto;
  }
  if (deshabilitado) {
    fondo = variante === "texto" ? "transparent" : tema.superficie2;
    tinta = tema.texto3;
    borde = "transparent";
  }

  const hundido = (estado: EstadoPulsable): string | null => {
    if (inactivo || !(estado.pressed || estado.hovered)) return null;
    if (variante === "compra") return HUNDIDO_COMPRA;
    if (variante === "secundario") return tema.superficie2;
    if (variante === "texto") return tema.superficie;
    return enNegativo ? color.neutro[100] : color.neutro[800];
  };

  const textoPlano = Children.toArray(children).every((h) => typeof h === "string" || typeof h === "number");
  const subrayado = variante === "texto" && !deshabilitado;

  return (
    <Pressable
      testID={testID}
      onPress={inactivo ? undefined : onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      style={(estado: EstadoPulsable) => [
        estilos.base,
        { backgroundColor: hundido(estado) ?? fondo, borderColor: borde },
        variante === "texto" ? { paddingHorizontal: espacio[3] } : null,
        bloque ? estilos.bloque : null,
        estiloFoco(estado, tema, 3),
        style,
      ]}
    >
      {cargando ? (
        <Giro tamano={20} negativo={variante === "principal" ? !enNegativo : enNegativo && variante !== "compra"} />
      ) : icono ? (
        <Icono nombre={icono} tamano={20} color={tinta} />
      ) : null}
      {children !== undefined && children !== null ? (
        textoPlano ? (
          <Texto
            nivel="cuerpo-fuerte"
            numberOfLines={1}
            style={[{ color: tinta, lineHeight: 20 }, subrayado ? estilos.subrayado : null]}
          >
            {children}
          </Texto>
        ) : (
          <View style={estilos.fila}>{children}</View>
        )
      ) : null}
      {dato ? (
        <Texto mono nivel="cuerpo" style={{ color: tinta, lineHeight: 20 }}>
          {dato}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={tinta} /> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: espacio[2],
    minHeight: medida.controlAlto,
    paddingHorizontal: espacio[5],
    borderWidth: 1,
    borderRadius: radio.pildora,
  },
  bloque: { alignSelf: "stretch" },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  subrayado: { textDecorationLine: "underline" },
});
