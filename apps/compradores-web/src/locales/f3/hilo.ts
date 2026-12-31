'use client';

/** Mensajes de una conversación: los del repositorio más el eco local de lo que se envía. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDatos, filtrarMensaje, type Conversacion, type Mensaje } from '@clover/datos-compradores';
import { cadaTanto } from '@clover/tokens/red';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { useMensajes, type MensajeLocal } from './chat';
import { avisar } from './comunes';
import { avisarLeidos } from './leidos';

/** Silencia una conversación (o le devuelve los avisos). */
export function useSilenciar(conv: Conversacion): [boolean, () => void] {
  const repo = useRepositorio();
  const [silenciado, setSilenciado] = useState(conv.silenciada ?? false);
  const alternar = () => {
    const quiere = !silenciado;
    setSilenciado(quiere);
    // Un chat nuevo todavía no existe: se silencia cuando tenga su primer mensaje.
    if (conv.id.startsWith('nueva-')) return;
    repo.ajustarConversacion(conv.id, { silenciada: quiere }).catch(() => {
      setSilenciado(!quiere);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
    });
  };
  return [silenciado, alternar];
}

const nombreNuevo = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Cómo se llama una burbuja: igual desde que sale hasta que el servidor la devuelve. */
export const claveDe = (m: Mensaje): string => m.idCliente ?? m.id;

/**
 * Un chat nuevo (`nueva-<persona>`) nace con el primer mensaje: `alCrear` recibe su id. La burbuja sale con un nombre
 * propio (`idCliente`) que el servidor devuelve: al confirmarse es la misma, no otra que se vuelve a pintar.
 */
