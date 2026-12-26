"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { COMUNES } from "./comunes";
import { crearTraductor, type Catalogo, type CodigoIdioma, type Traducir } from "./traductor";

const ES: { idioma: CodigoIdioma; t: Traducir } = { idioma: "es", t: (texto) => texto };
const Contexto = createContext(ES);

/** Idioma de la app y sus catálogos. Sin este proveedor, todo sale en español. */
export function ProveedorIdioma({ idioma, catalogos, children }: { idioma: CodigoIdioma; catalogos: Record<"en" | "pt", Catalogo>; children: ReactNode }) {
  const valor = useMemo(() => (idioma === "es" ? ES : { idioma, t: crearTraductor(idioma, { ...COMUNES[idioma], ...catalogos[idioma] }) }), [idioma, catalogos]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** `const { t } = useIdioma()` → `t('Mis rifas')`. */
export const useIdioma = () => useContext(Contexto);

/** Un texto de la app en el idioma elegido; lo que no sea texto pasa igual. */
export function TextoApp({ children }: { children: ReactNode }) {
  const { t } = useIdioma();
  return <>{typeof children === "string" ? t(children) : children}</>;
}
