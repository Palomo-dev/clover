import { createElement, type ComponentType, type ReactNode } from "react";
import { Platform } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { color } from "@clover/tokens";
import { CAJA_ILUSTRACION, colorear, ilustraciones, type NodoIlustracion, type NombreCategoria, type PapelIlustracion } from "@clover/tokens/categorias";

export interface IlustracionProps {
  categoria: NombreCategoria;
  /** 44 en los intereses; 28 a 48 en el marcador de una rifa sin foto. */
  tamano?: number;
  /** Sobre un relleno Verde Trébol el acento pasa a blanco. */
  sobreTrebol?: boolean;
  /** Sobre Pino o negro el dibujo pasa a Menta. */
  sobreOscuro?: boolean;
  testID?: string;
}

const COMPONENTES = { g: G, path: Path, circle: Circle, rect: Rect } as unknown as Record<NodoIlustracion["tipo"], ComponentType<Record<string, unknown>>>;

const pintar = (nodos: readonly NodoIlustracion[], colores: Record<PapelIlustracion, string>): ReactNode[] =>
  nodos.map((n, i) => createElement(COMPONENTES[n.tipo], { key: i, ...colorear(n, colores) }, n.hijos ? pintar(n.hijos, colores) : undefined));

/** Dibujo de una categoría de premio, en negro con acento Trébol. Es decorativo: la categoría se dice con palabra. */
export function Ilustracion({ categoria, tamano = 44, sobreTrebol = false, sobreOscuro = false, testID }: IlustracionProps) {
  const colores = {
    tinta: sobreOscuro ? color.energia : color.estructura,
    acento: sobreTrebol ? color.lienzo : color.protagonista,
    fondo: sobreTrebol ? color.protagonista : sobreOscuro ? color.sobreEnergia : color.lienzo,
  };
  return (
    <Svg
      width={tamano}
      height={tamano}
      viewBox={CAJA_ILUSTRACION}
      testID={testID}
      {...(Platform.OS === "web" ? { "aria-hidden": true } : { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const })}
    >
      {pintar(ilustraciones[categoria], colores)}
    </Svg>
  );
}