export function useHilo(chat: string, opciones: { alCrear?: (id: string) => void } = {}) {
  const repo = useRepositorio();
  const { alCrear } = opciones;
  /** El chat nuevo, cuando ya existe. */
  const [creado, setCreado] = useState<string>();
  const conversacionId = creado ?? chat;
  const pendientes = useRef(new Map<string, (idCliente: string) => Promise<Mensaje | undefined>>());
  const { refrescarBandeja } = useMensajes();
  const c = useConsulta<Mensaje[]>(
    (r) => (chat.startsWith('nueva-') ? Promise.resolve([]) : r.mensajes(chat)),
    [chat],
  );
  const [locales, setLocales] = useState<MensajeLocal[]>([]);

  /** Con la API, trae lo que escriben los demás mientras el chat está a la vista (igual que en la app del celular). */
  const { poner: ponerMensajes } = c;
  const visto = useRef<string | undefined>(undefined);
  const alDia = repo.modo === 'api' && c.estado === 'listo' && !conversacionId.startsWith('nueva-');
  const traer = useCallback(
    (): Promise<boolean> =>
      repo.mensajes(conversacionId).then(
        (l) => {
          ponerMensajes(l);
          const ultimo = l.at(-1)?.id;
          if (ultimo !== visto.current) refrescarBandeja();
          visto.current = ultimo;
          return true;
        },
        () => false,
      ),
    [repo, conversacionId, ponerMensajes, refrescarBandeja],
  );
  useEffect(() => (alDia ? cadaTanto(() => void traer(), 8000) : undefined), [alDia, traer]);
  // Pedir los mensajes los marca leídos: el número del menú se vuelve a contar.
  const ultimoLeido = c.datos?.at(-1)?.id;
  useEffect(() => {
    if (ultimoLeido) avisarLeidos();
  }, [ultimoLeido]);
  // Quien lo usa le pone `key` por conversación: los locales empiezan vacíos en cada una.

  /** Manda lo que no es texto (una foto o una rifa): sale de una vez y, si falla, se puede reintentar. */
  const adjuntar = useCallback(
    async (m: Pick<MensajeLocal, 'tipo' | 'texto' | 'rifaId' | 'imagen'>, mandar: (idCliente: string) => Promise<Mensaje | undefined>, reintento?: string): Promise<void> => {
      const id = reintento ?? nombreNuevo();
      const poner = (cambio: Partial<MensajeLocal>) => setLocales((l) => l.map((x) => (x.id === id ? { ...x, ...cambio } : x)));
      if (reintento) poner({ estado: 'enviando', fallido: false });
      else setLocales((l) => [...l, { ...m, id, autor: 'yo', conversacionId, fecha: new Date().toISOString(), estado: 'enviando' }]);
      pendientes.current.set(id, mandar);
      try {
        const mandado = await mandar(id);
        pendientes.current.delete(id);
        // Con el id del servidor, al traer lo nuevo no sale dos veces.
        poner({ estado: 'enviado', ...(mandado?.id ? { id: mandado.id, idCliente: id } : {}) });
        refrescarBandeja();
        if (alDia && (await traer()) && !mandado?.id) setLocales((l) => l.filter((x) => x.id !== id));
      } catch (e) {
        poner({ estado: 'error', fallido: true });
        if (e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message) avisar(e.message, 'error');
      }
    },
    [conversacionId, refrescarBandeja, alDia, traer],
  );

  const enviar = useCallback(
    async (texto: string, reintento?: string): Promise<'ok' | 'bloqueado' | 'error'> => {
      const adjunto = reintento ? pendientes.current.get(reintento) : undefined;
      if (adjunto) {
        await adjuntar({ tipo: 'texto', texto }, adjunto, reintento);
        return 'ok';
      }
      const filtrado = filtrarMensaje(texto);
      const id = reintento ?? nombreNuevo();
      const temporal: MensajeLocal = {
        id,
        conversacionId,
        autor: 'yo',
        fecha: new Date().toISOString(),
        tipo: 'texto',
        texto: filtrado.texto,
        estado: 'enviando',
        original: texto,
        ...(filtrado.ocultos.length > 0 ? { ocultos: filtrado.ocultos } : {}),
      };
      setLocales((l) => [...l.filter((x) => x.id !== reintento), temporal]);
      try {
        const m = await repo.enviarMensaje(conversacionId, texto, { idCliente: id });
        setLocales((l) => l.map((x) => (x.id === id ? { ...m, idCliente: id, original: texto } : x)));
        refrescarBandeja();
        if (m.conversacionId !== conversacionId && conversacionId.startsWith('nueva-')) {
          setCreado(m.conversacionId);
          alCrear?.(m.conversacionId);
        }
        // La respuesta automática del rifador llega con el mismo envío.
        else if (alDia) void traer();
        return 'ok';
      } catch (e) {
        const bloqueado = e instanceof ErrorDatos && e.codigo === 'bloqueado';
        setLocales((l) => (bloqueado ? l.filter((x) => x.id !== id) : l.map((x) => (x.id === id ? { ...x, estado: undefined, fallido: true } : x))));
        return bloqueado ? 'bloqueado' : 'error';
      }
    },
    [conversacionId, repo, refrescarBandeja, adjuntar, alCrear, alDia, traer],
  );

  // Lo que ya está en el servidor sale una vez, con lo que solo sabe este navegador (la foto elegida, lo que se escribió).
  const guardados = c.datos ?? [];
  // Se reconocen por el id del servidor o, si la respuesta del envío todavía no llega, por el nombre con que salieron.
  const ids = new Set(guardados.flatMap((m) => [m.id, ...(m.idCliente ? [m.idCliente] : [])]));
  const mios = new Map(locales.flatMap((m) => [[m.id, m] as const, ...(m.idCliente ? [[m.idCliente, m] as const] : [])]));
  const todos: MensajeLocal[] = [
    ...guardados.map((m) => {
      const mio = mios.get(m.id) ?? (m.idCliente ? mios.get(m.idCliente) : undefined);
      return mio ? { ...m, idCliente: claveDe(mio), ...(mio.imagen ? { imagen: mio.imagen } : {}), ...(mio.original ? { original: mio.original } : {}) } : m;
    }),
    ...locales.filter((m) => !ids.has(m.id)),
  ];
  return { consulta: c, todos, enviar, adjuntar, enviados: locales.length };
}
