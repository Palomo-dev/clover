import { iconos, type NodoIcono, type NombreIcono } from "@clover/tokens/iconos";
import { memo, type ReactElement } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { useTema } from "./Texto";

export type { NombreIcono };

export interface PropsIcono {
  nombre: NombreIcono;
  tamano?: 16 | 20 | 24 | 32 | 48;
  color?: string;
  /** Si el ícono comunica algo por sí solo, su nombre para el lector de pantalla. Sin etiqueta es decorativo. */
  etiqueta?: string;
}

/** Atributos de trazo de los íconos nuevos: 2 px con extremos redondeados (SISTEMA.md, decisión 21). */
const TRAZO = { strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function nodo(n: NodoIcono, i: number, colorIcono: string): ReactElement {
  const a: Record<string, string> = { ...n.atributos };
  for (const k of ["fill", "stroke"]) if (a[k] === "currentColor") a[k] = colorIcono;
  const conTrazo = a.stroke && a.stroke !== "none" ? TRAZO : {};
  if (n.tipo === "g") {
    return (
      <G key={i} {...conTrazo} {...a}>
        {n.hijos?.map((h, j) => nodo(h, j, colorIcono))}
      </G>
    );
  }
  if (n.tipo === "circle") return <Circle key={i} {...a} />;
  return <Path key={i} {...a} />;
}

/** Ícono del sistema de Clover (los 88 de `@clover/tokens/iconos`). Decorativo por defecto. */
export const Icono = memo(function Icono({ nombre, tamano = 24, color, etiqueta }: PropsIcono) {
  const tema = useTema();
  const datos = iconos[nombre];
  const c = color ?? tema.texto;
  return (
    <View
      accessible={Boolean(etiqueta)}
      accessibilityLabel={etiqueta}
      accessibilityRole={etiqueta ? "image" : undefined}
      importantForAccessibility={etiqueta ? "yes" : "no-hide-descendants"}
      style={{ width: tamano, height: tamano }}
    >
      <Svg width={tamano} height={tamano} viewBox={datos.viewBox} fill="none">
        {datos.nodos.map((n, i) => nodo(n, i, c))}
      </Svg>
    </View>
  );
});
