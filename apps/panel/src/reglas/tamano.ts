/**
 * Tamaños de rifa y regla de sorteo. El tamaño ya no es una lista fija: lo define
 * el catálogo de A11. El número ganador sale del premio mayor de una lotería
 * tradicional (número de 4 cifras y serie de 3):
 * - hasta 10.000 boletos: las últimas cifras del número (2, 3 o 4);
 * - 100.000 boletos (por validar): la última cifra de la serie seguida de las 4
 *   cifras del número (serie 117, número 4058 → 74058).
 */
import type { CantidadBoletos, PremioMayor, TamanoRifa } from "../datos/tipos/comun";

/** Catálogo de ejemplo (A11). */
export const TAMANOS_EJEMPLO: TamanoRifa[] = [
  { boletos: 100, cifras: 2, regla: "Las 2 últimas cifras del premio mayor", estado: "habilitado", fuente: "Reglamento de rifas" },
  { boletos: 1_000, cifras: 3, regla: "Las 3 últimas cifras del premio mayor", estado: "habilitado", fuente: "Reglamento de rifas" },
  { boletos: 10_000, cifras: 4, regla: "Las 4 cifras del premio mayor", estado: "habilitado", fuente: "Reglamento de rifas" },
  {
    boletos: 100_000,
    cifras: 5,
    regla: "Las 4 cifras del premio mayor más la última cifra de la serie",
    estado: "por_validar",
    fuente: "Propuesta de Clover, por validar con la autoridad",
  },
];

/** Cifras de un número de boleto para una rifa de `boletos` (100 → 2; 100.000 → 5). */
export function cifrasDe(boletos: CantidadBoletos): number {
  return Math.max(1, String(Math.max(1, boletos - 1)).length);
}

/** Cifras con que se MUESTRA un boleto: todas sus cifras y nunca menos de cuatro (0427, 07431). */
export function cifrasVisibles(boletos: CantidadBoletos): number {
  return Math.max(4, cifrasDe(boletos));
}

export function tamanoDe(boletos: CantidadBoletos, catalogo: TamanoRifa[] = TAMANOS_EJEMPLO): TamanoRifa | undefined {
  return catalogo.find((t) => t.boletos === boletos);
}

/** ¿El tamaño está «por validar» (o no está en el catálogo)? Es punto de riesgo en A4. */
export function tamanoPorValidar(boletos: CantidadBoletos, catalogo: TamanoRifa[] = TAMANOS_EJEMPLO): boolean {
  return tamanoDe(boletos, catalogo)?.estado !== "habilitado";
}

export type ErrorPremio = "numero_invalido" | "serie_invalida" | "tamano_sin_regla";

export function validarPremioMayor(p: Partial<PremioMayor>): ErrorPremio | null {
  if (!/^\d{4}$/.test(p.numero ?? "")) return "numero_invalido";
  if (!/^\d{3}$/.test(p.serie ?? "")) return "serie_invalida";
  return null;
}

/**
 * Número ganador para una rifa de `boletos` dado el premio mayor. Devuelve el
 * número con todas sus cifras (sin el relleno visual a cuatro), o un error.
 */
export function numeroGanador(boletos: CantidadBoletos, premio: PremioMayor): { ok: true; numero: string } | { ok: false; error: ErrorPremio } {
  const e = validarPremioMayor(premio);
  if (e) return { ok: false, error: e };
  const cifras = cifrasDe(boletos);
  if (cifras <= 4) return { ok: true, numero: premio.numero.slice(4 - cifras) };
  if (cifras === 5) return { ok: true, numero: premio.serie.slice(-1) + premio.numero };
  return { ok: false, error: "tamano_sin_regla" };
}
