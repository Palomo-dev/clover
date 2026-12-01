import { useContext, type ReactNode } from "react";
import { ContextoSugerencias } from "./contextoChips";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, holgura, type EstadoPulsable } from "../base/interaccion";

export interface ChipProps {
  children: ReactNode;
  seleccionado?: boolean;
  icono?: NombreIcono;
  /** Añadido móvil: ícono al final («Precio ▾»). */
  iconoFinal?: NombreIcono;
  /** Añadido móvil: cuenta en mono (cl-chip__cuenta). */
  cuenta?: string | number;
  /** Añadido móvil: borde discontinuo (sugerencias del chat). */
  discontinuo?: boolean;
  deshabilitado?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Chip de filtro en píldora (equivale a cl-chip): 40 a la vista, 48 de área táctil. El activo va en negro. */
export function Chip({
  children,
  seleccionado = false,
  icono,
  iconoFinal,
  cuenta,
  discontinuo: discontinuoProp,
  deshabilitado = false,
  onPress,
  style,
  testID,
}: ChipProps) {
  const tema = useTema();
  const sugerencia = useContext(ContextoSugerencias);
  const discontinuo = discontinuoProp ?? sugerencia;
  const tinta = deshabilitado ? tema.texto3 : seleccionado ? tema.sobreAccion : tema.texto;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: seleccionado, disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      hitSlop={holgura(0, medida.chipAlto)}
      style={(e: EstadoPulsable) => [
        estilos.chip,
        {
          borderStyle: discontinuo ? "dashed" : "solid",
          backgroundColor: seleccionado ? tema.accion : tema.fondo,
          borderColor: seleccionado ? tema.accion : (e.hovered || e.pressed) && !deshabilitado ? tema.texto : tema.linea,
        },
        estiloFoco(e, tema),
        style,
      ]}
    >
      {icono ? <Icono nombre={icono} tamano={16} color={tinta} /> : null}
      <Texto numberOfLines={1} style={{ color: tinta, lineHeight: 20 }}>
        {children}
      </Texto>
      {cuenta !== undefined ? (
        <Texto nivel="pie" mono style={{ color: tinta }}>
          {String(cuenta)}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={16} color={tinta} /> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: medida.chipAlto,
    paddingHorizontal: espacio[4],
    borderWidth: 1,
    borderRadius: radio.pildora,
  },
});
