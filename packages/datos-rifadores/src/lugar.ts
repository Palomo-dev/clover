/** Dónde se vende una rifa: nombres, textos y a quién le corresponde autorizarla. Los mismos textos del servidor. */
import type { LugarVenta, Municipio } from './tipos';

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
 * A quién le corresponde autorizar una rifa vendida ahí. Si el servidor ya lo dejó escrito, es eso; mientras se elige el
 * lugar, la misma tabla oficial (Decreto 1068 de 2015, art. 2.7.3.3): la alcaldía en un municipio, la Lotería de Bogotá
 * si es solo Bogotá, la entidad del departamento en varios de sus municipios (o en uno más Bogotá) y Coljuegos en lo
 * demás. Solo va en rifas con autorización: una «Verificada por Clover» no nombra autoridades.
 */
export function quienAutoriza(l: Pick<LugarVenta, 'tipo' | 'lugares' | 'autoriza'> | undefined): string {
  if (l?.autoriza) return l.autoriza;
  const lugares = l?.lugares ?? [];
  if (!l || l.tipo === 'pais' || !lugares.length) return 'Coljuegos';
  const otros = lugares.filter((x) => !x.codigo.startsWith('11'));
  const primero = otros[0];
  if (!primero) return 'la Lotería de Bogotá';
  const conBogota = otros.length < lugares.length;
  const unMunicipio = l.tipo === 'municipio' && otros.length === 1;
  if (unMunicipio && !conBogota) return `la Alcaldía de ${primero.nombre}`;
  if (new Set(otros.map((x) => x.codigo.slice(0, 2))).size > 1 || (conBogota && !unMunicipio)) return 'Coljuegos';
  return `la entidad de juegos de ${primero.departamento}`;
}

// ---- Elegir dónde se vende

type TipoLugar = LugarVenta['tipo'];
type Lugares = NonNullable<LugarVenta['lugares']>;

/** Lo que se está eligiendo. Pasa a `borrador.lugar` cuando está completo. */
export interface EleccionLugar {
  opcion: TipoLugar | null;
  municipio: Municipio | null;
  departamentos: Lugares;
  /** `null`: el departamento completo. */
  municipios: Municipio[] | null;
}

const aMunicipio = (x: Lugares[number]): Municipio => ({ codigo: x.codigo, nombre: x.nombre, departamentoCodigo: x.codigo.slice(0, 2), departamento: x.departamento });
const aLugar = (m: Municipio): Lugares[number] => ({ codigo: m.codigo, nombre: m.nombre, departamento: m.departamento });

export function eleccionDe(l: LugarVenta | undefined): EleccionLugar {
  const base: EleccionLugar = { opcion: l?.tipo ?? null, municipio: null, departamentos: [], municipios: null };
  const lugares = l?.lugares ?? [];
  const primero = lugares[0];
  if (!l || !primero || l.tipo === 'pais') return base;
  if (l.tipo === 'departamento') return { ...base, departamentos: lugares };
  if (lugares.length === 1) return { ...base, municipio: aMunicipio(primero) };
  return { ...base, opcion: 'departamento', departamentos: [{ codigo: primero.codigo.slice(0, 2), nombre: primero.departamento, departamento: primero.departamento }], municipios: lugares.map(aMunicipio) };
}

/** El lugar listo para guardar, o qué falta elegir. */
export function lugarDe(e: EleccionLugar): { lugar: LugarVenta } | { falta: 'opcion' | 'municipio' | 'departamento' | 'municipios' } {
  const de = (tipo: TipoLugar, lugares: Lugares): { lugar: LugarVenta } => ({ lugar: { tipo, codigos: lugares.map((x) => x.codigo), lugares } });
  if (!e.opcion) return { falta: 'opcion' };
  if (e.opcion === 'pais') return { lugar: { tipo: 'pais', codigos: [] } };
  if (e.opcion === 'municipio') return e.municipio ? de('municipio', [aLugar(e.municipio)]) : { falta: 'municipio' };
  if (!e.departamentos.length) return { falta: 'departamento' };
  if (!e.municipios) return de('departamento', e.departamentos);
  return e.municipios.length ? de('municipio', e.municipios.map(aLugar)) : { falta: 'municipios' };
}

/** Lo que se dice cuando falta elegir algo. */
export const FALTA_LUGAR = {
  opcion: 'Elige dónde se vende tu rifa.',
  municipio: 'Sin el municipio no podemos seguir.',
  departamento: 'Sin el departamento no podemos seguir.',
  municipios: 'Agrega al menos un municipio.',
} as const;
