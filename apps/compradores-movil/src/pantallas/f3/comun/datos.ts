/**
 * Datos que el flujo 3 necesita y que el repositorio todavía no expone. Salen de `diseno/comp/f3.md`
 * («Decisiones y dudas», punto 1). Cuando el repositorio los traiga, se borran de aquí.
 */
import { type Rifa } from "@clover/datos-compradores";

/** C21 · Alias que ya existen (el repositorio no tiene «guardar perfil»; se simula). */
export const ALIAS_OCUPADOS = ["andres.m", "caro.g", "juanpa.88", "tienda.motos.ya", "pablo.c", "motosdelvalle"];

/** Enlace del perfil público para compartir. */
export const enlacePerfil = (alias: string) => `https://goclover.app/compradores/${encodeURIComponent(alias)}`;

/** Iniciales para el Avatar: «Motos del Valle S.A.S.» → «MV»; «andres.m» → «AM». */
export function iniciales(nombre: string): string {
  const vacias = new Set(["de", "del", "la", "las", "los", "y"]);
  const palabras = nombre
    .replace(/S\.A\.S\.?/g, "")
    .split(/[\s._-]+/)
    .filter((p) => p.length > 0 && !vacias.has(p.toLowerCase()));
  return palabras
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}

/** Ruta del comprobante de la póliza en C3. */
export const rutaPoliza = (rifa: Rifa) => `/rifa/${rifa.id}/garantias/${rifa.id}-poliza`;

/** Cierra una frase con punto sin duplicarlo («… S.A.S.» no queda «… S.A.S..»). */
export const frase = (t: string) => (t.endsWith(".") ? t : `${t}.`);
