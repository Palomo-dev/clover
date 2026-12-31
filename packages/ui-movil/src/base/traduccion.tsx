import { Children, createContext, useContext, type ReactNode } from "react";

/** Recibe el texto en español y devuelve el del idioma de la app. */
export type TraducirTexto = (texto: string) => string;

const ContextoTraduccion = createContext<TraducirTexto | null>(null);

/**
 * Traduce lo que se escribe con <Texto> y el nombre accesible de los botones de ícono que haya adentro.
 * Sin este proveedor, o con `null`, todo sale como se escribió.
 */
export function ProveedorTraduccion({ traducir, children }: { traducir: TraducirTexto | null; children: ReactNode }) {
  return <ContextoTraduccion.Provider value={traducir}>{children}</ContextoTraduccion.Provider>;
}

export const useTraduccion = (): TraducirTexto | null => useContext(ContextoTraduccion);

/** Traduce lo que no pasa por <Texto>: la etiqueta que lee el lector de pantalla y el ejemplo de un campo vacío. */
export function useEtiqueta(): <T extends string | undefined>(texto: T) => T {
  const traducir = useContext(ContextoTraduccion);
  return (texto) => (traducir && texto ? (traducirEtiqueta(texto, traducir) as typeof texto) : texto);
}

/** Lo que va antes y después de la frase (espacios, «· ») se conserva: el catálogo solo tiene la frase. */
function traducirTexto(texto: string, traducir: TraducirTexto): string {
  const [, antes = "", frase = "", despues = ""] = /^(\s*(?:· )?)([\s\S]*?)(\s*)$/.exec(texto) ?? [];
  return frase ? antes + traducir(frase) + despues : texto;
}

/** Una etiqueta junta varias frases («Medio de pago: PSE. Cambiar»): si entera no está, se traduce por partes, de la más grande a la más chica. */
function traducirEtiqueta(texto: string, traducir: TraducirTexto, separadores = [". ", ": ", ", "]): string {
  const entera = traducirTexto(texto, traducir);
  if (entera !== texto) return entera;
  if (texto.endsWith(".")) return `${traducirEtiqueta(texto.slice(0, -1), traducir, separadores)}.`;
  const [separador, ...mas] = separadores;
  return separador ? texto.split(separador).map((p) => traducirEtiqueta(p, traducir, mas)).join(separador) : texto;
}

/** «COP 80,000» → la moneda, que va chica, y la cifra. «$ 80.000» no se parte. */
export function partirMoneda(precio: string): { moneda: string | null; cifra: string } {
  const m = /^([A-Z]{3})[ \u00A0](.+)$/.exec(precio);
  return m ? { moneda: m[1] ?? null, cifra: m[2] ?? precio } : { moneda: null, cifra: precio };
}

/** Traduce un texto, una mezcla de textos y cifras, o los textos sueltos entre otras piezas (esas se traducen solas). */
export function traducirHijos(hijos: ReactNode, traducir: TraducirTexto | null): ReactNode {
  if (!traducir) return hijos;
  if (typeof hijos === "string") return traducirTexto(hijos, traducir);
  if (Array.isArray(hijos) && hijos.length > 0 && hijos.every((h) => typeof h === "string" || typeof h === "number")) return traducirTexto(hijos.join(""), traducir);
  if (Array.isArray(hijos)) return Children.map(hijos as ReactNode[], (h) => (typeof h === "string" ? traducirTexto(h, traducir) : h));
  return hijos;
}
