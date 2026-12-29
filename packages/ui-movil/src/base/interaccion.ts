import { Platform, type Insets, type PressableStateCallbackType, type ViewStyle } from "react-native";
import { medida, movimiento } from "@clover/tokens";
import type { Tema } from "@clover/tokens";

/** Estado de Pressable; react-native-web añade `hovered` y `focused`. */
export type EstadoPulsable = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

/** Anillo de foco visible (solo aparece con teclado en la web; en iOS y Android no hay `focused`). */
export const estiloFoco = (estado: EstadoPulsable, tema: Tema, separacion = 2): ViewStyle | null =>
  estado.focused
    ? ({ outlineWidth: 2, outlineStyle: "solid", outlineColor: tema.foco, outlineOffset: separacion } as ViewStyle)
    : null;

/** hitSlop para llegar a 48 × 48 cuando lo visible es más chico. */
export const holgura = (ancho: number, alto: number): Insets | undefined => {
  const h = Math.max(0, Math.ceil((medida.areaTactil - ancho) / 2));
  const v = Math.max(0, Math.ceil((medida.areaTactil - alto) / 2));
  return h || v ? { top: v, bottom: v, left: h, right: h } : undefined;
};

/** Pulsación: encoge al 97 %. Con «reducir movimiento» no hay escala. En la web se anima en 120 ms. */
export const estiloPulsado = (estado: EstadoPulsable, reducir: boolean): ViewStyle | null =>
  reducir
    ? null
    : ({
        transform: [{ scale: estado.pressed ? movimiento.escalaPulsado : 1 }],
        ...(Platform.OS === "web"
          ? {
              transitionProperty: "transform, background-color",
              transitionDuration: `${movimiento.pulsacionMs}ms`,
              transitionTimingFunction: movimiento.curvaCss,
            }
          : null),
      } as ViewStyle);
