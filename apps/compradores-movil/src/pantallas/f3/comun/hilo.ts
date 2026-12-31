/**
 * Hilo de una conversación (C25, C26): mensajes del repositorio más los que se envían con eco local.
 * Envía con `repo.enviarMensaje`, que oculta teléfonos y enlaces de pago; si falla, la burbuja queda
 * con «No se envió. Toca para reintentar.». Los mensajes que parecen una tarjeta no se envían.
 * La burbuja sale con un nombre propio (`idCliente`) que el servidor devuelve: al confirmarse es la misma, no otra.
 */
import { ErrorDatos, filtrarMensaje, pareceTarjeta, type Mensaje } from "@clover/datos-compradores";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSondeo } from "@/pantallas/cuenta/regalo-comun";
import { codigoError, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";

export interface MensajeLocal extends Mensaje {
  /** Aviso que solo ve quien escribió el dato oculto. */
  avisoPropio?: string;
  /** Foto recién adjunta: el archivo del teléfono. Las que ya están en el servidor van en `fotos`. */
  imagen?: string;
}

export type ResultadoEnvio = "enviado" | "bloqueado" | "tarjeta" | "error";

export function avisoRemitente(ocultos: Mensaje["ocultos"]): string | undefined {
  if (!ocultos || ocultos.length === 0) return undefined;
  return ocultos.includes("telefono")
    ? "No enviamos el teléfono. En Clover no se comparten datos de contacto ni de pago por el chat."
    : "No enviamos el enlace. En Clover no se comparten datos de contacto ni de pago por el chat.";
}

const nombreNuevo = () => `local-${Date.now()}-${Math.round(Math.random() * 1e6)}`;

/** «Enviando…» solo si se demora: con buena red el mensaje sale de una vez y la burbuja no cambia de tamaño. */
export function useDemora(enviando: boolean, ms = 1200): boolean {
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    if (!enviando) return;
    const t = setTimeout(() => setDemora(true), ms);
    return () => {
      clearTimeout(t);
      setDemora(false);
    };
  }, [enviando, ms]);
  return enviando && demora;
}

/** Una foto del teléfono, como la reciben los formularios de la API. */
export function archivoDeFoto(uri: string): { uri: string; nombre: string; tipo: string } {
  const png = /\.png($|\?)/i.test(uri);
  return { uri, nombre: png ? "foto.png" : "foto.jpg", tipo: png ? "image/png" : "image/jpeg" };
}

/** Con la API, trae cada tanto lo que escriben los demás mientras el chat está a la vista. */
export function useMensajesNuevos(id: string, activo: boolean, poner: (l: Mensaje[]) => void) {
  const repo = useRepositorio();
  const [visible, setVisible] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setVisible(true);
      return () => setVisible(false);
    }, []),
  );
  useSondeo(activo && visible && repo.modo === "api", 8000, () => void repo.mensajes(id).then(poner, () => undefined));
}

/**
 * `soloLocal`: chat nuevo con los datos de ejemplo (eco local con la misma regla). `alCrear`: con la API, el chat nuevo
 * nace con el primer mensaje y aquí llega su id.
 */
export function useHilo(conversacionId: string, { soloLocal = false, alCrear }: { soloLocal?: boolean; alCrear?: (id: string) => void } = {}) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const [locales, setLocales] = useState<MensajeLocal[]>([]);
  const adjuntos = useRef(new Map<string, () => Promise<Mensaje>>());

  /** Manda una foto o una rifa. Si falla, queda para reintentar. */
  const mandarAdjunto = useCallback(
    async (id: string, mandar: () => Promise<Mensaje>): Promise<ResultadoEnvio> => {
      const poner = (estado: MensajeLocal["estado"]) => setLocales((l) => l.map((x) => (x.id === id ? { ...x, estado } : x)));
      adjuntos.current.set(id, mandar);
      poner("enviando");
      try {
        const m = await mandar();
        adjuntos.current.delete(id);
        // Con el id del servidor, al refrescar el chat no sale dos veces.
        setLocales((l) => l.map((x) => (x.id === id ? { ...x, id: m.id || id, idCliente: id, estado: "enviado", estadoFotos: m.estadoFotos } : x)));
        return "enviado";
      } catch (e) {
        poner("error");
        if (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message) avisar(e.message);
        return "error";
      }
    },
    [avisar],
  );

  const adjuntar = useCallback(
    (m: Pick<MensajeLocal, "tipo" | "texto" | "rifaId" | "imagen">) => {
      const id = nombreNuevo();
      setLocales((l) => [...l, { ...m, id, conversacionId, fecha: new Date().toISOString(), autor: "yo", estado: "enviado" }]);
      if (soloLocal) return;
      const { imagen, rifaId } = m;
      if (imagen) void mandarAdjunto(id, () => repo.enviarMensaje(conversacionId, "", { fotos: [archivoDeFoto(imagen)], idCliente: id }));
      else if (rifaId) void mandarAdjunto(id, () => repo.enviarMensaje(conversacionId, "", { rifaId, idCliente: id }));
    },
    [conversacionId, soloLocal, repo, mandarAdjunto],
  );

  const enviarTexto = useCallback(
    async (texto: string, idPrevio?: string): Promise<ResultadoEnvio> => {
      const adjunto = idPrevio ? adjuntos.current.get(idPrevio) : undefined;
      if (idPrevio && adjunto) return mandarAdjunto(idPrevio, adjunto);
      const limpio = texto.trim();
      if (!limpio) return "error";
      const tmp = idPrevio ?? nombreNuevo();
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
        const m = await repo.enviarMensaje(conversacionId, limpio, { idCliente: tmp });
        setLocales((l) => l.map((x) => (x.id === tmp ? { ...m, idCliente: tmp, avisoPropio: avisoRemitente(m.ocultos) } : x)));
        if (m.conversacionId !== conversacionId && conversacionId.startsWith("nueva-")) alCrear?.(m.conversacionId);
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
    [conversacionId, repo, soloLocal, mandarAdjunto, alCrear],
  );

  return { locales, enviarTexto, adjuntar };
}
