import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Svg, { G, Line, Path, Text as TextoSvg } from "react-native-svg";
import { color } from "@clover/tokens";
import { useTema, useTemaOscuro } from "../base";
import { Dato } from "./_comun";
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
  textoSvgValor,
  type DatoGrafica,
  type ModoTabla,
} from "./graficas";

/** Las barras que no se resaltan: gris verdoso, y Menta tenue sobre negro o Pino. */
const BARRA = "#C2D0C9";
const BARRA_OSCURA = "rgba(184,245,212,.28)";

/** Una barra: etiqueta del eje X ya escrita y su valor. */
export type DatoBarra = DatoGrafica;

export interface GraficaBarrasProps {
  /** Título de la gráfica (y de su lista); abre el resumen accesible. */
  titulo: string;
  /** Texto de apoyo bajo el título, por ejemplo el periodo. */
  descripcion?: ReactNode;
  /** Una barra por dato. Valores de 0 en adelante. */
  datos: DatoBarra[];
  /** Cómo escribir un valor: por defecto «12.400»; para dinero, `formatoPesos`. */
  formato?: (valor: number) => string;
  /** Índice de la barra resaltada (en Verde Trébol con borde de tinta y su valor encima). */
  resaltada?: number;
  /** Encabezado de la columna de etiquetas en la lista. Por defecto «Periodo». */
  nombreEje?: string;
  /** Encabezado de la columna de valores en la lista. Por defecto «Valor». */
  nombreValor?: string;
  /** Alto del dibujo, sin las etiquetas. Por defecto 160 en móvil (240 en la web). */
  alto?: number;
  /** Lista equivalente: «alternable» (botón), «visible» u «oculta». Por defecto «alternable». */
  tabla?: ModoTabla;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Resumen en palabras para lectores de pantalla. */
export const resumirBarras = (titulo: string, datos: readonly DatoGrafica[], formato: (v: number) => string, resaltada?: number): string => {
  if (datos.length === 0) return `${titulo}. Sin datos todavía.`;
  const { mayor, menor } = extremos(datos);
  const partes = [`${titulo}. Gráfica de barras con ${datos.length} ${datos.length === 1 ? "dato" : "datos"}.`];
  if (mayor && menor) partes.push(`Mayor: ${mayor.etiqueta}, ${formato(mayor.valor)}. Menor: ${menor.etiqueta}, ${formato(menor.valor)}.`);
  const r = resaltada !== undefined ? datos[resaltada] : undefined;
  if (r) partes.push(`Resaltado: ${r.etiqueta}, ${formato(r.valor)}.`);
  return partes.join(" ");
};

/** Barra con la esquina ganadora: superior izquierda redondeada, superior derecha recta, base plana. */
const barra = (x: number, y: number, w: number, h: number, r: number): string => {
  const rr = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + w}V${y + h}Z`;
};

/**
 * Gráfica de barras en SVG propio (react-native-svg). Componente nuevo: el diseño solo tenía `cl-cifra`.
 * Barras grises; la resaltada en Verde Trébol con borde tinta. Ejes y valores en mono.
 */
export function GraficaBarras({
  datos,
  formato = formatoPorDefecto,
  resaltada,
  titulo,
  descripcion,
  nombreEje = "Periodo",
  nombreValor = "Valor",
  alto = 160,
  tabla = "alternable",
  style,
  testID,
}: GraficaBarrasProps) {
  const tema = useTema();
  const oscuro = useTemaOscuro();
  const techo = techoRedondo(Math.max(0, ...datos.map((d) => d.valor)));
  const marcas = marcasEje(techo, formato);
  const resumen = resumirBarras(titulo, datos, formato, resaltada);

  const dibujar = (ancho: number) => {
    if (datos.length === 0) return <SinDatos />;
    const ejeIzq = Math.max(...marcas.map((m) => anchoMono12(formato(m)))) + 8;
    const arriba = 20; // espacio para el valor de la barra resaltada
    const abajo = 22; // etiquetas del eje x
    const zonaAncho = Math.max(40, ancho - ejeIzq);
    const n = Math.max(1, datos.length);
    const paso = zonaAncho / n;
    const anchoBarra = Math.max(4, Math.min(40, paso * 0.64));
    const y = (v: number) => arriba + alto - (Math.max(0, v) / techo) * alto;
    // Muestra una etiqueta del eje x cada `cada` barras para que no se monten.
    const etiquetaMasLarga = Math.max(...datos.map((d) => anchoMono12(d.etiqueta)), 1);
    const cada = Math.max(1, Math.ceil((etiquetaMasLarga + 6) / paso));
    return (
      <Svg width={ancho} height={arriba + alto + abajo}>
        {marcas.map((m) => (
          <G key={m}>
            <Line x1={ejeIzq} x2={ancho} y1={y(m)} y2={y(m)} stroke={m === 0 ? tema.bordeCampo : tema.borde} strokeWidth={1} />
            <TextoSvg {...textoSvgMono} x={ejeIzq - 8} y={y(m) + 4} fill={tema.textoTerciario} textAnchor="end">
              {formato(m)}
            </TextoSvg>
          </G>
        ))}
        {datos.map((d, i) => {
          const x = ejeIzq + paso * i + (paso - anchoBarra) / 2;
          const esResaltada = i === resaltada;
          const h = Math.max(0, y(0) - y(d.valor));
          return (
            <G key={`${d.etiqueta}-${i}`}>
              {h > 0 ? (
                <Path
                  testID={esResaltada ? "barra-resaltada" : `barra-${i}`}
                  d={barra(x, y(d.valor), anchoBarra, h, Math.min(10, anchoBarra / 3))}
                  fill={esResaltada ? color.protagonista : oscuro ? BARRA_OSCURA : BARRA}
                />
              ) : null}
              {esResaltada ? (
                <TextoSvg {...textoSvgValor} x={x + anchoBarra / 2} y={y(d.valor) - 6} fill={tema.texto} textAnchor="middle">
                  {formato(d.valor)}
                </TextoSvg>
              ) : null}
              {i % cada === 0 || esResaltada ? (
                <TextoSvg
                  {...textoSvgMono}
                  x={x + anchoBarra / 2}
                  y={arriba + alto + 16}
                  fill={esResaltada ? tema.texto : tema.textoTerciario}
                  textAnchor="middle"
                >
                  {d.etiqueta}
                </TextoSvg>
              ) : null}
            </G>
          );
        })}
      </Svg>
    );
  };

  return (
    <MarcoGrafica
      testID={testID}
      style={style}
      titulo={titulo}
      descripcion={descripcion}
      resumen={resumen}
      tabla={tabla}
      dibujo={dibujar}
      lista={
        <>
          <EncabezadoLista eje={nombreEje} valores={[nombreValor]} />
          {datos.map((d, i) => (
            <FilaLista
              key={`${d.etiqueta}-${i}`}
              etiqueta={d.etiqueta}
              nombre={`${d.etiqueta}: ${formato(d.valor)}${i === resaltada ? ", resaltado" : ""}`}
              resaltada={i === resaltada}
              ultima={i === datos.length - 1}
            >
              <Dato>{formato(d.valor)}</Dato>
            </FilaLista>
          ))}
        </>
      }
    />
  );
}
