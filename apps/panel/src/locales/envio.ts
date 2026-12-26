"use client";
import { startTransition, type FormEvent } from "react";

/**
 * Envía un formulario con acción del servidor sin que React lo limpie: si el servidor responde con un
 * error, lo escrito sigue ahí. Va junto a `action={enviar}`, que es lo que funciona sin JavaScript.
 *
 *   <form action={enviar} onSubmit={conservar(enviar)}>
 */
export function conservar(enviar: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const boton = (e.nativeEvent as SubmitEvent).submitter;
    const datos = new FormData(e.currentTarget, boton);
    startTransition(() => enviar(datos));
  };
}
