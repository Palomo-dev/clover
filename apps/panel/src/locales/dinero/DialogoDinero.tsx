"use client";
/** Diálogo de una acción de «Dinero y control»: el mismo `DialogoAccion`, con la frase de qué va a pasar en `texto`. */
import type { ComponentProps, ReactNode } from "react";
import { DialogoAccion, type MotivoDialogo } from "@/locales/operacion/DialogoAccion";

export type MotivoDinero = MotivoDialogo;

export function DialogoDinero({ texto, ...resto }: Omit<ComponentProps<typeof DialogoAccion>, "detalle"> & { texto?: ReactNode }) {
  return <DialogoAccion {...resto} {...(texto ? { detalle: texto } : {})} />;
}
