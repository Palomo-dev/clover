'use client';

/**
 * Idioma de la app. La persona lo elige en Idioma y país; queda en este navegador y en su cuenta.
 * El motor es de `@clover/ui-web` (`ProveedorIdioma`, `useIdioma`, `TextoApp`): aquí van los catálogos y lo elegido.
 * Con el ejemplo, `?idioma=en` al abrir la página la muestra en ese idioma.
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ProveedorIdioma, type CodigoIdioma } from '@clover/ui-web';
import type { RepositorioRifadores } from '@clover/datos-rifadores';
import { EN } from './en';
import { PT } from './pt';

const LLAVE = 'clover-rifadores-idioma';
const CATALOGOS = { en: EN, pt: PT };
type Frases = Record<string, string>;

/** Las frases de las páginas que se traducen enteras. Llegan aparte y solo a quien no usa la app en español. */
function useCatalogos(idioma: CodigoIdioma, pagina: boolean) {
  const [frases, setFrases] = useState<{ idioma: CodigoIdioma; textos: Frases } | null>(null);
  const falta = pagina && idioma !== 'es' && frases?.idioma !== idioma;
  useEffect(() => {
    if (!falta) return;
    let vigente = true;
    import('@clover/datos-rifadores/frases').then(
      (m) => vigente && setFrases({ idioma, textos: m.frasesEn(idioma) }),
      () => undefined, // sin conexión: sigue en español
    );
    return () => {
      vigente = false;
    };
  }, [falta, idioma]);
  return useMemo(() => (frases ? { ...CATALOGOS, [frases.idioma]: { ...frases.textos, ...CATALOGOS[frases.idioma as 'en' | 'pt'] } } : CATALOGOS), [frases]);
}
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

/** Páginas que se traducen enteras. Las demás pasan sus textos por `t`, y lo que falte sale en español. */
export const paginaTraducida = (ruta: string): boolean => /^\/(crear|videos|rifas\/[^/]+\/en-vivo)(\/|$)/.test(ruta);

export function ProveedorIdiomaApp({ children }: { children: ReactNode }) {
  const idioma = useIdiomaApp();
  const ruta = usePathname() ?? '';
  const pagina = paginaTraducida(ruta);
  const catalogos = useCatalogos(idioma, pagina);
  useEffect(() => {
    document.documentElement.lang = ETIQUETA[idioma];
  }, [idioma]);
  return (
    <ProveedorIdioma idioma={idioma} catalogos={catalogos} pagina={pagina}>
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
