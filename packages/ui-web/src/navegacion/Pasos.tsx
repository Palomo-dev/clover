import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export type EstadoPaso = "hecho" | "actual" | "observacion" | "pendiente";

export interface PasoDato {
  titulo: string;
  /** Texto de apoyo: «La factura no muestra el serial del motor.» */
  detalle?: string;
  /** Fecha en mono: «28/11/2026 10:42», «En curso», «—». */
  fecha?: string;
  estado: EstadoPaso;
}

export interface PasosProps extends HTMLAttributes<HTMLOListElement> {
  pasos: readonly PasoDato[];
}

const textoEstado: Record<EstadoPaso, string> = {
  hecho: "Hecho",
  actual: "Paso actual",
  observacion: "Con observaciones",
  pendiente: "Pendiente",
};

/** Línea de tiempo vertical (cl-pasos): revisión de una rifa, vida de un boleto, entrega del premio. */
export function Pasos({ pasos, className, ...resto }: PasosProps) {
  return (
    <ol className={cx("cl-pasos", className)} {...resto}>
      {pasos.map((p, i) => (
        <li key={`${i}-${p.titulo}`} className={cx("cl-paso", `is-${p.estado}`)} aria-current={p.estado === "actual" ? "step" : undefined}>
          <span className="cl-paso__marca" aria-hidden="true">
            {p.estado === "hecho" ? (
              <Icono nombre="check" tamano={16} />
            ) : p.estado === "observacion" ? (
              <Icono nombre="alerta" tamano={16} />
            ) : (
              i + 1
            )}
          </span>
          <div>
            <p className="cl-paso__titulo">
              <span className="cl-solo-lector">{textoEstado[p.estado]}: </span>
              {p.titulo}
            </p>
            {p.fecha && <p className="cl-paso__fecha">{p.fecha}</p>}
            {p.detalle && <p className="cl-paso__texto">{p.detalle}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
