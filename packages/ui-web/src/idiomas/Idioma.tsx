"use client";

import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from "react";
import { COMUNES } from "./comunes";
import { traducirPagina } from "./pagina";
import { crearTraductor, type Catalogo, type CodigoIdioma, type Traducir } from "./traductor";

const ES: { idioma: CodigoIdioma; t: Traducir } = { idioma: "es", t: (texto) => texto };
const Contexto = createContext(ES);

interface PropsProveedorIdioma {
  idioma: CodigoIdioma;
  catalogos: Record<"en" | "pt", Catalogo>;
  /** La página abierta ya está toda en los tres idiomas: se traduce completa, sin pasar cada texto por `t`. */
  pagina?: boolean;
  children: ReactNode;
}

/** Idioma de la app y sus catálogos. Sin este proveedor, todo sale en español. */
export function ProveedorIdioma({ idioma, catalogos, pagina = false, children }: PropsProveedorIdioma) {
  const valor = useMemo(() => (idioma === "es" ? ES : { idioma, t: crearTraductor(idioma, { ...COMUNES[idioma], ...catalogos[idioma] }) }), [idioma, catalogos]);
  useLayoutEffect(() => (pagina && valor.idioma !== "es" ? traducirPagina(document.body, valor.t) : undefined), [pagina, valor]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** `const { t } = useIdioma()` → `t('Mis rifas')`. */
export const useIdioma = () => useContext(Contexto);

/** Un texto de la app en el idioma elegido; lo que no sea texto pasa igual. */
export function TextoApp({ children }: { children: ReactNode }) {
  const { t } = useIdioma();
  return <>{typeof children === "string" ? t(children) : children}</>;
}
