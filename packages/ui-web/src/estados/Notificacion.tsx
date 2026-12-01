import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { BotonIcono } from "../base/BotonIcono";
import { Icono } from "../base/Icono";

export interface NotificacionProps extends HTMLAttributes<HTMLDivElement> {
  /** «Enlace copiado». */
  children: ReactNode;
  /** Por defecto «check», en Verde Trébol sobre negro. */
  icono?: NombreIcono;
  /** Botón de texto: <Boton variante="texto">Deshacer</Boton>. */
  accion?: ReactNode;
  /** Muestra el botón de cerrar. */
  alCerrar?: () => void;
}

/** Aviso emergente negro (cl-toast, role=status). Flota: lleva sombra. */
export function Notificacion({ children, icono = "check", accion, alCerrar, className, ...resto }: NotificacionProps) {
  const extra = accion || alCerrar;
  return (
    <div className={cx("cl-toast", className)} role="status" {...resto}>
      <Icono nombre={icono} />
      {extra ? <span className="cl-toast__texto">{children}</span> : children}
      {accion}
      {alCerrar && <BotonIcono icono="cerrar" etiqueta="Cerrar aviso" onClick={alCerrar} />}
    </div>
  );
}
