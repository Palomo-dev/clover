import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface AvisoBloqueoProps extends HTMLAttributes<HTMLDivElement> {
  /** <><b>Ocultamos un número de teléfono.</b> Por tu seguridad, habla y paga solo dentro de Clover.</> */
  children: ReactNode;
}

/** Aviso en la conversación cuando se bloquea un teléfono o un enlace de pago (cl-chat__bloqueo). */
export function AvisoBloqueo({ className, children, ...resto }: AvisoBloqueoProps) {
  return (
    <div className={cx("cl-chat__bloqueo", className)} role="note" {...resto}>
      <Icono nombre="candado" tamano={20} />
      <p>{children}</p>
    </div>
  );
}
