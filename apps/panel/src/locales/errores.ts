"use client";
import { createContext, useContext, useState, type FormEvent } from "react";
import type { EstadoAccion } from "@/acciones/estado";

type ErrorDe = (campo: string) => string | undefined;

/** Los errores del diálogo, para los campos que la pantalla le pone dentro. */
export const ErroresDelDialogo = createContext<ErrorDe>(() => undefined);
export const useErrorDe = (campo: string) => useContext(ErroresDelDialogo)(campo);

/**
 * Reparte el error de una acción: el de un campo va junto a él y se quita apenas se corrige; el que no
 * es de ninguno de los `campos` del formulario queda en `general`, para decirlo junto a los botones.
 *
 *   <form onChange={errores.alCambiar}>
 */
export function useErrores(estado: EstadoAccion, campos: string[]) {
  const [visto, setVisto] = useState<{ estado: EstadoAccion; corregidos: string[] }>({ estado, corregidos: [] });
  const corregidos = visto.estado === estado ? visto.corregidos : [];
  const de: ErrorDe = (campo) => (campos.includes(campo) && !corregidos.includes(campo) ? estado.campos?.[campo] : undefined);
  const corregir = (campo: string) => {
    if (de(campo)) setVisto({ estado, corregidos: [...corregidos, campo] });
  };
  return {
    de,
    corregir,
    general: estado.ok === false && !campos.some((c) => estado.campos?.[c]) ? estado.mensaje : undefined,
    alCambiar: (e: FormEvent<HTMLFormElement>) => corregir((e.target as HTMLInputElement).name),
  };
}
