import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { PatronGiro } from "../base/PatronGiro";

export interface EstadoErrorProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  titulo: string;
  detalle?: string;
  /** «Intentar de nuevo». */
  accion?: ReactNode;
  /** Código y hora: «Código E-503 · 30/11/2026 18:40». */
  codigo?: string;
  /** Por defecto «alerta». */
  icono?: NombreIcono;
  nivelTitulo?: 2 | 3;
}

/** Error de pantalla (cl-estado): ícono en caja de alerta suave sobre el patrón Giro, y la palabra en negro. */
export function EstadoError({ titulo, detalle, accion, codigo, icono = "alerta", nivelTitulo = 3, className, ...resto }: EstadoErrorProps) {
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  return (
    <div className={cx("cl-estado cl-estado--error", className)} role="alert" {...resto}>
      <div className="cl-estado__figura">
        <PatronGiro ancho={240} alto={120} paso={40} radioHoja={8} className="cl-estado__patron" />
        <span className="cl-icono-caja cl-icono-caja--l">
          <Icono nombre={icono} tamano={32} />
        </span>
      </div>
      <Titulo className="cl-estado__titulo">{titulo}</Titulo>
      {detalle && <p className="cl-estado__texto">{detalle}</p>}
      {accion && <div className="cl-grupo-botones">{accion}</div>}
      {codigo && <span className="cl-estado__codigo">{codigo}</span>}
    </div>
  );
}
