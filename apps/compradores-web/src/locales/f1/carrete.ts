'use client';

/** Descubrir por páginas y lo visto de cada video: la lógica compartida (`crearCarrete`, `crearMirada`) puesta en React. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { crearCarrete, crearMirada } from '@clover/datos-compradores';
import type { Carrete, ElementoDescubrir, EstadoCarrete, Mirada, PropuestaGusto, RepositorioCompradores } from '@clover/datos-compradores';

const AL_EMPEZAR: EstadoCarrete = { items: [], cargando: true, error: null, hayMas: true };

export type Pestana = 'para-ti' | 'siguiendo';

/**
 * Los videos cargados de una pestaña, en el orden del servidor y con su propio cursor. `pedido` es el video del enlace (`?v=`): si no viene en la primera
 * página, va de primero. `activo: false` lo deja cargando sin pedir nada.
 */
export function useCarrete(repo: RepositorioCompradores, pestana: Pestana, pedido: string | null, activo: boolean, municipio?: string) {
  const [estado, setEstado] = useState(AL_EMPEZAR);
  const carrete = useRef<Carrete | null>(null);
  const primero = useRef(pedido);

  useEffect(() => {
    if (!activo) return;
    const c = crearCarrete(async (cursor) => {
      const p = await repo.descubrirPagina({ ...(pestana === 'siguiendo' ? { pestana } : {}), ...(municipio ? { municipio } : {}), ...(cursor === undefined ? {} : { cursor }) });
      const id = primero.current;
      if (cursor !== undefined || !id || p.items.some((e) => e.video.id === id)) return p;
      const suyo = await repo.videoDescubrir(id).catch(() => null);
      return suyo ? { ...p, items: [suyo, ...p.items] } : p;
    }, setEstado);
    carrete.current = c;
    void c.abrir();
    return () => c.cerrar();
  }, [repo, pestana, activo, municipio]);

  const vaEn = useCallback((indice: number) => carrete.current?.vaEn(indice), []);
  const reintentar = useCallback(() => void carrete.current?.reintentar(), []);
  const cambiar = useCallback((f: (items: ElementoDescubrir[]) => ElementoDescubrir[]) => carrete.current?.cambiar(f), []);
  const volverAEmpezar = useCallback(() => {
    primero.current = null;
    void carrete.current?.abrir();
  }, []);
  return { ...estado, vaEn, reintentar, cambiar, volverAEmpezar };
}

/**
 * Cuenta cada video una vez al salir de él: al pasar a otro, al dejar la pantalla o al esconder la pestaña.
 * Devuelve `avanzo`, que se llama con el segundo real del video, y `salto`, al saltar a un premio del combo.
 */
export function useMirada(repo: RepositorioCompradores, videoId: string | null, alProponer: (p: PropuestaGusto) => void) {
  const proponer = useRef<((p: PropuestaGusto) => void) | null>(null);
  useEffect(() => {
    proponer.current = alProponer;
    return () => {
      proponer.current = null;
    };
  });
  const mirada = useRef<Mirada | null>(null);
  useEffect(() => {
    const m = crearMirada(
      (id, vista) => repo.registrarVista(id, vista),
      (p) => proponer.current?.(p),
    );
    mirada.current = m;
    return () => m.salir();
  }, [repo]);
  useEffect(() => {
    const ver = () => (document.hidden ? mirada.current?.salir() : mirada.current?.en(videoId));
    ver();
    document.addEventListener('visibilitychange', ver);
    return () => document.removeEventListener('visibilitychange', ver);
  }, [repo, videoId]);
  const avanzo = useCallback((segundo: number) => mirada.current?.avanzo(segundo), []);
  const salto = useCallback((premioId: string) => mirada.current?.salto(premioId), []);
  const mueve = useCallback((segundo: number) => mirada.current?.mueve(segundo), []);
  return { avanzo, salto, mueve };
}
