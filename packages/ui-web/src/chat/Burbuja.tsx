import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export type TipoBurbuja = "propia" | "ajena" | "asistente" | "automatica";

export interface BurbujaProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * «propia» negra (esquina superior derecha recta); «ajena» gris; «asistente» con borde y la marca IA;
   * «automatica» con borde discontinuo y «Respuesta automática».
   */
  tipo: TipoBurbuja;
  /** Hora en mono: «10:41». */
  hora?: string;
  /** Autor de asistente o automática. Por defecto «Asistente de Clover» y «Respuesta automática». */
  autor?: string;
  children: ReactNode;
}

/** Burbuja de chat (cl-burbuja). El asistente siempre se identifica como inteligencia artificial. */
export function Burbuja({ tipo, hora, autor, className, children, ...resto }: BurbujaProps) {
  return (
    <div className={cx("cl-burbuja", `cl-burbuja--${tipo}`, className)} {...resto}>
      {tipo === "asistente" && (
        <span className="cl-burbuja__autor">
          <Icono nombre="asistente" tamano={16} />
          {autor ?? "Asistente de Clover"}
          <small>
            <abbr title="Inteligencia artificial">IA</abbr>
          </small>
        </span>
      )}
      {tipo === "automatica" && (
        <span className="cl-burbuja__autor">
          <Icono nombre="automatica" tamano={16} />
          {autor ?? "Respuesta automática"}
        </span>
      )}
      {children}
      {hora && <span className="cl-burbuja__hora">{hora}</span>}
    </div>
  );
}
