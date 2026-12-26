/** Dónde se vende una rifa: nombres, textos y a quién le corresponde autorizarla. Los mismos textos del servidor. */
import type { LugarVenta } from './tipos';

const EN_MINUSCULA = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y']);

/** El nombre oficial viene en mayúsculas: «NORTE DE SANTANDER» → «Norte de Santander». */
export function nombrePropio(texto: string): string {
  if (texto !== texto.toUpperCase()) return texto;
  return texto
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) => (p.includes('.') ? p : i > 0 && EN_MINUSCULA.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0) + p.slice(1).toLowerCase()))
    .join(' ');
}

/** «Medellín, Envigado, Itagüí y 4 más». */
export function enumerar(nombres: readonly string[], maximo = 3): string {
  if (nombres.length > maximo) return `${nombres.slice(0, maximo).join(', ')} y ${nombres.length - maximo} más`;
  return nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1] ?? ''}`;
}

/** «Medellín y Envigado (Antioquia)», «Antioquia» o «Todo el país». */
export function textoLugar(l: Pick<LugarVenta, 'tipo' | 'texto' | 'lugares'> | undefined): string {
  if (!l || l.tipo === 'pais') return 'Todo el país';
  const lugares = l.lugares ?? [];
  if (!lugares.length) return l.texto ?? '';
  const nombres = enumerar(lugares.map((x) => x.nombre));
  const departamentos = [...new Set(lugares.map((x) => x.departamento))];
  return l.tipo === 'municipio' && departamentos.length === 1 && departamentos[0] && departamentos[0] !== nombres ? `${nombres} (${departamentos[0]})` : nombres;
}

/** «Quienes estén en Medellín», «Quienes estén en 3 municipios», «Quienes estén en Colombia». */
export function quienesCompran(l: Pick<LugarVenta, 'tipo' | 'texto' | 'lugares' | 'codigos'> | undefined): string {
  if (!l || l.tipo === 'pais') return 'Quienes estén en Colombia';
  const lugares = l.lugares ?? [];
  if (lugares.length === 1) return `Quienes estén en ${lugares[0]?.nombre ?? ''}`;
  const n = lugares.length || l.codigos.length;
  return `Quienes estén en ${n} ${l.tipo === 'municipio' ? 'municipios' : 'departamentos'}`;
}

/**
 * A quién le corresponde autorizar una rifa vendida ahí: la alcaldía en un municipio, la entidad de juegos en un
 * departamento y Coljuegos si pasa de uno. Solo va en rifas con autorización: una «Verificada por Clover» no nombra
 * autoridades.
 */
export function quienAutoriza(l: Pick<LugarVenta, 'tipo' | 'lugares'> | undefined): string {
  const lugares = l?.lugares ?? [];
  if (!l || l.tipo === 'pais' || !lugares.length) return 'Coljuegos';
  const departamentos = [...new Set(lugares.map((x) => x.departamento))];
  if (departamentos.length > 1) return 'Coljuegos';
  if (l.tipo === 'municipio' && lugares.length === 1) return `la Alcaldía de ${lugares[0]?.nombre ?? ''}`;
  return `la entidad de juegos de ${departamentos[0] ?? ''}`;
}
