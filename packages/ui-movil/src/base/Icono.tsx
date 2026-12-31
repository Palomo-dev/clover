import { createElement, type ComponentType, type ReactNode } from "react";
import { Platform } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { iconos, type NodoIcono, type NombreIcono } from "@clover/tokens/iconos";
import { useTema } from "./tema";
import { useEtiqueta } from "./traduccion";

export type TamanoIcono = 16 | 20 | 24 | 32 | 48 | 96;

export interface IconoProps {
  nombre: NombreIcono;
  /** 24 en interfaz, 20 en listas densas, 16 en etiquetas y sellos, 32–48 en estados vacíos, 96 en un bloque de ilustración. */
  tamano?: TamanoIcono;
  /** Color; por defecto el texto del tema. Verde sobre blanco: `temas.claro.textoVerde`, nunca Verde Trébol. */
  color?: string;
  /** Si el ícono comunica algo por sí solo, su texto accesible. Sin etiqueta es decorativo. */
  etiqueta?: string;
  testID?: string;
}

const COMPONENTES = { g: G, path: Path, circle: Circle } as unknown as Record<NodoIcono["tipo"], ComponentType<Record<string, unknown>>>;

const pintar = (nodos: readonly NodoIcono[], color: string): ReactNode[] =>
  nodos.map((n, i) => {
    const props: Record<string, string | number> = { key: i };
    for (const [k, v] of Object.entries(n.atributos)) props[k] = v === "currentColor" ? color : v;
    return createElement(COMPONENTES[n.tipo], props, n.hijos ? pintar(n.hijos, color) : undefined);
  });

/**
 * En la web react-native-svg pinta un <svg> y pasa las props tal cual: ahí van aria-*.
 * En iOS y Android van las props de accesibilidad de React Native.
 */
const accesibilidad = (etiqueta?: string): Record<string, unknown> =>
  Platform.OS === "web"
    ? etiqueta
      ? { role: "img", "aria-label": etiqueta }
      : { "aria-hidden": true, focusable: "false" }
    : {
        accessible: Boolean(etiqueta),
        accessibilityRole: etiqueta ? "image" : undefined,
        accessibilityLabel: etiqueta,
        importantForAccessibility: etiqueta ? "yes" : "no-hide-descendants",
        accessibilityElementsHidden: !etiqueta,
      };

/** Ícono de Clover (equivale a cl-icono). */
export function Icono({ nombre, tamano = 24, color, etiqueta, testID }: IconoProps) {
  const decir = useEtiqueta();
  const tema = useTema();
  const tinta = color ?? tema.texto;
  const datos = iconos[nombre];
  return (
    <Svg
      width={tamano}
      height={tamano}
      viewBox={datos.viewBox}
      color={tinta}
      testID={testID}
      {...accesibilidad(decir(etiqueta))}
    >
      {pintar(datos.nodos, tinta)}
    </Svg>
  );
}
