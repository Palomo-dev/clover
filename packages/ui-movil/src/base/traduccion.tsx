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

/** Lo que va antes y después de la frase (espacios, «· ») se conserva: el catálogo solo tiene la frase. */
function traducirTexto(texto: string, traducir: TraducirTexto): string {
  const [, antes = "", frase = "", despues = ""] = /^(\s*(?:· )?)([\s\S]*?)(\s*)$/.exec(texto) ?? [];
  return frase ? antes + traducir(frase) + despues : texto;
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
