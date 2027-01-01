'use client';

/** Lo que las pantallas del en vivo leen del equipo: la transmisión, el nivel del micrófono, los comentarios y la pantalla prendida. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { cadaTanto } from '@clover/tokens/red';
import type { PulsoVivo } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { esTactil, Transmision, type FotoTransmision } from './transmision';

const PULSO = 2_000;
const nada = () => () => undefined;

/** Se maneja con el dedo: ahí hay cámara de adelante y de atrás. */
export const useTactil = (): boolean => useSyncExternalStore(nada, esTactil, () => false);

/** Prende la cámara al entrar y la apaga al salir de la pantalla. */
export function useTransmision(rifa: string, enAire: boolean, segundosVolver: number): [Transmision, FotoTransmision] {
  const repo = useRepositorio();
  const [t] = useState(() => new Transmision(repo, rifa));
  const [alEntrar] = useState(() => ({ enAire, segundosVolver }));
  useEffect(() => {
    void t.empezar(alEntrar);
    return () => t.apagar();
  }, [t, alEntrar]);
  return [t, useSyncExternalStore(t.suscribir, t.leer, t.leer)];
}

/** Qué tan fuerte llega la voz (0 a 1) y si ya se oyó algo. `null` si este navegador no deja medirlo. */
export function useNivel(flujo: MediaStream | null, prendido: boolean): { nivel: number; oido: boolean } | null {
  const [medida, setMedida] = useState({ nivel: 0, oido: false });
  const [puede, setPuede] = useState(true);
  useEffect(() => {
    if (!flujo || !prendido) return;
    if (typeof AudioContext === 'undefined' || flujo.getAudioTracks().length === 0) {
      const t = setTimeout(() => setPuede(false));
      return () => clearTimeout(t);
    }
    const audio = new AudioContext();
    const mide = audio.createAnalyser();
    mide.fftSize = 512;
    const datos = new Uint8Array(mide.fftSize);
    audio.createMediaStreamSource(flujo).connect(mide);
    // Algunos navegadores lo dejan quieto hasta el primer toque.
    const despertar = () => void audio.resume();
    window.addEventListener('pointerdown', despertar);
    const t = setInterval(() => {
      mide.getByteTimeDomainData(datos);
      let suma = 0;
      for (const d of datos) suma += ((d - 128) / 128) ** 2;
      const nivel = Math.min(1, Math.sqrt(suma / datos.length) * 6);
      setMedida((m) => (Math.abs(m.nivel - nivel) < 0.02 && m.oido ? m : { nivel, oido: m.oido || nivel > 0.12 }));
    }, 150);
    return () => {
      clearInterval(t);
      window.removeEventListener('pointerdown', despertar);
      void audio.close();
    };
  }, [flujo, prendido]);
  return puede ? (prendido ? medida : { nivel: 0, oido: medida.oido }) : null;
}

/** Contador, comentarios y lo fijado, cada 2 segundos mientras se está en vivo. */
export function usePulso(rifa: string, activo: boolean): { pulso: PulsoVivo | null; refrescar: () => void } {
  const repo = useRepositorio();
  const [pulso, setPulso] = useState<PulsoVivo | null>(null);
  const refrescar = useCallback(() => {
    repo.pulsoVivo(rifa).then(
      (p) => p.enVivo && setPulso(p),
      () => undefined, // sin red se queda lo último; la caída la dice la transmisión
    );
  }, [repo, rifa]);
  useEffect(() => {
    if (!activo) return;
    refrescar();
    return cadaTanto(refrescar, PULSO);
  }, [activo, refrescar]);
  return { pulso, refrescar };
}

/** La hora de ahora, cada medio segundo. */
export function useAhora(activo: boolean): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return;
    const t = setInterval(() => setAhora(Date.now()), 500);
    return () => clearInterval(t);
  }, [activo]);
  return ahora;
}

/** Mientras está en vivo: la pantalla no se apaga y el navegador pregunta antes de cerrar la pestaña. */
export function useMientrasEnVivo(activo: boolean, alIntentarSalir: () => void) {
  useEffect(() => {
    if (!activo) return;
    let candado: WakeLockSentinel | null = null;
    let sigue = true;
    const despierta = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then(
        (c) => {
          if (sigue) candado = c;
          else void c.release();
        },
        () => undefined,
      );
    };
    const antes = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    // Un enlace del menú también apagaría la cámara: primero se pregunta.
    const enlace = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!a || a.getAttribute('target') === '_blank' || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      alIntentarSalir();
    };
    despierta();
    document.addEventListener('visibilitychange', despierta);
    window.addEventListener('beforeunload', antes);
    window.addEventListener('click', enlace, true);
    return () => {
      sigue = false;
      void candado?.release();
      document.removeEventListener('visibilitychange', despierta);
      window.removeEventListener('beforeunload', antes);
      window.removeEventListener('click', enlace, true);
    };
  }, [activo, alIntentarSalir]);
}
