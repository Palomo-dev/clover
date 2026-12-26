import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { type Conversacion } from "@clover/datos-compradores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useAjustesConversacion } from "@/pantallas/f3/comun/estadoLocal";

const RAICES = ["/descubrir", "/rifas", "/boletos", "/mensajes", "/perfil"];

/** Mensajes sin leer para la pestaña: se cuentan al volver a una de las cinco raíces. Lo silenciado y lo archivado no suma. */
export function useMensajesSinLeer(): number {
  const repo = useRepositorio();
  const { sesion } = useApp();
  const cuenta = sesion?.id;
  const { estaSilenciada, estaArchivada } = useAjustesConversacion();
  const ruta = usePathname();
  const raiz = RAICES.includes(ruta) ? ruta : null;
  const [porConversacion, setPorConversacion] = useState<Conversacion[]>([]);
  useEffect(() => {
    if (!raiz || !cuenta) return;
    let vivo = true;
    repo
      .conversaciones()
      .then((l) => vivo && setPorConversacion(l))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [repo, raiz, cuenta]);
  if (!cuenta) return 0;
  return porConversacion.reduce((t, c) => (estaSilenciada(c) || estaArchivada(c) ? t : t + c.noLeidos), 0);
}
