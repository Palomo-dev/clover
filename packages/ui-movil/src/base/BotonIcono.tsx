import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { color, medida } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "./Icono";
import { useNombreTema, useTema } from "./tema";
import { estiloFoco, type EstadoPulsable } from "./interaccion";

/** `relleno` es un añadido móvil (cl-btn-icono--relleno); `sobre-video` es el círculo translúcido del video. */
export type VarianteBotonIcono = "normal" | "relleno" | "tinta" | "sobre-video";

export interface BotonIconoProps {
  icono: NombreIcono;
  /** Texto accesible obligatorio: el ícono solo no se lee. */
  etiqueta: string;
  variante?: VarianteBotonIcono;
  /** Botón que alterna (sonido, guardar): se anuncia como seleccionado. */
  presionado?: boolean;
  tamanoIcono?: TamanoIcono;
  deshabilitado?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Botón redondo de 48 × 48 con un ícono de 24 (equivale a cl-btn-icono). */
export function BotonIcono({
  icono,
  etiqueta,
  variante = "normal",
  presionado,
  tamanoIcono = 24,
  deshabilitado = false,
  onPress,
  style,
  testID,
}: BotonIconoProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  let fondo = "transparent";
  let tinta: string = tema.texto;
  let borde = "transparent";
  if (variante === "relleno") fondo = tema.superficie2;
  if (variante === "tinta") {
    fondo = tema.accion;
    tinta = tema.sobreAccion;
  }
  if (variante === "sobre-video") {
    fondo = presionado ? color.papel : "rgba(0,0,0,0.45)";
    tinta = presionado ? color.tinta : color.papel;
    borde = "rgba(255,255,255,0.2)";
  }
  if (deshabilitado) tinta = tema.texto3;

  const hundido = (e: EstadoPulsable): string | null => {
    if (deshabilitado || !(e.pressed || e.hovered)) return null;
    if (variante === "tinta") return enNegativo ? color.neutro[100] : color.neutro[800];
    if (variante === "normal") return tema.superficie;
    return null;
  };

  return (
    <Pressable
      testID={testID}
      onPress={deshabilitado ? undefined : onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado, selected: presionado }}
      style={(e: EstadoPulsable) => [
        {
          width: medida.areaTactil,
          height: medida.areaTactil,
          borderRadius: medida.areaTactil / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: hundido(e) ?? fondo,
          borderWidth: variante === "sobre-video" ? 1 : 0,
          borderColor: borde,
        },
        estiloFoco(e, tema),
        style,
      ]}
    >
      <Icono nombre={icono} tamano={tamanoIcono} color={tinta} />
    </Pressable>
  );
}
