import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";

export interface DiaChatProps extends HTMLAttributes<HTMLSpanElement> {
  /** «Hoy», «28/11/2026». */
  children: ReactNode;
}

/** Separador de día en la conversación (cl-chat__dia). */
export function DiaChat({ className, children, ...resto }: DiaChatProps) {
  return (
    <span className={cx("cl-chat__dia", className)} {...resto}>
      {children}
    </span>
  );
}
