"use client";

import { useRef, type ReactNode } from "react";
import { formatoNumero } from "./formato";
import { MarcoGrafica, anchoMono12, cadaCuantas, escalaBonita, useAncho, type ModoTabla } from "./graficas-comun";

export interface DatoBarra {
  /** Etiqueta del eje X, ya escrita: «24/11», «Lun», «Semana 3». */
  etiqueta: string;
  valor: number;
}

export interface GraficaBarrasProps {
  /** Título de la gráfica (y de su tabla). */
  titulo: string;
  /** Texto de apoyo bajo el título, por ejemplo el periodo. */
  descripcion?: ReactNode;
  datos: DatoBarra[];
  /** Cómo escribir un valor: por defecto «12.400»; para dinero, `formatoPesos`. */
  formato?: (valor: number) => string;
  /** Índice de la barra resaltada (en Verde Trébol con borde de tinta y su valor encima). */
  resaltada?: number;
  /** Encabezado de la columna de etiquetas en la tabla. Por defecto «Periodo». */
  nombreEje?: string;
  /** Encabezado de la columna de valores en la tabla. Por defecto «Valor». */
  nombreValor?: string;
  /** Alto del dibujo en px. Por defecto 240. */
  alto?: number;
  /** Tabla equivalente: «alternable» (botón), «visible» u «oculta» (solo lectores de pantalla). */
  tabla?: ModoTabla;
  className?: string;
}

const ARRIBA = 24;
const ABAJO = 28;
const DERECHA = 8;

/** Barra con la esquina ganadora: arriba a la izquierda redondeada, arriba a la derecha recta. */
const barra = (x: number, y: number, w: number, h: number) => {
  const r = Math.max(0, Math.min(4, w / 2, h));
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w}V${y + h}Z`;
};

/** Gráfica de barras en SVG propio, sin librerías, con su tabla equivalente accesible. */
export function GraficaBarras({
  titulo,
  descripcion,
  datos,
  formato = (v) => formatoNumero(v),
  resaltada,
  nombreEje = "Periodo",
  nombreValor = "Valor",
  alto = 240,
  tabla = "alternable",
  className,
}: GraficaBarrasProps) {
  const lienzo = useRef<HTMLDivElement>(null);
  const ancho = useAncho(lienzo, 640);

  const { tope, marcas } = escalaBonita(Math.max(0, ...datos.map((d) => d.valor)));
  const izquierda = Math.max(...marcas.map((m) => anchoMono12(formato(m)))) + 12;
  // La última etiqueta del eje X va centrada en su barra: deja espacio para su mitad.
  const derecha = Math.max(DERECHA, anchoMono12(datos.at(-1)?.etiqueta ?? "") / 2);
  const anchoUtil = Math.max(1, ancho - izquierda - derecha);
  const altoUtil = Math.max(1, alto - ARRIBA - ABAJO);
  const banda = anchoUtil / Math.max(1, datos.length);
  const anchoBarra = Math.max(2, Math.min(48, banda * 0.64));
  const y = (v: number) => ARRIBA + altoUtil - (Math.max(0, v) / tope) * altoUtil;
  const salto = cadaCuantas(datos.map((d) => d.etiqueta), anchoUtil);

  const dibujo = (
    <div ref={lienzo} className="cl-grafica__lienzo">
      <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true" focusable="false">
        <g className="cl-grafica__rejilla">
          {marcas.map((m) => (
            <g key={m}>
              <line x1={izquierda} x2={ancho - derecha} y1={y(m)} y2={y(m)} className={m === 0 ? "cl-grafica__base" : undefined} />
              <text x={izquierda - 8} y={y(m)} dy="0.32em" textAnchor="end">
                {formato(m)}
              </text>
            </g>
          ))}
        </g>
        <g>
          {datos.map((d, i) => {
            const x = izquierda + i * banda + (banda - anchoBarra) / 2;
            const top = y(d.valor);
            const esResaltada = i === resaltada;
            return (
              <g key={`${d.etiqueta}-${i}`}>
                <path
                  d={barra(x, top, anchoBarra, ARRIBA + altoUtil - top)}
                  className={esResaltada ? "cl-grafica__barra is-resaltada" : "cl-grafica__barra"}
                />
                {esResaltada && (
                  <text x={x + anchoBarra / 2} y={top - 8} textAnchor="middle" className="cl-grafica__valor">
                    {formato(d.valor)}
                  </text>
                )}
                {(esResaltada || (i % salto === 0 && (resaltada === undefined || Math.abs(i - resaltada) >= salto))) && (
                  <text x={x + anchoBarra / 2} y={alto - 8} textAnchor="middle" className="cl-grafica__eje-x">
                    {d.etiqueta}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );

  const tablaEquivalente = (
    <table className="cl-grafica__datos">
      <caption className="cl-solo-lector">{titulo}</caption>
      <thead>
        <tr>
          <th scope="col">{nombreEje}</th>
          <th scope="col" className="cl-tabla__num">
            {nombreValor}
          </th>
        </tr>
      </thead>
      <tbody>
        {datos.map((d, i) => (
          <tr key={`${d.etiqueta}-${i}`} className={i === resaltada ? "is-resaltada" : undefined}>
            <th scope="row" className="cl-dato">
              {d.etiqueta}
            </th>
            <td className="cl-dato cl-tabla__num">
              {formato(d.valor)}
              {i === resaltada && <span className="cl-solo-lector"> (resaltado)</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <MarcoGrafica
      titulo={titulo}
      descripcion={descripcion}
      className={className}
      dibujo={dibujo}
      tabla={tablaEquivalente}
      modoTabla={tabla}
    />
  );
}
