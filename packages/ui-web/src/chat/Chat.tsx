import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface ChatProps extends HTMLAttributes<HTMLDivElement> {
  /** Nombre accesible del registro: «Conversación con Motos del Valle S.A.S.». */
  etiqueta?: string;
  /** Burbuja, DiaChat, AvisoBloqueo. */
  children: ReactNode;
}

/** Hilo de la conversación (cl-chat, role=log: los mensajes nuevos se anuncian). */
export function Chat({ etiqueta, className, children, ...resto }: ChatProps) {
  return (
    <div className={cx("cl-chat", className)} role="log" aria-label={etiqueta} {...resto}>
      {children}
    </div>
  );
}
