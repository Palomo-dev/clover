'use client';

/**
 * Idioma de la app y país donde participa la persona. Quedan en este navegador y, con sesión, en su cuenta.
 * El motor es de `@clover/ui-web` (`ProveedorIdioma`, `useIdioma`, `TextoApp`): aquí van los catálogos y lo elegido.
 * Para traducir otra pantalla: usa `t()` en sus textos, agrega las frases a `en.ts` y `pt.ts` y su ruta a `traducida`.
 * Con datos de ejemplo, `?idioma=en` y `?pais=MX` al abrir la página la muestran así.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ProveedorIdioma, type CodigoIdioma } from '@clover/ui-web';
import { TEXTOS_CONTROL, idiomaDelDispositivo, nombreIdioma, nombrePais } from '@clover/datos-compradores';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { EN } from './en';
import { PT } from './pt';

const LLAVE_IDIOMA = 'clover-idioma';
const LLAVE_PAIS = 'clover-pais';
const LLAVE_AVISAR = 'clover-paises-avisar';
const CATALOGOS = { en: { ...TEXTOS_CONTROL.en, ...EN }, pt: { ...TEXTOS_CONTROL.pt, ...PT } };
type Frases = Record<string, string>;

/** Las frases de las páginas que se traducen enteras. Llegan aparte y solo a quien no usa la app en español. */
function useCatalogos(idioma: CodigoIdioma, pagina: boolean) {
  const [frases, setFrases] = useState<{ idioma: CodigoIdioma; textos: Frases } | null>(null);
  const falta = pagina && idioma !== 'es' && frases?.idioma !== idioma;
  useEffect(() => {
    if (!falta) return;
    let vigente = true;
    import('@clover/datos-compradores/frases').then(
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
const memoria = new Map<string, string>();

const idiomaValido = (v: string | null): CodigoIdioma | null => (v === 'es' || v === 'en' || v === 'pt' ? v : null);
const paisValido = (v: string | null): string | null => (v && /^[A-Z]{2}$/.test(v) ? v : null);

function leer(llave: string, parametro?: string): string | null {
  const ya = memoria.get(llave);
  if (ya !== undefined) return ya;
  if (typeof window === 'undefined') return null;
  if (parametro && process.env.NEXT_PUBLIC_CLOVER_DATOS !== 'api') {
    const pedido = new URLSearchParams(window.location.search).get(parametro);
    if (pedido) {
      memoria.set(llave, pedido);
      return pedido;
    }
  }
  try {
    return window.localStorage.getItem(llave);
  } catch {
    return null;
  }
}

function poner(llave: string, valor: string) {
  memoria.set(llave, valor);
  try {
    window.localStorage.setItem(llave, valor);
  } catch {
    /* sin almacenamiento: dura la visita */
  }
  oyentes.forEach((f) => f());
}

const idiomaGuardado = () => idiomaValido(leer(LLAVE_IDIOMA, 'idioma'));
const paisGuardado = () => paisValido(leer(LLAVE_PAIS, 'pais'));

/** El del navegador, si Clover lo tiene; si no, español. */
const idiomaDelNavegador = (): CodigoIdioma => idiomaDelDispositivo(typeof window === 'undefined' ? [] : (navigator.languages ?? [navigator.language]));
/** El de la app ahora mismo. Sin elegir, el del navegador: no se guarda, así manda el de la cuenta si lo tiene. */
export const idiomaActual = (): CodigoIdioma => idiomaGuardado() ?? idiomaDelNavegador();
/** País donde participa. Sin elegir, Colombia. */
export const paisActual = (): string => paisGuardado() ?? 'CO';

export function fijarIdioma(idioma: CodigoIdioma) {
  poner(LLAVE_IDIOMA, idioma);
  obtenerRepositorio().usarIdioma(idioma);
}
export const fijarPais = (pais: string) => poner(LLAVE_PAIS, pais);

/** Países de los que pidió aviso en este navegador. */
export const paisesAvisados = (): string[] => (leer(LLAVE_AVISAR) ?? '').split(',').filter(Boolean);
/** Deja aquí los que dice el servidor: manda la cuenta, no el navegador. */
export const fijarPaisesAvisados = (paises: string[]) => poner(LLAVE_AVISAR, paises.join(','));
export const anotarPaisAvisado = (pais: string) => poner(LLAVE_AVISAR, [...new Set([...paisesAvisados(), pais])].join(','));
export const olvidarPaisAvisado = (pais: string) => fijarPaisesAvisados(paisesAvisados().filter((p) => p !== pais));

function suscribir(avisar: () => void) {
  const otraPestana = (e: StorageEvent) => {
    if (e.key !== LLAVE_IDIOMA && e.key !== LLAVE_PAIS && e.key !== LLAVE_AVISAR) return;
    memoria.delete(e.key);
    avisar();
  };
  oyentes.add(avisar);
  window.addEventListener('storage', otraPestana);
  return () => {
    oyentes.delete(avisar);
    window.removeEventListener('storage', otraPestana);
  };
}

export const useIdiomaApp = (): CodigoIdioma => useSyncExternalStore(suscribir, idiomaActual, () => 'es');
export const usePaisApp = (): string => useSyncExternalStore(suscribir, paisActual, () => 'CO');
export const usePaisAvisado = (pais: string): boolean => useSyncExternalStore(suscribir, () => paisesAvisados().includes(pais), () => false);

/** «Español · Colombia» */
export function useTextoRegion(): string {
  const idioma = useIdiomaApp();
  return `${nombreIdioma(idioma)} · ${nombrePais(usePaisApp())}`;
}

/** Páginas que se traducen enteras: desde los datos de quien compra hasta su boleto, y el en vivo de un rifador. */
const paginaTraducida = (ruta: string): boolean => /^\/compra\//.test(ruta) || /^\/rifas\/[^/]+\/en-vivo$/.test(ruta);

/** Pantallas que ya están en los tres idiomas. Las demás lo dicen arriba. */
export function traducida(ruta: string): boolean {
  return paginaTraducida(ruta) || ruta === '/rifas' || /^\/rifas\/(?!para-ti$)[^/]+$/.test(ruta) || ruta === '/perfil/idioma' || ruta === '/ayuda' || /^\/pais\/[^/]+$/.test(ruta) || /^\/perfil\/control(\/|$)/.test(ruta);
}

const SIGUE: Record<'en' | 'pt', string> = {
  en: 'This page is still in Spanish. We’re translating Clover little by little.',
  pt: 'Esta página ainda está em espanhol. Estamos traduzindo o Clover aos poucos.',
};

export function ProveedorIdiomaApp({ children }: { children: ReactNode }) {
  const idioma = useIdiomaApp();
  const ruta = usePathname() ?? '';
  const pagina = paginaTraducida(ruta);
  const catalogos = useCatalogos(idioma, pagina);
  const { comprador } = useSesion();
  const id = comprador?.id;
  useEffect(() => {
    document.documentElement.lang = ETIQUETA[idioma];
    obtenerRepositorio().usarIdioma(idioma);
  }, [idioma]);
  // En un navegador donde nunca eligió, trae lo de su cuenta. Si falla, sigue en el del navegador.
  useEffect(() => {
    if (!id || (idiomaGuardado() && paisGuardado())) return;
    let vigente = true;
    obtenerRepositorio()
      .region()
      .then(
        (r) => {
          if (!vigente) return;
          if (r.idioma && !idiomaGuardado()) fijarIdioma(r.idioma);
          if (!paisGuardado() && r.pais !== 'CO') fijarPais(r.pais);
        },
        () => undefined,
      );
    return () => {
      vigente = false;
    };
  }, [id]);
  return (
    <ProveedorIdioma idioma={idioma} catalogos={catalogos} pagina={pagina}>
      {idioma !== 'es' && !traducida(ruta) && (
        <p className="cw-sigue-es" lang={ETIQUETA[idioma]} role="note">
          {SIGUE[idioma]}
        </p>
      )}
      {children}
    </ProveedorIdioma>
  );
}
