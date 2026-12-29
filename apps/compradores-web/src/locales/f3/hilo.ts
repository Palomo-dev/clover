'use client';

/** Mensajes de una conversación: los del repositorio más el eco local de lo que se envía. */
import { useCallback, useRef, useState } from 'react';
import { ErrorDatos, filtrarMensaje, type Conversacion, type Mensaje } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { useMensajes, type MensajeLocal } from './chat';
import { avisar } from './comunes';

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

/**
 * Un chat nuevo (`nueva-<persona>`) nace con el primer mensaje: `alCrear` recibe su id.
 */
export function useHilo(conversacionId: string, opciones: { alCrear?: (id: string) => void } = {}) {
  const repo = useRepositorio();
  const { alCrear } = opciones;
  const pendientes = useRef(new Map<string, () => Promise<Mensaje | undefined>>());
  const { refrescarBandeja } = useMensajes();
  const c = useConsulta<Mensaje[]>(
    (r) => (conversacionId.startsWith('nueva-') ? Promise.resolve([]) : r.mensajes(conversacionId)),
    [conversacionId],
  );
  const [locales, setLocales] = useState<MensajeLocal[]>([]);
  const n = useRef(0);
  // Quien lo usa le pone `key` por conversación: los locales empiezan vacíos en cada una.

  /** Manda lo que no es texto (una foto o una rifa): sale de una vez y, si falla, se puede reintentar. */
  const adjuntar = useCallback(
    async (m: Pick<MensajeLocal, 'tipo' | 'texto' | 'rifaId' | 'imagen'>, mandar: () => Promise<Mensaje | undefined>, reintento?: string): Promise<void> => {
      n.current += 1;
      const id = reintento ?? `local-${n.current}`;
      const poner = (cambio: Partial<MensajeLocal>) => setLocales((l) => l.map((x) => (x.id === id ? { ...x, ...cambio } : x)));
      if (reintento) poner({ estado: 'enviando', fallido: false });
      else setLocales((l) => [...l, { ...m, id, autor: 'yo', conversacionId, fecha: new Date().toISOString(), estado: 'enviando' }]);
      pendientes.current.set(id, mandar);
      try {
        await mandar();
        pendientes.current.delete(id);
        poner({ estado: 'enviado' });
        refrescarBandeja();
      } catch (e) {
        poner({ estado: 'error', fallido: true });
        if (e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message) avisar(e.message, 'error');
      }
    },
    [conversacionId, refrescarBandeja],
  );

  const enviar = useCallback(
    async (texto: string, reintento?: string): Promise<'ok' | 'bloqueado' | 'error'> => {
      const adjunto = reintento ? pendientes.current.get(reintento) : undefined;
      if (adjunto) {
        await adjuntar({ tipo: 'texto', texto }, adjunto, reintento);
        return 'ok';
      }
      const filtrado = filtrarMensaje(texto);
      n.current += 1;
      const id = `local-${n.current}`;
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
        const m = await repo.enviarMensaje(conversacionId, texto);
        setLocales((l) => l.map((x) => (x.id === id ? { ...m, original: texto } : x)));
        refrescarBandeja();
        if (m.conversacionId !== conversacionId && conversacionId.startsWith('nueva-')) alCrear?.(m.conversacionId);
        return 'ok';
      } catch (e) {
        const bloqueado = e instanceof ErrorDatos && e.codigo === 'bloqueado';
        setLocales((l) => (bloqueado ? l.filter((x) => x.id !== id) : l.map((x) => (x.id === id ? { ...x, estado: undefined, fallido: true } : x))));
        return bloqueado ? 'bloqueado' : 'error';
      }
    },
    [conversacionId, repo, refrescarBandeja, adjuntar, alCrear],
  );

  const todos: MensajeLocal[] = [...(c.datos ?? []), ...locales];
  return { consulta: c, todos, enviar, adjuntar };
}
