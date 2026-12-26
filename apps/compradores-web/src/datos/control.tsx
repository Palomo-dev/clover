'use client';

/**
 * «Tu control» para toda la web: el menú, Descubrir, las fichas y la compra necesitan saber si la persona tiene
 * límites, está en pausa o se autoexcluyó. Se pide al entrar, al volver a la pestaña y después de cada cambio. Si no
 * carga queda lo último que se supo: quien frena la compra siempre es el servidor.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ErrorDatos, type TuControl } from '@clover/datos-compradores';
import { obtenerRepositorio, useSesion } from './proveedor';

interface EstadoControl {
  control: TuControl | null;
  /** Cuándo se supo lo que se ve. */
  leidoEn: Date | null;
  /** La última vez que se pidió no cargó. */
  error: boolean;
  recargar: () => Promise<TuControl | null>;
  /** Lo que respondió el servidor a un cambio. */
  poner: (c: TuControl) => void;
}

const VACIO: EstadoControl = { control: null, leidoEn: null, error: false, recargar: async () => null, poner: () => undefined };
const Contexto = createContext<EstadoControl>(VACIO);
export const useControl = () => useContext(Contexto);

const ESPERA_MAXIMA = 2 ** 31 - 1;
const CLAVE_PAUSA = 'clover-pausa';

function leerPausa(): string {
  try {
    return window.localStorage.getItem(CLAVE_PAUSA) ?? '';
  } catch {
    return '';
  }
}
function guardarPausa(v: string) {
  try {
    if (v) window.localStorage.setItem(CLAVE_PAUSA, v);
    else window.localStorage.removeItem(CLAVE_PAUSA);
  } catch {
    /* sin almacenamiento: no se cuenta cuánto duró */
  }
}

export function ProveedorControl({ children }: { children: ReactNode }) {
  const { comprador } = useSesion();
  const sesionId = comprador?.id;
  const [visto, setVisto] = useState<{ de?: string; control: TuControl | null; leidoEn: Date | null; error: boolean }>({ control: null, leidoEn: null, error: false });
  const quien = useRef(sesionId);
  useEffect(() => {
    quien.current = sesionId;
  }, [sesionId]);

  const poner = useCallback((control: TuControl) => {
    const de = quien.current;
    // La pausa termina sola: se recuerda para decirlo la próxima vez que entre a «Tu control».
    if (control.pausa && de) guardarPausa(`${control.pausa.desde}|${control.pausa.hasta}|${de}`);
    setVisto({ ...(de ? { de } : {}), control, leidoEn: new Date(), error: false });
  }, []);

  const recargar = useCallback(async () => {
    const de = quien.current;
    if (!de) return null;
    try {
      const c = await obtenerRepositorio().control();
      if (quien.current !== de) return null;
      poner(c);
      return c;
    } catch (e) {
      if (quien.current === de && !(e instanceof ErrorDatos && e.codigo === 'sin_sesion')) setVisto((v) => ({ ...v, de, control: v.de === de ? v.control : null, error: true }));
      return null;
    }
  }, [poner]);

  useEffect(() => {
    if (!sesionId) return;
    void recargar();
    const alVolver = () => {
      if (document.visibilityState === 'visible') void recargar();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [sesionId, recargar]);

  // Lo de otra cuenta no cuenta.
  const mio = visto.de === sesionId && sesionId ? visto : null;
  const control = mio?.control ?? null;
  const hasta = control?.pausa?.hasta;
  useEffect(() => {
    if (!hasta) return;
    const falta = Date.parse(hasta) - Date.now() + 1000;
    if (falta > ESPERA_MAXIMA) return;
    const t = window.setTimeout(() => void recargar(), Math.max(1000, falta));
    return () => window.clearTimeout(t);
  }, [hasta, recargar]);

  const leidoEn = mio?.leidoEn ?? null;
  const error = mio?.error ?? false;
  const valor = useMemo<EstadoControl>(() => ({ control, leidoEn, error, recargar, poner }), [control, leidoEn, error, recargar, poner]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Con la autoexclusión activa la web queda en Boletos, Mensajes, Tu control y Perfil. */
export const useExcluida = (): boolean => useControl().control?.estado === 'autoexclusion';

/** Cuántos días duró la pausa que ya terminó y no se ha contado; `null` si no hay. */
export function pausaPorContar(ahora: Date, de?: string): number | null {
  if (typeof window === 'undefined') return null;
  const [desde, hasta, quien] = leerPausa().split('|');
  if (!desde || !hasta || (quien && de && quien !== de) || Date.parse(hasta) > ahora.getTime()) return null;
  return Math.max(1, Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000));
}
export const olvidarPausa = (): void => guardarPausa('');
