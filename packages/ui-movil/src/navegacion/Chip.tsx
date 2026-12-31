import { useContext, type ReactNode } from "react";
import { ContextoSugerencias } from "./contextoChips";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { espacio, medida, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFoco, estiloPulsado, holgura, type EstadoPulsable } from "../base/interaccion";

export interface ChipProps {
  children: ReactNode;
  seleccionado?: boolean;
  icono?: NombreIcono;
  /** Añadido móvil: ícono al final («Precio ▾»). */
  iconoFinal?: NombreIcono;
  /** Añadido móvil: cuenta, como cifra (cl-chip__cuenta). */
  cuenta?: string | number;
  /** Añadido móvil: borde discontinuo (sugerencias del chat). */
  discontinuo?: boolean;
  deshabilitado?: boolean;
  /** Texto accesible si el visible no basta («5 boletos»). */
  etiqueta?: string;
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
  etiqueta,
  onPress,
  style,
  testID,
}: ChipProps) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const sugerencia = useContext(ContextoSugerencias);
  const discontinuo = discontinuoProp ?? sugerencia;
  const tinta = deshabilitado ? tema.textoDeshabilitado : seleccionado ? tema.sobreAccion : tema.texto;
  const fondo = (e: EstadoPulsable): string => {
    const hundido = (e.hovered || e.pressed) && !deshabilitado;
    if (seleccionado) return hundido ? tema.accionHundida : tema.accion;
    return hundido ? tema.superficieHundida : tema.fondo;
  };
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: seleccionado, disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      hitSlop={holgura(0, medida.chipAlto)}
      style={(e: EstadoPulsable) => [
        estilos.chip,
        {
          borderStyle: discontinuo ? "dashed" : "solid",
          backgroundColor: fondo(e),
          borderColor: seleccionado ? "transparent" : tema.borde,
        },
        deshabilitado ? null : estiloPulsado(e, reducir),
        estiloFoco(e, tema),
        style,
      ]}
    >
      {icono ? <Icono nombre={icono} tamano={16} color={tinta} /> : null}
      <Texto nivel="compacto" style={[estiloFamilia(600), { color: tinta }]}>
        {children}
      </Texto>
      {cuenta !== undefined ? (
        <Texto nivel="metadato" mono style={{ color: tinta }}>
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
    // Mínimo, no fijo: con el texto del sistema grande el chip crece.
    minHeight: medida.chipAlto,
    paddingHorizontal: espacio[4],
    borderWidth: 1,
    borderRadius: radio.pildora,
  },
});
