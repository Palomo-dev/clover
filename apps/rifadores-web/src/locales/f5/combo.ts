/** Combos: cómo se nombra, se colorea y se cuenta cada premio. Las reglas y los topes salen de las reglas o del plan. */
import { enumerar as unirNombres, formatearPesos, type DatosPremio, type PlanPremios, type PremioCombo, type ReglasRifa } from '@clover/datos-rifadores';
import type { TonoMiniatura } from '@/locales/kit';

/** «apartamento, carro y moto», sin recortar. */
export const enumerar = (t: readonly string[]) => unirNombres(t, 9);

type Nombrable = Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'>;

export const TOPES_COMBO = { minimo: 2, maximo: 5 } as const;
export const topesCombo = (reglas: Pick<ReglasRifa, 'combo'> | null | undefined, plan?: PlanPremios) => (plan ? { minimo: plan.minimo, maximo: plan.maximo } : (reglas?.combo ?? TOPES_COMBO));

const VIVIENDAS = ['apartamento', 'apartaestudio', 'casa', 'finca', 'lote', 'cabaña'];
const COSAS = ['nevera', 'televisor', 'lavadora', 'secadora', 'estufa', 'horno', 'computador', 'portátil', 'tableta', 'consola', 'bicicleta', 'patineta', 'cámara', 'guitarra', 'sofá', 'sala', 'cama', 'viaje', 'celular'];
const FEMENINAS = ['moto', 'casa', 'finca', 'cabaña', 'vivienda', 'nevera', 'lavadora', 'secadora', 'estufa', 'tableta', 'consola', 'bicicleta', 'patineta', 'cámara', 'guitarra', 'sala', 'cama'];

/** «apartamento», «carro», «moto», «nevera»: cómo se nombra el premio dentro de una frase. */
export function nombreCorto(p: Nombrable): string {
  const primera = p.nombre.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (p.tipo === 'vivienda') return VIVIENDAS.includes(primera) ? primera : 'vivienda';
  if (/moto/i.test(p.categoria)) return 'moto';
  if (/carro|veh/i.test(p.categoria)) return 'carro';
  if (COSAS.includes(primera)) return primera;
  if (/celular/i.test(p.categoria)) return 'celular';
  if (/viaje/i.test(p.categoria)) return 'viaje';
  return 'premio';
}
export const enMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const esFemenino = (p: Nombrable) => FEMENINAS.includes(nombreCorto(p));
/** «el carro», «la moto». */
export const conArticulo = (p: Nombrable) => `${esFemenino(p) ? 'la' : 'el'} ${nombreCorto(p)}`;
/** «del carro», «de la moto». */
export const deEse = (p: Nombrable) => (esFemenino(p) ? `de la ${nombreCorto(p)}` : `del ${nombreCorto(p)}`);

/** El color de cada premio es el mismo en todas partes: pino, trébol, menta o negro. */
export function tonoPremio(p: Nombrable): TonoMiniatura {
  if (p.tipo === 'vivienda') return 'pino';
  const corto = nombreCorto(p);
  if (corto === 'carro') return 'trebol';
  if (corto === 'televisor' || corto === 'viaje') return 'pino';
  if (corto === 'celular' || corto === 'consola') return 'tinta';
  return 'menta';
}

/** Días para entregarlo desde que Clover verifica a quien ganó. */
export const plazoDe = (p: Pick<PremioCombo, 'tipo' | 'plazoDias'>) => p.plazoDias ?? (p.tipo === 'vivienda' ? 90 : 30);
/** «30 y 90 días». */
export const plazosDe = (premios: readonly PremioCombo[]) => `${enumerar([...new Set(premios.map(plazoDe))].sort((a, b) => a - b).map(String))} días`;

/** «Nuevo, blanco», o lo que diga el servidor. */
export function detalleDe(p: PremioCombo): string {
  const d = p.datos;
  if (p.tipo === 'vivienda') return p.detalle ?? '';
  const nuevo = d?.nuevo === false ? (esFemenino(p) ? 'Usada' : 'Usado') : esFemenino(p) ? 'Nueva' : 'Nuevo';
  return d?.color ? `${nuevo}, ${d.color.toLowerCase()}` : (p.detalle ?? nuevo);
}
/** «Con matrícula y SOAT del primer año». */
export function incluyeDe(d: DatosPremio | undefined): string {
  const i = d?.incluye ?? [];
  const partes = [i.includes('matricula') ? 'matrícula' : '', i.includes('soat') ? 'SOAT del primer año' : '', i.includes('impuesto_rodamiento') ? 'impuesto de rodamiento' : ''].filter(Boolean);
  return partes.length ? `Con ${enumerar(partes)}` : '';
}

/** Lo que falta por escribir de un premio, sin contar sus papeles. */
export function faltaEnPremio(p: PremioCombo): string | null {
  if (!p.nombre.trim()) return 'Falta el nombre';
  if (!p.valor) return 'Falta el valor';
  if (p.fotosRef.length < 3) return 'Faltan fotos';
  if (p.datos?.nuevo === false) return 'Debe ser nuevo';
  if (p.tipo === 'vivienda') {
    const d = p.datos ?? {};
    if (!d.area_m2 || !d.barrio || !d.ciudad || !d.matricula_inmobiliaria) return 'Faltan datos de la vivienda';
    if (!d.sin_deudas) return 'Confirma que no tiene deudas';
  }
  return null;
}

/** «Barrio Niquía, Bello» ↔ barrio y ciudad por aparte. */
export const textoSitio = (d: DatosPremio | undefined) => (d?.barrio ? `Barrio ${d.barrio}${d.ciudad ? `, ${d.ciudad}` : ''}` : (d?.ciudad ?? ''));
export function leerSitio(t: string): Pick<DatosPremio, 'barrio' | 'ciudad'> {
  const [barrio = '', ...resto] = t.split(',').map((x) => x.trim());
  const ciudad = resto.join(', ');
  const limpio = barrio.replace(/^barrio\s+/i, '');
  return { ...(limpio ? { barrio: limpio } : {}), ...(ciudad ? { ciudad } : {}) };
}

export interface Arreglo {
  clave: 'precio' | 'premio' | 'boletos';
  titulo: string;
  detalle: string;
  valor: number;
}

/** Cómo se arregla un combo que no llega al mínimo: con el precio y la cantidad que se están escribiendo. */
export function arreglosCombo({ suma, premios, maximo, boletos, precio, minimoPct, tamanos }: { suma: number; premios: number; maximo: number; boletos: number; precio: number; minimoPct: number; tamanos: readonly { boletos: number; texto: string }[] }): Arreglo[] {
  const exige = Math.ceil((boletos * precio * minimoPct) / 100);
  if (!suma || suma >= exige) return [];
  const tope = Math.floor((suma * 100) / minimoPct / boletos / 100) * 100;
  const menos = [...tamanos].sort((a, b) => b.boletos - a.boletos).find((t) => t.boletos < boletos && suma * 100 >= t.boletos * precio * minimoPct);
  return [
    ...(tope > 0 ? [{ clave: 'precio' as const, titulo: `Bajar el boleto a ${formatearPesos(tope)}`, detalle: 'Es el máximo para este combo', valor: tope }] : []),
    ...(premios < maximo ? [{ clave: 'premio' as const, titulo: 'Agregar otro premio', detalle: `Que valga ${formatearPesos(exige - suma)} o más`, valor: exige - suma }] : []),
    ...(menos ? [{ clave: 'boletos' as const, titulo: 'Menos boletos', detalle: `Con ${menos.texto} cumples de sobra`, valor: menos.boletos }] : []),
  ];
}
