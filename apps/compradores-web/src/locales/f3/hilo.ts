'use client';

/** Mensajes de una conversación: los del repositorio más el eco local de lo que se envía. */
import { useCallback, useRef, useState } from 'react';
import { ErrorDatos, filtrarMensaje, type Mensaje } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { useMensajes, type MensajeLocal } from './chat';

export function useHilo(conversacionId: string, opciones: { soloLocal?: boolean } = {}) {
  const repo = useRepositorio();
  const { refrescarBandeja } = useMensajes();
  const c = useConsulta<Mensaje[]>(
    (r) => (opciones.soloLocal ? Promise.resolve([]) : r.mensajes(conversacionId)),
    [conversacionId, opciones.soloLocal],
  );
  const [locales, setLocales] = useState<MensajeLocal[]>([]);
  const n = useRef(0);
  // Quien lo usa le pone `key` por conversación: los locales empiezan vacíos en cada una.

  const agregar = useCallback((m: Omit<MensajeLocal, 'id' | 'conversacionId' | 'fecha'>) => {
    n.current += 1;
    const id = `local-${n.current}`;
    setLocales((l) => [...l, { ...m, id, conversacionId, fecha: new Date().toISOString() }]);
    return id;
  }, [conversacionId]);

  const enviar = useCallback(
    async (texto: string, reintento?: string): Promise<'ok' | 'bloqueado' | 'error'> => {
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
        estado: opciones.soloLocal ? 'enviado' : 'enviando',
        original: texto,
        ...(filtrado.ocultos.length > 0 ? { ocultos: filtrado.ocultos } : {}),
      };
      setLocales((l) => [...l.filter((x) => x.id !== reintento), temporal]);
      if (opciones.soloLocal) return 'ok';
      try {
        const m = await repo.enviarMensaje(conversacionId, texto);
        setLocales((l) => l.map((x) => (x.id === id ? { ...m, original: texto } : x)));
        refrescarBandeja();
        return 'ok';
      } catch (e) {
        const bloqueado = e instanceof ErrorDatos && e.codigo === 'bloqueado';
        setLocales((l) => (bloqueado ? l.filter((x) => x.id !== id) : l.map((x) => (x.id === id ? { ...x, estado: undefined, fallido: true } : x))));
        return bloqueado ? 'bloqueado' : 'error';
      }
    },
    [conversacionId, opciones.soloLocal, repo, refrescarBandeja],
  );

  const todos: MensajeLocal[] = [...(c.datos ?? []), ...locales];
  return { consulta: c, todos, enviar, agregar };
}
