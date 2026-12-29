import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { PatronGiro } from "../base/PatronGiro";

export interface EstadoVacioProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Ícono de 32 en caja grande. Por defecto «boleto». */
  icono?: NombreIcono;
  titulo: string;
  detalle?: string;
  /** Botón o botones (Boton). */
  accion?: ReactNode;
  /** Nivel del título. Por defecto h3. */
  nivelTitulo?: 2 | 3;
}

/** Estado vacío (cl-estado): ícono sobre un trozo del patrón Giro, título, texto y una acción. */
export function EstadoVacio({ icono = "boleto", titulo, detalle, accion, nivelTitulo = 3, className, ...resto }: EstadoVacioProps) {
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  return (
    <div className={cx("cl-estado", className)} {...resto}>
      <div className="cl-estado__figura">
        <PatronGiro ancho={240} alto={120} paso={40} radioHoja={8} className="cl-estado__patron" />
        <span className="cl-icono-caja cl-icono-caja--l cl-icono-caja--verde">
          <Icono nombre={icono} tamano={32} />
        </span>
      </div>
      <Titulo className="cl-estado__titulo">{titulo}</Titulo>
      {detalle && <p className="cl-estado__texto">{detalle}</p>}
      {accion && <div className="cl-grupo-botones">{accion}</div>}
    </div>
  );
}
