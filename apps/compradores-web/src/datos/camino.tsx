'use client';

/**
 * El camino de la persona dentro de la web. Cada página del historial guarda por cuáles se pasó antes de llegar a ella,
 * para que «atrás» hacia una página concreta vuelva a la que ya estaba abierta. Si se abriera otra vez encima, el atrás
 * de esa página regresaría a la que se acaba de dejar y las dos quedarían dando vueltas.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, type ComponentProps, type MouseEvent } from 'react';

const CLAVE = 'cloverCamino';
const TOPE = 40;

const aqui = () => window.location.pathname + window.location.search;
function caminoDe(estado: unknown): string[] {
  const c = (estado as Record<string, unknown> | null)?.[CLAVE];
  return Array.isArray(c) ? c.filter((r): r is string => typeof r === 'string') : [];
}

/** Anota el camino en cada página que se abre. Va una vez, en la raíz. */
export function SeguirCamino() {
  useEffect(() => {
    const { pushState, replaceState } = window.history;
    const poner = (original: History['pushState'], camino: () => string[]) =>
      function (this: History, estado: unknown, nada: string, url?: string | URL | null) {
        original.call(this, { ...(estado as object | null), [CLAVE]: camino() }, nada, url);
      };
    window.history.pushState = poner(pushState, () => [...caminoDe(window.history.state), aqui()].slice(-TOPE));
    window.history.replaceState = poner(replaceState, () => caminoDe(window.history.state));
    return () => {
      window.history.pushState = pushState;
      window.history.replaceState = replaceState;
    };
  }, []);
  return null;
}

/** Cuántas páginas atrás quedó `ruta`; 0 si no se pasó por ella. Sin `?` en `ruta`, no importa con cuál se abrió. */
export function pasosHasta(ruta: string, camino: readonly string[]): number {
  const sinConsulta = !ruta.includes('?');
  const i = camino.findLastIndex((r) => (sinConsulta ? r.split('?')[0] : r) === ruta);
  return i < 0 ? 0 : camino.length - i;
}

/** Vuelve a `ruta`: a la que ya estaba abierta o, si se llegó por otro lado, en lugar de esta. */
export function useVolverA(): (ruta: string) => void {
  const router = useRouter();
  return useCallback(
    (ruta) => {
      const pasos = pasosHasta(ruta, caminoDe(window.history.state));
      if (pasos) window.history.go(-pasos);
      else router.replace(ruta);
    },
    [router],
  );
}

/** Un enlace que vuelve. Con otra tecla o botón del ratón abre la página aparte, como cualquier enlace. */
export function EnlaceDeVuelta({ href, ...resto }: Omit<ComponentProps<typeof Link>, 'href' | 'onClick'> & { href: string }) {
  const volverA = useVolverA();
  const alTocar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    volverA(href);
  };
  return <Link {...resto} href={href} onClick={alTocar} />;
}
