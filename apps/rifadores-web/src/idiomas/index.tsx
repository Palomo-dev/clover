'use client';

/**
 * Idioma de la app. La persona lo elige en Idioma y país; queda en este navegador y en su cuenta.
 * El motor es de `@clover/ui-web` (`ProveedorIdioma`, `useIdioma`, `TextoApp`): aquí van los catálogos y lo elegido.
 * Con el ejemplo, `?idioma=en` al abrir la página la muestra en ese idioma.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { ProveedorIdioma, type CodigoIdioma } from '@clover/ui-web';
import type { RepositorioRifadores } from '@clover/datos-rifadores';
import { EN } from './en';
import { PT } from './pt';

const LLAVE = 'clover-rifadores-idioma';
const CATALOGOS = { en: EN, pt: PT };
const ETIQUETA: Record<CodigoIdioma, string> = { es: 'es-CO', en: 'en', pt: 'pt-BR' };
const oyentes = new Set<() => void>();
let enMemoria: CodigoIdioma | null = null;

const valido = (v: string | null): CodigoIdioma | null => (v === 'es' || v === 'en' || v === 'pt' ? v : null);

function guardado(): CodigoIdioma | null {
  if (enMemoria) return enMemoria;
  if (typeof window === 'undefined') return null;
  if (process.env.NEXT_PUBLIC_CLOVER_DATOS !== 'api') {
    const previa = valido(new URLSearchParams(window.location.search).get('idioma'));
    if (previa) return (enMemoria = previa);
  }
  try {
    return valido(window.localStorage.getItem(LLAVE));
  } catch {
    return null;
  }
}

/** El de la app ahora mismo. Sin elegir, español. */
export const idiomaActual = (): CodigoIdioma => guardado() ?? 'es';

export function fijarIdioma(idioma: CodigoIdioma) {
  enMemoria = idioma;
  try {
    window.localStorage.setItem(LLAVE, idioma);
  } catch {
    /* sin almacenamiento: dura la visita */
  }
  oyentes.forEach((f) => f());
}

function suscribir(avisar: () => void) {
  const otraPestana = (e: StorageEvent) => {
    if (e.key !== LLAVE) return;
    enMemoria = null;
    avisar();
  };
  oyentes.add(avisar);
  window.addEventListener('storage', otraPestana);
  return () => {
    oyentes.delete(avisar);
    window.removeEventListener('storage', otraPestana);
  };
}

export function useIdiomaApp(): CodigoIdioma {
  return useSyncExternalStore(suscribir, idiomaActual, () => 'es');
}

export function ProveedorIdiomaApp({ children }: { children: ReactNode }) {
  const idioma = useIdiomaApp();
  useEffect(() => {
    document.documentElement.lang = ETIQUETA[idioma];
  }, [idioma]);
  return (
    <ProveedorIdioma idioma={idioma} catalogos={CATALOGOS}>
      {children}
    </ProveedorIdioma>
  );
}

let traido = false;
/** En un navegador donde nunca eligió, trae el idioma de su cuenta. Una vez por visita y sin molestar si falla. */
export function traerIdiomaDeLaCuenta(repo: Pick<RepositorioRifadores, 'obtenerPreferenciasRegion'>) {
  if (traido || guardado()) return;
  traido = true;
  repo.obtenerPreferenciasRegion().then(
    (p) => {
      if (p.idioma && !guardado()) fijarIdioma(p.idioma);
    },
    () => {
      traido = false;
    },
  );
}
