import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "../base/nativo";
import Svg, { Circle, G, Line, Path, Text as TextoSvg } from "react-native-svg";
import { color, espacio } from "@clover/tokens";
import { useTema } from "../base";
import { Dato, sans } from "./_comun";
import {
  EncabezadoLista,
  FilaLista,
  MarcoGrafica,
  SinDatos,
  anchoMono12,
  extremos,
  formatoPorDefecto,
  marcasEje,
  techoRedondo,
  textoSvgMono,
  type DatoGrafica,
  type ModoTabla,
} from "./graficas";

export type PuntoLinea = DatoGrafica;

export interface SerieLinea {
  nombre: string;
  puntos: PuntoLinea[];
  /** La serie buena o la que importa (ventas reales frente a la meta): va en Verde Trébol con puntos de borde tinta. Una sola. */
  resaltada?: boolean;
}

export interface GraficaLineaProps {
  titulo: string;
  descripcion?: ReactNode;
  /** Todas las series comparten las etiquetas del eje X, en el mismo orden. */
  series: SerieLinea[];
  formato?: (valor: number) => string;
  /** Encabezado de la columna de etiquetas en la lista. Por defecto «Periodo». */
  nombreEje?: string;
  /** Alto del dibujo. Por defecto 160 en móvil. */
  alto?: number;
  /** Lista equivalente: «alternable» (botón), «visible» u «oculta». Por defecto «alternable». */
  tabla?: ModoTabla;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Trazo de cada serie: la resaltada en verde; las demás en tinta y grises, distintas también sin color. */
interface Trazo {
  stroke: string;
  ancho: number;
  guiones?: string;
}
const trazoDe = (serie: SerieLinea, i: number, tinta: string, gris: string, gris2: string): Trazo => {
  if (serie.resaltada) return { stroke: color.protagonista, ancho: 3 };
  const sinResaltar: Trazo[] = [
    { stroke: tinta, ancho: 2 },
    { stroke: gris, ancho: 2, guiones: "6 4" },
    { stroke: gris2, ancho: 2, guiones: "2 4" },
  ];
  return sinResaltar[i % sinResaltar.length] ?? { stroke: tinta, ancho: 2 };
};

export const resumirLinea = (titulo: string, series: readonly SerieLinea[], formato: (v: number) => string): string => {
  if (series.length === 0 || series.every((s) => s.puntos.length === 0)) return `${titulo}. Sin datos todavía.`;
  const partes = [`${titulo}. Gráfica de línea con ${series.length} ${series.length === 1 ? "serie" : "series"}.`];
  for (const s of series) {
    const primero = s.puntos[0];
    const ultimo = s.puntos[s.puntos.length - 1];
    if (!primero || !ultimo) continue;
    const { mayor } = extremos(s.puntos);
    partes.push(
      `${s.nombre}: de ${formato(primero.valor)} (${primero.etiqueta}) a ${formato(ultimo.valor)} (${ultimo.etiqueta})` +
        (mayor ? `; máximo ${formato(mayor.valor)} (${mayor.etiqueta}).` : "."),
    );
  }
  return partes.join(" ");
};

/**
 * Gráfica de línea en SVG propio. Componente nuevo. La serie resaltada va en Verde Trébol con puntos
 * de borde tinta; las demás en tinta, gris discontinuo o gris punteado. Ejes y valores en mono.
 */
export function GraficaLinea({
  series,
  formato = formatoPorDefecto,
  titulo,
  descripcion,
  nombreEje = "Periodo",
  alto = 160,
  tabla = "alternable",
  style,
  testID,
}: GraficaLineaProps) {
  const tema = useTema();
  const etiquetas = series[0]?.puntos.map((p) => p.etiqueta) ?? [];
  const todos = series.flatMap((s) => s.puntos.map((p) => p.valor));
  const techo = techoRedondo(Math.max(0, ...todos));
  const marcas = marcasEje(techo, formato);
  const resumen = resumirLinea(titulo, series, formato);
  const gris = tema.textoTerciario;
  const gris2 = tema.textoTerciario;

  const dibujar = (ancho: number) => {
    if (etiquetas.length === 0) return <SinDatos />;
    const ejeIzq = Math.max(...marcas.map((m) => anchoMono12(formato(m)))) + 8;
    const arriba = 8;
    const abajo = 22;
    const derecha = 8;
    const zona = Math.max(40, ancho - ejeIzq - derecha);
    const n = Math.max(1, etiquetas.length);
    const x = (i: number) => ejeIzq + (n === 1 ? zona / 2 : (zona * i) / (n - 1));
    const y = (v: number) => arriba + alto - (Math.max(0, v) / techo) * alto;
    const etiquetaMasLarga = Math.max(...etiquetas.map(anchoMono12), 1);
    const cada = Math.max(1, Math.ceil((etiquetaMasLarga + 8) / (zona / Math.max(1, n - 1))));
    // La resaltada se dibuja al final, encima de las demás.
    const orden = series.map((s, i) => ({ s, i })).sort((a, b) => Number(Boolean(a.s.resaltada)) - Number(Boolean(b.s.resaltada)));
    return (
      <Svg width={ancho} height={arriba + alto + abajo}>
        {marcas.map((m) => (
          <G key={m}>
            <Line x1={ejeIzq} x2={ancho - derecha} y1={y(m)} y2={y(m)} stroke={m === 0 ? tema.bordeCampo : tema.borde} strokeWidth={1} />
            <TextoSvg {...textoSvgMono} x={ejeIzq - 8} y={y(m) + 4} fill={tema.textoTerciario} textAnchor="end">
              {formato(m)}
            </TextoSvg>
          </G>
        ))}
        {etiquetas.map((e, i) =>
          i % cada === 0 || i === n - 1 ? (
            <TextoSvg
              key={`${e}-${i}`}
              {...textoSvgMono}
              x={x(i)}
              y={arriba + alto + 16}
              fill={tema.textoTerciario}
              textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
            >
              {e}
            </TextoSvg>
          ) : null,
        )}
        {orden.map(({ s, i }) => {
          const t = trazoDe(s, i, tema.texto, gris, gris2);
          const d = s.puntos.map((p, j) => `${j === 0 ? "M" : "L"}${x(j)} ${y(p.valor)}`).join("");
          return (
            <G key={s.nombre}>
              <Path
                testID={s.resaltada ? "linea-resaltada" : `linea-${i}`}
                d={d}
                fill="none"
                stroke={t.stroke}
                strokeWidth={t.ancho}
                strokeDasharray={t.guiones}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {s.resaltada
                ? s.puntos.map((p, j) => (
                    <Circle key={j} cx={x(j)} cy={y(p.valor)} r={6} fill={color.protagonista} stroke={tema.superficieElevada} strokeWidth={3} />
                  ))
                : null}
            </G>
          );
        })}
      </Svg>
    );
  };

  const leyenda = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espacio[5], rowGap: espacio[2] }}
    >
      {series.map((s, i) => {
        const t = trazoDe(s, i, tema.texto, gris, gris2);
        return (
          <View key={s.nombre} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Svg width={24} height={12}>
              <Line x1={2} x2={22} y1={6} y2={6} stroke={t.stroke} strokeWidth={t.ancho} strokeDasharray={t.guiones} strokeLinecap="round" />
              {s.resaltada ? <Circle cx={12} cy={6} r={4} fill={color.protagonista} /> : null}
            </Svg>
            <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>{s.nombre}</Text>
          </View>
        );
      })}
    </View>
  );

  return (
    <MarcoGrafica
      testID={testID}
      style={style}
      titulo={titulo}
      descripcion={descripcion}
      resumen={resumen}
      tabla={tabla}
      dibujo={dibujar}
      leyenda={leyenda}
      lista={[
        <EncabezadoLista key="encabezado" eje={nombreEje} valores={series.map((s) => s.nombre)} />,
        ...etiquetas.map((e, i) => (
        <FilaLista
          key={`${e}-${i}`}
          etiqueta={e}
          nombre={`${e}: ${series
            .map((s) => {
              const p = s.puntos[i];
              return p ? `${s.nombre} ${formato(p.valor)}` : null;
            })
            .filter(Boolean)
            .join(", ")}`}
          ultima={i === etiquetas.length - 1}
        >
          {series.map((s) => {
            const p = s.puntos[i];
            return p ? (
              <View key={s.nombre} style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[1] }}>
                {series.length > 1 ? <Text style={[sans("pie"), { color: tema.textoTerciario }]}>{s.nombre}</Text> : null}
                <Dato colorTexto={s.resaltada ? tema.textoSecundario : tema.texto}>{formato(p.valor)}</Dato>
              </View>
            ) : null;
          })}
        </FilaLista>
      )),
      ]}
    />
  );
}
