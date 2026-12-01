import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { FotoPremio } from "../rifa/FotoPremio";

export interface ContextoChatProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Rifa de la conversación: «Moto Yamaha MT-03 2027». */
  titulo: string;
  /** Datos en mono: «$ 80.000 · 15/01/2027». */
  detalle: string;
  /** Miniatura. Por defecto el marcador del premio. */
  foto?: ReactNode;
  href?: string;
  alPresionar?: () => void;
  comoEnlace?: ElementType;
}

/** Franja de la rifa sobre la conversación (cl-chat__contexto). */
export function ContextoChat({ titulo, detalle, foto, href, alPresionar, comoEnlace, className, ...resto }: ContextoChatProps) {
  const enBoton = href === undefined && alPresionar !== undefined;
  const Linea = enBoton ? "span" : "p";
  const contenido = (
    <>
      {foto ?? <FotoPremio tamanoIcono={20} />}
      <span style={{ minWidth: 0, display: "block" }}>
        <Linea className="cl-cuerpo-fuerte" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {titulo}
        </Linea>
        <Linea className="cl-dato cl-texto-2" style={{ display: "block" }}>
          {detalle}
        </Linea>
      </span>
      <Icono nombre="adelante" tamano={20} />
    </>
  );
  const clase = cx("cl-chat__contexto", className);
  if (href !== undefined) {
    const Enlace = comoEnlace ?? "a";
    return (
      <Enlace className={clase} href={href} {...resto}>
        {contenido}
      </Enlace>
    );
  }
  if (enBoton) {
    return (
      <button type="button" className={clase} onClick={alPresionar} {...resto}>
        {contenido}
      </button>
    );
  }
  return (
    <div className={clase} {...resto}>
      {contenido}
    </div>
  );
}
