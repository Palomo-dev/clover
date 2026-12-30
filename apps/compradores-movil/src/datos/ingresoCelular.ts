import { useEffect, useState } from "react";
import { useRepositorio } from "./repositorio";

/**
 * Si se ofrece entrar con celular, que va de primero junto al correo. Se muestra desde que abre la pantalla y solo se
 * esconde si el servidor dice que no hay quien mande los SMS.
 */
export function useIngresoCelular(): boolean {
  const repo = useRepositorio();
  const [si, setSi] = useState(true);
  useEffect(() => {
    let vivo = true;
    repo.ingresoCelular().then(
      (r) => vivo && setSi(r),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [repo]);
  return si;
}
