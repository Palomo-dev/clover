import type { DetailsHTMLAttributes } from "react";
import { estadosNumero } from "@clover/tokens";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { claseNumero } from "./claseNumero";
import type { EstadoNumero } from "./Numero";

export interface LeyendaNumerosProps extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "children" | "open"> {
  /** Estados y su texto. Por defecto los siete, con el nombre completo de `estadosNumero`. */
  items?: readonly { estado: EstadoNumero; texto: string }[];
  /** Empieza desplegada. Por defecto va plegada. */
  abierta?: boolean;
}

const porDefecto: NonNullable<LeyendaNumerosProps["items"]> = [
  { estado: "libre", texto: estadosNumero.disponible.nombre },
  { estado: "seleccionado", texto: estadosNumero.seleccionado.nombre },
  { estado: "reservado", texto: estadosNumero.reservado.nombre },
  { estado: "vendido", texto: estadosNumero.vendido.nombre },
  { estado: "tuyo", texto: estadosNumero.tuyo.nombre },
  { estado: "no-vendido", texto: estadosNumero["no-vendido"].nombre },
  { estado: "ganador", texto: estadosNumero.ganador.nombre },
];

/**
 * Leyenda plegable de la cuadrícula (cl-leyenda, un <details>).
 * Cada muestra repite la forma del estado (reloj, tachado, borde o anillo), no solo su color.
 */
export function LeyendaNumeros({ items = porDefecto, abierta, className, ...resto }: LeyendaNumerosProps) {
  return (
    <details className={cx("cl-leyenda", className)} open={abierta} {...resto}>
      <summary className="cl-leyenda__titulo">
        Qué significa cada número
        <Icono nombre="abajo" tamano={20} />
      </summary>
      <ul className="cl-leyenda__lista">
        {items.map((i) => (
          <li key={i.estado}>
            <span className={cx("cl-numero", claseNumero(i.estado))} aria-hidden="true">
              {i.estado === "reservado" && <Icono nombre="reloj" tamano={16} className="cl-numero__reloj" />}
            </span>
            {i.texto}
          </li>
        ))}
      </ul>
    </details>
  );
}
