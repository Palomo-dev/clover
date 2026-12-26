/**
 * Los textos de dónde se vende una rifa. Los nombres largos del DANE van cortos, como los dice la gente.
 */
import type { LugarVenta, Rifa } from '@clover/datos-compradores';

const CORTOS: Record<string, string> = {
  'Santiago de Cali': 'Cali',
  'Bogotá, D.C.': 'Bogotá',
  'Bogotá D.C.': 'Bogotá',
  'Cartagena de Indias': 'Cartagena',
  'San José de Cúcuta': 'Cúcuta',
};

export const nombreCorto = (nombre: string): string => CORTOS[nombre] ?? nombre;

const unir = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);

/** «Cali», «Cali y Palmira», «5 municipios», «Antioquia», «Colombia». */
export function nombreLugar(lugar: LugarVenta): string {
  if (lugar.tipo === 'pais') return 'Colombia';
  const nombres = lugar.lugares.map((l) => nombreCorto(l.nombre));
  if (nombres.length === 0) return lugar.texto;
  if (nombres.length <= 2) return unir(nombres);
  return `${nombres.length} ${lugar.tipo === 'municipio' ? 'municipios' : 'departamentos'}`;
}

/** La chapa de la tarjeta: «Todo el país», «Solo Medellín», «Valle del Cauca». */
export function alcance(lugar: LugarVenta | undefined): string | undefined {
  if (!lugar) return undefined;
  if (lugar.tipo === 'pais') return 'Todo el país';
  const nombre = nombreLugar(lugar);
  return lugar.tipo === 'municipio' && lugar.lugares.length === 1 ? `Solo ${nombre}` : nombre;
}

/** Más cerca primero: lo de tu municipio, lo de tu departamento y lo de todo el país. */
export function porCercania(rifas: Rifa[]): Record<LugarVenta['tipo'], Rifa[]> {
  const de = (t: LugarVenta['tipo']) => rifas.filter((r) => (r.lugar?.tipo ?? 'pais') === t);
  return { municipio: de('municipio'), departamento: de('departamento'), pais: de('pais') };
}

/** «Desde 5: $ 10.000», o nada si se puede comprar de a uno. */
export function textoMinimo(rifa: Pick<Rifa, 'compraMinima' | 'pagoMinimo' | 'precioBoleto' | 'moneda'>, pesos: (n: number, moneda?: string) => string): string | undefined {
  const n = rifa.compraMinima ?? 1;
  return n > 1 ? `Desde ${n}: ${pesos(rifa.pagoMinimo ?? n * rifa.precioBoleto, rifa.moneda)}` : undefined;
}

/**
 * ¿Se puede comprar desde ese municipio? `undefined` si no se sabe la ciudad. Los códigos del DANE de un municipio
 * empiezan por los dos de su departamento. La respuesta que vale es la del servidor, al reservar y al pagar.
 */
export function seCompraDesde(lugar: LugarVenta | undefined, municipio: string | undefined): boolean | undefined {
  if (!lugar || lugar.tipo === 'pais') return true;
  if (!municipio) return undefined;
  return lugar.codigos.includes(lugar.tipo === 'departamento' ? municipio.slice(0, 2) : municipio);
}
