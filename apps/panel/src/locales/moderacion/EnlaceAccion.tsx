"use client";
/** Una acción de un clic que se ve como enlace, dentro de una frase: «Asignarme», «Tomarla», «Soltar». Si falla, dice por qué. */
import { startTransition, useActionState } from "react";
import { ESTADO_INICIAL } from "@/acciones/estado";
import type { AccionServidor } from "./formularios";

export function EnlaceAccion({ accion, ocultos, texto }: { accion: AccionServidor; ocultos: Record<string, string>; texto: string }) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const alTocar = () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(ocultos)) fd.set(k, v);
    startTransition(() => enviar(fd));
  };
  // Sin <form>: va dentro del párrafo de la barra de decisión.
  return (
    <>
      <button type="button" className="pn-boton-enlace cl-enlace" disabled={enviando} onClick={alTocar}>
        {texto}
      </button>
      {estado.ok === false && estado.mensaje && (
        <span className="pn-falla" role="alert">
          {" "}
          {estado.mensaje}
        </span>
      )}
    </>
  );
}
