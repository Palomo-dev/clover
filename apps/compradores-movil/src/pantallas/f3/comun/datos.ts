/**
 * Datos que el flujo 3 necesita y que el repositorio todavía no expone. Salen de `diseno/comp/f3.md`
 * («Decisiones y dudas», punto 1). Cuando el repositorio los traiga, se borran de aquí.
 */
import { type Garantias, type Id, type Rifa } from "@clover/datos-compradores";

/** C19 · Entregas: fecha y ciudad de entrega de cada rifa pasada (RifaPasada no las trae). */
export const ENTREGAS: Record<Id, { fecha: string; lugar: string }> = {
  "honda-cb190r": { fecha: "2026-11-12T12:00:00-05:00", lugar: "Medellín" },
  "suzuki-gixxer-250": { fecha: "2026-09-09T12:00:00-05:00", lugar: "Cali" },
  "bajaj-pulsar-ns200": { fecha: "2026-07-08T12:00:00-05:00", lugar: "Palmira" },
};

/** C21 · «6 Seguidores» (el repositorio no da los seguidores de un comprador). */
export const SEGUIDORES_LAURA = 6;

/** C21 · Rifadores entre «Siguiendo» (el perfil trae nombres; aquí su id para abrir C19). */
export const RIFADORES_POR_NOMBRE: Record<string, Id> = {
  "Motos del Valle S.A.S.": "motos-del-valle",
  "Electro Hogar Cali S.A.S.": "electro-hogar-cali",
};

/** C21 · Alias que ya existen (el repositorio no tiene «guardar perfil»; se simula). */
export const ALIAS_OCUPADOS = ["andres.m", "caro.g", "juanpa.88", "tienda.motos.ya", "pablo.c", "motosdelvalle"];

/** Enlace (marcador) del perfil público para compartir. */
export const enlacePerfil = (alias: string) => `clover.co/@${alias}`;

/** Alias → id de perfil de ejemplo («andres.m» → «andres-m»). */
export const idDeAlias = (alias: string) => alias.replace(/\./g, "-");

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

/** Garantías cumplidas de 5. */
export function garantiasCumplidas(g: Garantias): number {
  return [g.rifadorVerificado, g.premioVerificado, g.autorizacion.length > 0, g.polizaVigente, g.derechosPagados].filter(Boolean).length;
}

/** Ruta del comprobante de la póliza en C3. */
export const rutaPoliza = (rifa: Rifa) => `/rifa/${rifa.id}/garantias/${rifa.id}-poliza`;

/** Cierra una frase con punto sin duplicarlo («… S.A.S.» no queda «… S.A.S..»). */
export const frase = (t: string) => (t.endsWith(".") ? t : `${t}.`);
