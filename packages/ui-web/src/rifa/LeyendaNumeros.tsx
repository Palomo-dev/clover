import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import type { EstadoNumero } from "./Numero";

export interface LeyendaNumerosProps extends HTMLAttributes<HTMLUListElement> {
  /** Estados y su texto. Por defecto: disponible, reservado, vendido y tu elección. */
  items?: readonly { estado: EstadoNumero; texto: string }[];
}

const porDefecto = [
  { estado: "libre", texto: "Disponible" },
  { estado: "reservado", texto: "Reservado" },
  { estado: "vendido", texto: "Vendido" },
  { estado: "seleccionado", texto: "Tu elección" },
] as const;

/** Leyenda de la cuadrícula de números (cl-leyenda). */
export function LeyendaNumeros({ items = porDefecto, className, ...resto }: LeyendaNumerosProps) {
  return (
    <ul className={cx("cl-leyenda", className)} {...resto}>
      {items.map((i) => (
        <li key={i.estado}>
          <span className={cx("cl-numero", i.estado !== "libre" && `is-${i.estado}`)} aria-hidden="true" />
          {i.texto}
        </li>
      ))}
    </ul>
  );
}
