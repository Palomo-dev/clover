/**
 * Idioma de la app. Queda en este teléfono y en la cuenta. El español es la clave de los catálogos: para traducir otra
 * pantalla, envuélvela en `Traducida` y agrega sus frases a `en.ts` y `pt.ts` (iguales a los de la web) o a
 * `comunes.ts` (lo que solo tiene el teléfono). Las de crear rifa, videos y combos están en `@clover/datos-rifadores/frases`. Lo que no esté sale en español.
 * Con datos de ejemplo en web, `?idioma=en` al abrir la muestra así.
 */
import type { CodigoIdioma } from "@clover/datos-rifadores";
import { frasesEn } from "@clover/datos-rifadores/frases";
import { ProveedorTraduccion, useTraduccion } from "@clover/ui-movil";
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Platform } from "react-native";
import { haySesionGuardada } from "@/datos/api";
import { guardarPreferencia, leerPreferencia, suscribirPreferencias } from "@/datos/preferencias";
import { configuracion, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { COMUNES } from "./comunes";
import { EN } from "./en";
import { PT } from "./pt";
import { crearTraductor, type Traducir } from "./traductor";

export type { CodigoIdioma };

const valido = (v: string | null): CodigoIdioma | null => (v === "es" || v === "en" || v === "pt" ? v : null);

function pedido(): CodigoIdioma | null {
  if (Platform.OS !== "web" || configuracion.datos === "api") return null;
  const busca = (globalThis as { location?: { search: string } }).location?.search;
  return busca ? valido(new URLSearchParams(busca).get("idioma")) : null;
}
const inicial = pedido();

const guardado = (): CodigoIdioma | null => valido(leerPreferencia("idioma")) ?? inicial;

/** Sin elegir, español. */
export const idiomaActual = (): CodigoIdioma => guardado() ?? "es";
export const fijarIdioma = (idioma: CodigoIdioma): void => guardarPreferencia("idioma", idioma);
export const useIdiomaApp = (): CodigoIdioma => useSyncExternalStore(suscribirPreferencias, idiomaActual, idiomaActual);

const NOMBRES: Record<CodigoIdioma, string> = { es: "Español", en: "English", pt: "Português" };
export const nombreIdioma = (c: CodigoIdioma): string => NOMBRES[c];

const igual: Traducir = (texto) => texto;
const traductores = new Map<CodigoIdioma, Traducir>();
export function traductorDe(idioma: CodigoIdioma): Traducir {
  if (idioma === "es") return igual;
  const ya = traductores.get(idioma);
  if (ya) return ya;
  const nuevo = crearTraductor(idioma, { ...frasesEn(idioma), ...(idioma === "en" ? EN : PT), ...COMUNES[idioma] });
  traductores.set(idioma, nuevo);
  return nuevo;
}

const Contexto = createContext<{ idioma: CodigoIdioma; t: Traducir }>({ idioma: "es", t: igual });
/** `const { t } = useIdioma()` → `t("Mis rifas")`. */
export const useIdioma = () => useContext(Contexto);

export function ProveedorIdioma({ children }: { children: ReactNode }) {
  const repo = useRepositorio();
  const { altaHecha } = useApp();
  const idioma = useIdiomaApp();
  // En un teléfono donde nunca eligió, trae el de su cuenta. Si falla, sigue en español.
  useEffect(() => {
    if (guardado() || !altaHecha || (repo.origen === "api" && !haySesionGuardada())) return;
    let vigente = true;
    repo.obtenerPreferenciasRegion().then(
      (r) => {
        if (vigente && r.idioma && !guardado()) fijarIdioma(r.idioma);
      },
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [repo, altaHecha]);
  const valor = useMemo(() => ({ idioma, t: traductorDe(idioma) }), [idioma]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Pantalla o pieza que ya está en los tres idiomas: traduce todos sus textos. */
export function Traducida({ children }: { children: ReactNode }) {
  const { idioma, t } = useIdioma();
  return <ProveedorTraduccion traducir={idioma === "es" ? null : t}>{children}</ProveedorTraduccion>;
}

/** Lo que escribió una persona (el nombre del premio, una descripción): se ve como lo publicó. */
export function SinTraducir({ children }: { children: ReactNode }) {
  return <ProveedorTraduccion traducir={null}>{children}</ProveedorTraduccion>;
}

/** Traduce una etiqueta de accesibilidad si la pantalla está traducida. */
export function useTraducirEtiqueta(): (texto: string) => string {
  return useTraduccion() ?? igual;
}
