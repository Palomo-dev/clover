/**
 * Idioma de la app y país donde participa la persona. Quedan en este teléfono y, con sesión, en su cuenta.
 * El español es la clave de los catálogos: `t("Mis boletos")`. Para traducir otra pantalla: envuélvela en `Traducida`,
 * agrega sus frases a `en.ts` y `pt.ts`, y listo. Lo que no esté en el catálogo sale en español.
 * Con datos de ejemplo en web, `?idioma=en` y `?pais=MX` al abrir la muestran así.
 */
import { idiomaDelDispositivo, nombreIdioma, nombrePais, TEXTOS_CONTROL, type CodigoIdioma } from "@clover/datos-compradores";
import { ProveedorTraduccion } from "@clover/ui-movil";
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { NativeModules, Platform } from "react-native";
import { configuracion } from "@/config";
import { anotarEnLista, guardarPreferencia, leerLista, leerPreferencia, quitarDeLista, suscribirPreferencias } from "@/datos/preferencias";
import { useRepositorio } from "@/datos/repositorio";
import { frasesEn } from "@clover/datos-compradores/frases";
import { COMUNES } from "./comunes";
import { EN } from "./en";
import { PT } from "./pt";
import { crearTraductor, type Traducir } from "./traductor";

export type { CodigoIdioma };

const idiomaValido = (v: string | null): CodigoIdioma | null => (v === "es" || v === "en" || v === "pt" ? v : null);
const paisValido = (v: string | null): string | null => (v && /^[A-Z]{2}$/.test(v) ? v : null);

/** En web y con datos de ejemplo, lo que pide la dirección manda (sirve para mirar una pantalla en otro idioma). */
function pedido(parametro: "idioma" | "pais"): string | null {
  if (Platform.OS !== "web" || configuracion.datos === "api") return null;
  const busca = (globalThis as { location?: { search: string } }).location?.search;
  return busca ? new URLSearchParams(busca).get(parametro) : null;
}
const inicial = { idioma: idiomaValido(pedido("idioma")), pais: paisValido(pedido("pais")) };

const idiomaGuardado = (): CodigoIdioma | null => idiomaValido(leerPreferencia("idioma")) ?? inicial.idioma;
const paisGuardado = (): string | null => paisValido(leerPreferencia("pais")) ?? inicial.pais;

/** Sin elegir, español. */
export const idiomaActual = (): CodigoIdioma => idiomaGuardado() ?? "es";
/** Sin elegir, Colombia. */
export const paisActual = (): string => paisGuardado() ?? "CO";
export const fijarIdioma = (idioma: CodigoIdioma): void => guardarPreferencia("idioma", idioma);
export const fijarPais = (pais: string): void => guardarPreferencia("pais", pais);
/** Ya pasó por la primera vez en este teléfono. */
export const yaEligioIdioma = (): boolean => idiomaGuardado() !== null;
export const anotarPaisAvisado = (pais: string): void => anotarEnLista("paises-avisar", pais);
export const olvidarPaisAvisado = (pais: string): void => quitarDeLista("paises-avisar", pais);

export const useIdiomaApp = (): CodigoIdioma => useSyncExternalStore(suscribirPreferencias, idiomaActual, idiomaActual);
export const usePaisApp = (): string => useSyncExternalStore(suscribirPreferencias, paisActual, paisActual);
export const usePaisAvisado = (pais: string): boolean => {
  const leer = () => leerLista("paises-avisar").includes(pais);
  return useSyncExternalStore(suscribirPreferencias, leer, leer);
};

/** El idioma del teléfono, si Clover lo tiene. */
export function idiomaDelTelefono(): CodigoIdioma {
  try {
    if (Platform.OS === "web") {
      const n = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
      return idiomaDelDispositivo(n?.languages ?? (n?.language ? [n.language] : []));
    }
    if (Platform.OS === "ios") {
      const ajustes = (NativeModules.SettingsManager as { settings?: { AppleLanguages?: string[]; AppleLocale?: string } } | undefined)?.settings;
      return idiomaDelDispositivo(ajustes?.AppleLanguages ?? (ajustes?.AppleLocale ? [ajustes.AppleLocale] : [Intl.DateTimeFormat().resolvedOptions().locale]));
    }
    return idiomaDelDispositivo([Intl.DateTimeFormat().resolvedOptions().locale.replace("_", "-")]);
  } catch {
    return "es";
  }
}

/** «Español · Colombia». */
export const useTextoRegion = (): string => `${nombreIdioma(useIdiomaApp())} · ${nombrePais(usePaisApp())}`;

/* ---------- Traducción ---------- */

const igual: Traducir = (texto) => texto;
const Contexto = createContext<{ idioma: CodigoIdioma; t: Traducir }>({ idioma: "es", t: igual });
/** Si la pantalla está traducida, no hace falta decir que sigue en español. */
const EsTraducida = createContext(false);

/** `const { t } = useIdioma()` → `t("Mis boletos")`. */
export const useIdioma = () => useContext(Contexto);

const traductores = new Map<CodigoIdioma, Traducir>();
export function traductorDe(idioma: CodigoIdioma): Traducir {
  if (idioma === "es") return igual;
  const ya = traductores.get(idioma);
  if (ya) return ya;
  const nuevo = crearTraductor(idioma, { ...frasesEn(idioma), ...TEXTOS_CONTROL[idioma], ...COMUNES[idioma], ...(idioma === "en" ? EN : PT) });
  traductores.set(idioma, nuevo);
  return nuevo;
}

export function ProveedorIdioma({ sesionId, children }: { sesionId?: string; children: ReactNode }) {
  const repo = useRepositorio();
  const idioma = useIdiomaApp();
  useEffect(() => {
    repo.usarIdioma(idioma);
  }, [repo, idioma]);
  // En un teléfono donde nunca eligió, trae lo de su cuenta. Si falla, sigue en español.
  useEffect(() => {
    if (!sesionId || (idiomaGuardado() && paisGuardado())) return;
    let vigente = true;
    repo.region().then(
      (r) => {
        if (!vigente) return;
        if (r.idioma && !idiomaGuardado()) fijarIdioma(r.idioma);
        if (!paisGuardado() && r.pais !== "CO") fijarPais(r.pais);
      },
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [repo, sesionId]);
  const valor = useMemo(() => ({ idioma, t: traductorDe(idioma) }), [idioma]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Pantalla o pieza que ya está en los tres idiomas: traduce todos sus textos. */
export function Traducida({ children }: { children: ReactNode }) {
  const { idioma, t } = useIdioma();
  return (
    <EsTraducida.Provider value>
      <ProveedorTraduccion traducir={idioma === "es" ? null : t}>{children}</ProveedorTraduccion>
    </EsTraducida.Provider>
  );
}

/** Lo que escribió otra persona (preguntas, descripciones, reglas de la rifa): se ve como lo publicó. */
export function SinTraducir({ children }: { children: ReactNode }) {
  return <ProveedorTraduccion traducir={null}>{children}</ProveedorTraduccion>;
}

const SIGUE: Record<"en" | "pt", string> = {
  en: "This page is still in Spanish. We’re translating Clover little by little.",
  pt: "Esta página ainda está em espanhol. Estamos traduzindo o Clover aos poucos.",
};

/** La frase que va arriba de lo que sigue en español, o `null`. */
export function useSigueEnEspanol(): string | null {
  const { idioma } = useIdioma();
  const traducida = useContext(EsTraducida);
  return idioma === "es" || traducida ? null : SIGUE[idioma];
}
