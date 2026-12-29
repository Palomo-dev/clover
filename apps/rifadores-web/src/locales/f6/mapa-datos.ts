/** R14 · Niveles del mapa: hasta diez bloques por nivel y cien números al final. Cuentas puras y lectura por partes. */
import type { BloqueNumeros, RepositorioRifadores } from '@clover/datos-rifadores';
import { numeroBoleto } from '@clover/datos-rifadores';
import { contarEstados, TAMANO_TRAMO } from './mapa';

/** Tamaño del bloque en cada nivel: 1.000 → [100]; 100.000 → [10.000, 1.000, 100]; con 100 boletos no hay bloques. */
export function nivelesDe(boletos: number): number[] {
  if (boletos <= TAMANO_TRAMO) return [];
  const niveles: number[] = [];
  let t = TAMANO_TRAMO;
  while (t < boletos) {
    niveles.unshift(t);
    t *= 10;
  }
  return niveles;
}

/** Suma bloques seguidos hasta completar `tamano`. */
export function agruparBloques(bloques: readonly BloqueNumeros[], tamano: number): BloqueNumeros[] {
  const grupos = new Map<number, BloqueNumeros>();
  for (const b of bloques) {
    const desde = Math.floor(b.desde / tamano) * tamano;
    const g = grupos.get(desde);
    if (!g) grupos.set(desde, { ...b, desde });
    else grupos.set(desde, { desde, hasta: b.hasta, vendidos: g.vendidos + b.vendidos, reservados: g.reservados + b.reservados, disponibles: g.disponibles + b.disponibles });
  }
  return [...grupos.values()].sort((a, b) => a.desde - b.desde);
}

/**
 * Bloques de `tamano` entre `desde` y `hasta`. `propios` son los que ya trajo la rifa: si alcanzan, se suman; si no, se
 * piden, y si el servidor agrupa de otra manera se cuentan los números de ese tramo.
 */
export async function leerBloques(repo: RepositorioRifadores, rifaId: string, propios: readonly BloqueNumeros[], tamano: number, desde: number, hasta: number): Promise<BloqueNumeros[]> {
  const dentro = (bs: readonly BloqueNumeros[]) => bs.filter((b) => b.desde >= desde && b.hasta <= hasta);
  const primero = propios[0];
  if (primero && primero.hasta - primero.desde + 1 <= tamano) return dentro(agruparBloques(propios, tamano));
  try {
    return dentro(await repo.obtenerBloques(rifaId, tamano));
  } catch {
    const mapa = await repo.obtenerMapa(rifaId, { desde, hasta });
    const salida: BloqueNumeros[] = [];
    for (let d = desde; d <= hasta; d += tamano) {
      const h = Math.min(hasta, d + tamano - 1);
      salida.push({ desde: d, hasta: h, ...contarEstados(mapa.estados.slice(d - mapa.desde, h - mapa.desde + 1)) });
    }
    return salida;
  }
}

/** «0401 a 0402, 0404, 0406 a 0407». */
export function tramosDe(numeros: readonly number[], cifras: number): string {
  const partes: string[] = [];
  let i = 0;
  while (i < numeros.length) {
    let j = i;
    while (j + 1 < numeros.length && numeros[j + 1] === (numeros[j] as number) + 1) j++;
    const a = numeroBoleto(numeros[i] as number, cifras);
    partes.push(j === i ? a : `${a} a ${numeroBoleto(numeros[j] as number, cifras)}`);
    i = j + 1;
  }
  return partes.join(', ');
}
