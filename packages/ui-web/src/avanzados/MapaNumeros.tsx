"use client";

import { useId, type HTMLAttributes } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";
import { formatoBoleto, formatoNumero } from "./formato";

export type EstadoMapa = "vendido" | "reservado" | "ganador";

export interface MapaNumerosProps extends HTMLAttributes<HTMLElement> {
  /** Cuántos números tiene la rifa (de 100 a 1.000). */
  total: number;
  /** Estado de los números que no están libres, por número («0427» o «427»). */
  estados: Record<string, EstadoMapa>;
  /** Nombre del mapa: «Mapa de números de Moto Yamaha MT-03 2027». */
  etiqueta: string;
  /** Si existe, cada bloque de 100 es un botón para abrir sus números en detalle. */
  alElegirBloque?: (desde: string, hasta: string) => void;
}

interface Cuenta {
  vendido: number;
  reservado: number;
  ganador: number;
  libre: number;
}

const vacia = (): Cuenta => ({ vendido: 0, reservado: 0, ganador: 0, libre: 0 });
const plural = (n: number, uno: string, varios: string) => `${formatoNumero(n)} ${n === 1 ? uno : varios}`;

/** «640 vendidos, 12 reservados, 348 libres» (y «1 ganador» si lo hay). */
export function resumenMapa(c: Cuenta): string {
  const partes = [plural(c.vendido, "vendido", "vendidos"), plural(c.reservado, "reservado", "reservados")];
  if (c.ganador) partes.push(plural(c.ganador, "ganador", "ganadores"));
  partes.push(plural(c.libre, "libre", "libres"));
  return partes.join(", ");
}

/**
 * Mapa mini y denso de números (100 a 1.000), en bloques de 100. Las celdas no se tocan una por una:
 * el resumen textual y la leyenda dicen lo mismo que el dibujo. Los estados se distinguen sin color.
 */
export function MapaNumeros({ total, estados, etiqueta, alElegirBloque, className, ...resto }: MapaNumerosProps) {
  const id = useId();
  const cifras = Math.max(4, String(Math.max(0, total - 1)).length);

  const porNumero = new Map<number, EstadoMapa>();
  for (const [clave, estado] of Object.entries(estados)) {
    const n = Number.parseInt(clave, 10);
    if (Number.isInteger(n) && n >= 0 && n < total) porNumero.set(n, estado);
  }

  const general = vacia();
  const bloques = Array.from({ length: Math.ceil(total / 100) }, (_, b) => {
    const desde = b * 100;
    const hasta = Math.min(total, desde + 100) - 1;
    const cuenta = vacia();
    const celdas = Array.from({ length: hasta - desde + 1 }, (_, i) => {
      const estado = porNumero.get(desde + i) ?? "libre";
      cuenta[estado] += 1;
      general[estado] += 1;
      return estado;
    });
    return { desde: formatoBoleto(desde, cifras), hasta: formatoBoleto(hasta, cifras), celdas, cuenta };
  });

  const resumen = resumenMapa(general);

  return (
    <section aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-resumen`} className={cx("cl-mapa", className)} {...resto}>
      <h3 id={`${id}-titulo`} className="cl-solo-lector">
        {etiqueta}
      </h3>
      <p id={`${id}-resumen`} className="cl-mapa__resumen cl-dato">
        {resumen}
      </p>

      <ul className="cl-mapa__leyenda" aria-label="Leyenda">
        <li>
          <span className="cl-mapa__muestra is-vendido" aria-hidden="true" />
          Vendido <b className="cl-mono">{formatoNumero(general.vendido)}</b>
        </li>
        <li>
          <span className="cl-mapa__muestra is-reservado" aria-hidden="true" />
          Reservado <b className="cl-mono">{formatoNumero(general.reservado)}</b>
        </li>
        {general.ganador > 0 && (
          <li>
            <span className="cl-mapa__muestra is-ganador" aria-hidden="true" />
            Ganador <b className="cl-mono">{formatoNumero(general.ganador)}</b>
          </li>
        )}
        <li>
          <span className="cl-mapa__muestra" aria-hidden="true" />
          Libre <b className="cl-mono">{formatoNumero(general.libre)}</b>
        </li>
      </ul>

      <ul className="cl-mapa__bloques" aria-label="Bloques de 100 números">
        {bloques.map((b) => {
          const nombre = `Números ${b.desde} a ${b.hasta}: ${resumenMapa(b.cuenta)}`;
          const dibujo = (
            <>
              <span className="cl-mapa__rango" aria-hidden="true">
                {b.desde}–{b.hasta}
              </span>
              <span className="cl-mapa__celdas" aria-hidden="true">
                {b.celdas.map((estado, i) => (
                  <i key={i} className={estado === "libre" ? undefined : `is-${estado}`} />
                ))}
              </span>
            </>
          );
          return (
            <li key={b.desde}>
              {alElegirBloque ? (
                <button type="button" className="cl-mapa__bloque" aria-label={nombre} onClick={() => alElegirBloque(b.desde, b.hasta)}>
                  {dibujo}
                  <Icono nombre="adelante" tamano={16} className="cl-mapa__abrir" />
                </button>
              ) : (
                <div className="cl-mapa__bloque">
                  <span className="cl-solo-lector">{nombre}</span>
                  {dibujo}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
