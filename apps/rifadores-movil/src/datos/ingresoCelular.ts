import { useEffect, useState } from "react";
import { useRepositorio } from "./repositorio";

/**
 * Si se ofrece entrar con celular. Mientras el servidor no lo confirme se ofrece solo el correo, que siempre sirve:
 * así nadie espera un SMS que no va a llegar.
 */
export function useIngresoCelular(): boolean {
  const repo = useRepositorio();
  const [si, setSi] = useState(repo.origen === "ejemplo");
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
