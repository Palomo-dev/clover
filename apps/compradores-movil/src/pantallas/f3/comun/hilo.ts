/**
 * Hilo de una conversación (C25, C26): mensajes del repositorio más los que Laura envía con eco local.
 * Envía con `repo.enviarMensaje`, que oculta teléfonos y enlaces de pago; si falla, la burbuja queda
 * con «No se envió. Toca para reintentar.». Los mensajes que parecen una tarjeta no se envían.
 */
import { filtrarMensaje, pareceTarjeta, type Mensaje } from "@clover/datos-compradores";
import { useCallback, useState } from "react";
import { codigoError, useRepositorio } from "@/datos/repositorio";

export interface MensajeLocal extends Mensaje {
  /** Aviso que solo ve quien escribió el dato oculto. */
  avisoPropio?: string;
  /** Foto adjunta (eco local; el repositorio aún no recibe imágenes). */
  imagen?: string;
}

export type ResultadoEnvio = "enviado" | "bloqueado" | "tarjeta" | "error";

export function avisoRemitente(ocultos: Mensaje["ocultos"]): string | undefined {
  if (!ocultos || ocultos.length === 0) return undefined;
  return ocultos.includes("telefono")
    ? "No enviamos el teléfono. En Clover no se comparten datos de contacto ni de pago por el chat."
    : "No enviamos el enlace. En Clover no se comparten datos de contacto ni de pago por el chat.";
}

/** `soloLocal`: conversación nueva que el repositorio aún no conoce (eco local con la misma regla). */
export function useHilo(conversacionId: string, soloLocal = false) {
  const repo = useRepositorio();
  const [locales, setLocales] = useState<MensajeLocal[]>([]);

  const enviarTexto = useCallback(
    async (texto: string, idPrevio?: string): Promise<ResultadoEnvio> => {
      const limpio = texto.trim();
      if (!limpio) return "error";
      const tmp = idPrevio ?? `local-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      if (pareceTarjeta(limpio)) return "tarjeta";
      const previo = filtrarMensaje(limpio);
      const borrador: MensajeLocal = {
        id: tmp,
        conversacionId,
        autor: "yo",
        fecha: new Date().toISOString(),
        tipo: "texto",
        texto: previo.texto,
        ocultos: previo.ocultos.length > 0 ? previo.ocultos : undefined,
        estado: "enviando",
      };
      setLocales((l) => [...l.filter((m) => m.id !== tmp), borrador]);
      if (soloLocal) {
        setLocales((l) => l.map((m) => (m.id === tmp ? { ...m, estado: "enviado", avisoPropio: avisoRemitente(m.ocultos) } : m)));
        return "enviado";
      }
      try {
        const m = await repo.enviarMensaje(conversacionId, limpio);
        setLocales((l) => l.map((x) => (x.id === tmp ? { ...m, avisoPropio: avisoRemitente(m.ocultos) } : x)));
        return "enviado";
      } catch (e) {
        const codigo = codigoError(e);
        if (codigo === "bloqueado") {
          setLocales((l) => l.filter((x) => x.id !== tmp));
          return "bloqueado";
        }
        setLocales((l) => l.map((x) => (x.id === tmp ? { ...x, estado: "error", texto: limpio } : x)));
        return "error";
      }
    },
    [conversacionId, repo, soloLocal],
  );

  const agregarLocal = useCallback((m: Omit<MensajeLocal, "id" | "conversacionId" | "fecha" | "autor">) => {
    setLocales((l) => [...l, { ...m, id: `local-${Date.now()}`, conversacionId, fecha: new Date().toISOString(), autor: "yo" }]);
  }, [conversacionId]);

  return { locales, enviarTexto, agregarLocal };
}
