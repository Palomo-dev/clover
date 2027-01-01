/** Los filtros y el orden de «Rifas» (C1): cómo van en la dirección y qué se le pide al servidor. Los usan la página y su versión de celular. */
import type { FiltroRifas } from '@clover/datos-compradores';
import type { Ciudad } from '@/locales/compra2026/ciudad';

export type Orden = 'para-ti' | 'cerca' | 'cercano' | 'precio' | 'vendidas' | 'recientes';
export const ORDENES: { id: Orden; texto: string; apoyo?: string }[] = [
  { id: 'para-ti', texto: 'Para ti', apoyo: 'Según tus intereses' },
  { id: 'cerca', texto: 'Cerca de ti' },
  { id: 'cercano', texto: 'Sorteo más próximo' },
  { id: 'precio', texto: 'Precio más bajo' },
  { id: 'vendidas', texto: 'Más vendidas' },
  { id: 'recientes', texto: 'Nuevas' },
];
const ORDEN_REPO: Record<Orden, NonNullable<FiltroRifas['orden']>> = {
  'para-ti': 'recomendadas',
  // La página parte la lista en secciones con el lugar de cada rifa; el orden ya viene del servidor.
  cerca: 'cercania',
  cercano: 'sorteo_cercano',
  precio: 'precio_menor',
  vendidas: 'mas_vendidas',
  recientes: 'recientes',
};

export const PRECIOS = [
  { id: 'hasta-20', texto: 'Hasta $ 20.000', min: undefined, max: 20000 },
  { id: '20-50', texto: '$ 20.000 a $ 50.000', min: 20000, max: 50000 },
  { id: '50-100', texto: '$ 50.000 a $ 100.000', min: 50000, max: 100000 },
  { id: 'mas-100', texto: 'Más de $ 100.000', min: 100000, max: undefined },
] as const;

const DIA = 24 * 60 * 60 * 1000;
/** Días desde hoy: `hasta` va como `sorteoAntesDe` y `desde` como `sorteoDespuesDe`. */
export const FECHAS = [
  { id: 'semana', texto: 'Esta semana', desde: undefined, hasta: 7 },
  { id: 'mes', texto: 'Este mes', desde: undefined, hasta: 31 },
  { id: '3-meses', texto: 'Próximos 3 meses', desde: undefined, hasta: 92 },
  { id: 'adelante', texto: 'Más adelante', desde: 92, hasta: undefined },
] as const;

/** El tamaño de la rifa ya no es fijo: se elige por tramos (`cantidadMin` y `cantidadMax`, extremos incluidos). */
export const CANTIDADES = [
  { id: 'hasta-100', texto: 'Hasta 100', min: undefined, max: 100 },
  { id: 'hasta-1000', texto: 'Hasta 1.000', min: 101, max: 1000 },
  { id: 'hasta-10000', texto: 'Hasta 10.000', min: 1001, max: 10000 },
  { id: 'mas-10000', texto: 'Más de 10.000', min: 10001, max: undefined },
] as const;

/** «Combos» va con las categorías, pero no es un grupo de la lista única. */
export const COMBOS = 'combos';
export const MINIMO = [{ id: 'no', texto: 'Sin mínimo' }] as const;
export type Alcance = 'municipio' | 'departamento' | 'pais';

export const LOTERIAS = ['Medellín', 'Manizales', 'Bogotá', 'Boyacá', 'Tolima', 'Huila'] as const;

export interface Filtros {
  /** Código del grupo (o su nombre, si llegó por el enlace viejo `?categoria=`); `null` = «Todas». */
  grupo: string | null;
  precio: string | null;
  fecha: string | null;
  boletos: string | null;
  loteria: string | null;
  /** Dónde se vende: `municipio`, `departamento` o `pais`. */
  lugar: string | null;
  /** `no`: solo las que se compran de a un boleto. */
  minimo: string | null;
}

/** `?boletos=10000`: las de ese tamaño justo, como se eligen en celular. */
export const cantidadExacta = (boletos: string | null): number | null => (boletos && /^[1-9]\d{0,8}$/.test(boletos) ? Number(boletos) : null);

export function leerFiltros(p: URLSearchParams): Filtros {
  const categoria = p.get('categoria');
  return {
    grupo: p.get('grupo') || (categoria && categoria !== 'Todas' ? categoria : null),
    precio: p.get('precio'),
    fecha: p.get('fecha'),
    boletos: p.get('boletos'),
    loteria: p.get('loteria'),
    lugar: p.get('lugar'),
    minimo: p.get('minimo'),
  };
}

/** Lo que se le pide al servidor: él filtra y ordena; la app no vuelve a filtrar. */
export function filtroRepo(f: Filtros, busqueda: string, orden: Orden, ahora: number, desde: Ciudad | null): FiltroRifas {
  const precio = PRECIOS.find((x) => x.id === f.precio);
  const fechaF = FECHAS.find((x) => x.id === f.fecha);
  const exacta = cantidadExacta(f.boletos);
  const cant = exacta ? { min: exacta, max: exacta } : CANTIDADES.find((x) => x.id === f.boletos);
  const loteria = LOTERIAS.find((l) => l === f.loteria);
  const dia = (n: number) => new Date(ahora + n * DIA).toISOString();
  return {
    ...(f.grupo === COMBOS ? { combos: true } : f.grupo ? { grupo: f.grupo } : {}),
    ...(f.minimo === 'no' ? { sinMinimo: true } : {}),
    // La ciudad del registro la sabe el servidor: solo se manda la elegida para mirar o la que se encontró sola.
    ...(desde ? { municipio: desde.municipio } : {}),
    ...(busqueda ? { busqueda } : {}),
    ...(precio?.min !== undefined ? { precioMinimo: precio.min } : {}),
    ...(precio?.max !== undefined ? { precioMaximo: precio.max } : {}),
    ...(fechaF?.hasta !== undefined ? { sorteoAntesDe: dia(fechaF.hasta) } : {}),
    ...(fechaF?.desde !== undefined ? { sorteoDespuesDe: dia(fechaF.desde) } : {}),
    ...(cant?.min !== undefined ? { cantidadMin: cant.min } : {}),
    ...(cant?.max !== undefined ? { cantidadMax: cant.max } : {}),
    ...(loteria ? { loteria } : {}),
    orden: ORDEN_REPO[orden],
  };
}
