import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "./nativo";
import { color, medida, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "./Icono";
import { useTema } from "./tema";
import { useTraduccion } from "./traduccion";
import { Vidrio } from "./Vidrio";
import { useReducirMovimiento } from "./movimiento";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "./interaccion";

/** `relleno` blanco con borde; `tinta` negro; `compra` Trébol (enviar); `sobre-video`, círculo de vidrio oscuro sobre foto o video. */
export type VarianteBotonIcono = "normal" | "relleno" | "tinta" | "compra" | "sobre-video";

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
  const traducir = useTraduccion();
  const reducir = useReducirMovimiento();
  const enVidrio = variante === "sobre-video" && !presionado;
  let fondo = "transparent";
  let tinta: string = tema.texto;
  if (variante === "relleno") fondo = tema.superficieElevada;
  if (variante === "compra") {
    fondo = color.protagonista;
    tinta = color.sobreProtagonista;
  }
  if (variante === "tinta") {
    fondo = tema.accion;
    tinta = tema.sobreAccion;
  }
  if (variante === "sobre-video") {
    fondo = presionado ? color.lienzo : "transparent";
    tinta = presionado ? color.texto : color.lienzo;
  }
  if (presionado && variante !== "sobre-video") {
    fondo = tema.accion;
    tinta = tema.sobreAccion;
  }
  if (deshabilitado) {
    tinta = tema.textoDeshabilitado;
    if (variante === "tinta" || variante === "compra") fondo = tema.superficieHundida;
  }

  const hundido = (e: EstadoPulsable): string | null => {
    if (deshabilitado || !(e.pressed || e.hovered)) return null;
    if (variante === "compra") return color.protagonistaHundido;
    if (variante === "tinta" || (presionado && variante !== "sobre-video")) return tema.accionHundida;
    if (variante === "normal" || variante === "relleno") return tema.superficieHundida;
    return null;
  };

  return (
    <Pressable
      testID={testID}
      onPress={deshabilitado ? undefined : onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={traducir ? traducir(etiqueta) : etiqueta}
      accessibilityState={{ disabled: deshabilitado, selected: presionado }}
      style={(e: EstadoPulsable) => [
        {
          width: medida.areaTactil,
          height: medida.areaTactil,
          borderRadius: medida.areaTactil / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: hundido(e) ?? fondo,
        },
        variante === "relleno" && !presionado ? sombra.tarjeta : null,
        deshabilitado ? null : estiloPulsado(e, reducir),
        estiloFoco(e, tema),
        style,
      ]}
    >
      {enVidrio ? <Vidrio modo="oscuro" forma="circulo" interactivo style={StyleSheet.absoluteFill} /> : null}
      {/* En su propia vista para que en web quede por encima del vidrio, que va en posición absoluta. */}
      <View pointerEvents="none">
        <Icono nombre={icono} tamano={tamanoIcono} color={tinta} />
      </View>
    </Pressable>
  );
}
