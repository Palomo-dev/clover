'use client';

/** Lo que hace la página de privacidad, igual en celular y en escritorio: editar, guardar, salir sin guardar y desbloquear. */
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Privacidad } from '@clover/datos-compradores';
import { useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { avisar } from '../f3/comunes';

const INTERRUPTORES = ['mostrarFoto', 'mostrarIntereses', 'mostrarSiguiendo', 'mostrarPremios', 'mostrarGrupos', 'mostrarRifas'] as const;

/** Lo que no ha elegido cuenta como apagado. */
export const mismaPrivacidad = (a: Privacidad, b: Privacidad): boolean => a.quienPuedeEscribir === b.quienPuedeEscribir && INTERRUPTORES.every((k) => Boolean(a[k]) === Boolean(b[k]));

export function useEditarPrivacidad(inicial: Privacidad) {
  const repo = useRepositorio();
  const router = useRouter();
  const demo = useDemo();
  const [guardado, setGuardado] = useState(inicial);
  const [borrador, setBorrador] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [salirA, setSalirA] = useState<string | null>(null);
  const [desbloquear, setDesbloquear] = useState<{ id: string; alias: string } | null>(null);
  const bloqueados = demo === 'vacio' ? [] : guardado.bloqueados;
  const cambios = !mismaPrivacidad(guardado, borrador);

  // Salir sin guardar: aviso del navegador al cerrar la pestaña y diálogo al seguir un enlace.
  useEffect(() => {
    if (!cambios) return;
    const antes = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const clic = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const destino = new URL(a.href, window.location.href);
      if (destino.origin !== window.location.origin || destino.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setSalirA(destino.pathname + destino.search);
    };
    window.addEventListener('beforeunload', antes);
    document.addEventListener('click', clic, true);
    return () => {
      window.removeEventListener('beforeunload', antes);
      document.removeEventListener('click', clic, true);
    };
  }, [cambios]);

  const guardar = async (): Promise<boolean> => {
    setGuardando(true);
    try {
      await repo.guardarPrivacidad(borrador);
      setGuardado(borrador);
      avisar('Guardamos tus cambios.');
      return true;
    } catch {
      avisar('No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.', 'error');
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const confirmarDesbloqueo = async () => {
    const b = desbloquear;
    setDesbloquear(null);
    if (!b) return;
    try {
      await repo.desbloquear(b.id);
      const lista = guardado.bloqueados.filter((x) => x.id !== b.id);
      setGuardado((g) => ({ ...g, bloqueados: lista }));
      setBorrador((g) => ({ ...g, bloqueados: lista }));
      avisar(`Desbloqueaste a ${b.alias.replace(/\.$/, '')}.`);
    } catch {
      avisar('No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.', 'error');
    }
  };

  const salir = () => {
    const destino = salirA;
    setBorrador(guardado);
    setSalirA(null);
    if (destino) window.setTimeout(() => router.push(destino), 0);
  };

  const guardarYSalir = async () => {
    const destino = salirA;
    if ((await guardar()) && destino) router.push(destino);
  };

  return { borrador, cambiar: (parcial: Partial<Privacidad>) => setBorrador((b) => ({ ...b, ...parcial })), bloqueados, cambios, guardando, guardar, salirA, setSalirA, salir, guardarYSalir, desbloquear, setDesbloquear, confirmarDesbloqueo };
}
