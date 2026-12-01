"use client";

import { useRef, type ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { formatoNumero } from "./formato";
import { MarcoGrafica, anchoMono12, cadaCuantas, escalaBonita, useAncho, type ModoTabla } from "./graficas-comun";

export interface PuntoLinea {
  etiqueta: string;
  valor: number;
}

export interface SerieLinea {
  nombre: string;
  puntos: PuntoLinea[];
  /**
   * La serie buena o la que importa (ventas reales frente a la meta): su último punto va en Verde Trébol
   * con borde de tinta y su valor escrito. Una sola por gráfica.
   */
  resaltada?: boolean;
}

export interface GraficaLineaProps {
  titulo: string;
  descripcion?: ReactNode;
  /** Todas las series comparten las etiquetas del eje X, en el mismo orden. */
  series: SerieLinea[];
  formato?: (valor: number) => string;
  /** Encabezado de la columna de etiquetas en la tabla. Por defecto «Periodo». */
  nombreEje?: string;
  alto?: number;
  tabla?: ModoTabla;
  className?: string;
}

const ARRIBA = 24;
const ABAJO = 28;

/** Trazo por posición: sin color, se distinguen por la forma de la línea. */
const TRAZOS = [
  { clase: "is-serie-1", guiones: undefined },
  { clase: "is-serie-2", guiones: "6 4" },
  { clase: "is-serie-3", guiones: "2 3" },
  { clase: "is-serie-4", guiones: "10 3 2 3" },
] as const;
const trazo = (i: number) => TRAZOS[i % TRAZOS.length] ?? TRAZOS[0];

/** Gráfica de línea en SVG propio, con leyenda por forma de trazo y tabla equivalente accesible. */
export function GraficaLinea({
  titulo,
  descripcion,
  series,
  formato = (v) => formatoNumero(v),
  nombreEje = "Periodo",
  alto = 240,
  tabla = "alternable",
  className,
}: GraficaLineaProps) {
  const lienzo = useRef<HTMLDivElement>(null);
  const ancho = useAncho(lienzo, 640);
  const etiquetas = series[0]?.puntos.map((p) => p.etiqueta) ?? [];
  const valores = series.flatMap((s) => s.puntos.map((p) => p.valor));
  const { tope, marcas } = escalaBonita(Math.max(0, ...valores));

  const ultimos = series.filter((s) => s.resaltada).map((s) => formato(s.puntos.at(-1)?.valor ?? 0));
  // A la derecha cabe la mitad de la última etiqueta del eje X y del valor resaltado (van centrados en el punto).
  const derecha = Math.max(16, anchoMono12(etiquetas.at(-1) ?? "") / 2 + 4, ...ultimos.map((u) => anchoMono12(u) / 2 + 4));
  const izquierda = Math.max(...marcas.map((m) => anchoMono12(formato(m)))) + 12;
  const anchoUtil = Math.max(1, ancho - izquierda - derecha);
  const altoUtil = Math.max(1, alto - ARRIBA - ABAJO);
  const pasoX = anchoUtil / Math.max(1, etiquetas.length - 1);
  const x = (i: number) => izquierda + (etiquetas.length === 1 ? anchoUtil / 2 : i * pasoX);
  const y = (v: number) => ARRIBA + altoUtil - (Math.max(0, v) / tope) * altoUtil;
  const salto = cadaCuantas(etiquetas, anchoUtil);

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
        {etiquetas.map((e, i) =>
          i % salto === 0 || i === etiquetas.length - 1 ? (
            <text key={`${e}-${i}`} x={x(i)} y={alto - 8} textAnchor="middle" className="cl-grafica__eje-x">
              {e}
            </text>
          ) : null,
        )}
        {series.map((s, i) => {
          const t = trazo(i);
          const ultimo = s.puntos.length - 1;
          const ultimoPunto = s.puntos[ultimo];
          return (
            <g key={s.nombre}>
              <polyline
                points={s.puntos.map((p, j) => `${x(j)},${y(p.valor)}`).join(" ")}
                className={cx("cl-grafica__linea", t.clase)}
                strokeDasharray={t.guiones}
              />
              {s.resaltada && ultimoPunto && (
                <>
                  <circle cx={x(ultimo)} cy={y(ultimoPunto.valor)} r={5} className="cl-grafica__punto is-resaltado" />
                  <text x={x(ultimo)} y={y(ultimoPunto.valor) - 12} textAnchor="middle" className="cl-grafica__valor">
                    {formato(ultimoPunto.valor)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );

  const leyenda =
    series.length > 1 ? (
      <ul className="cl-grafica__leyenda" aria-hidden="true">
        {series.map((s, i) => (
          <li key={s.nombre}>
            <svg width="24" height="8" viewBox="0 0 24 8" focusable="false">
              <line x1="0" x2="24" y1="4" y2="4" className={cx("cl-grafica__linea", trazo(i).clase)} strokeDasharray={trazo(i).guiones} />
            </svg>
            {s.nombre}
          </li>
        ))}
      </ul>
    ) : undefined;

  const tablaEquivalente = (
    <table className="cl-grafica__datos">
      <caption className="cl-solo-lector">{titulo}</caption>
      <thead>
        <tr>
          <th scope="col">{nombreEje}</th>
          {series.map((s) => (
            <th key={s.nombre} scope="col" className="cl-tabla__num">
              {s.nombre}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {etiquetas.map((e, i) => (
          <tr key={`${e}-${i}`}>
            <th scope="row" className="cl-dato">
              {e}
            </th>
            {series.map((s) => (
              <td key={s.nombre} className="cl-dato cl-tabla__num">
                {s.puntos[i] ? formato(s.puntos[i].valor) : "—"}
              </td>
            ))}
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
      leyenda={leyenda}
      tabla={tablaEquivalente}
      modoTabla={tabla}
    />
  );
}
