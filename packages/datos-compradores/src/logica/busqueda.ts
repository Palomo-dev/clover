/**
 * Buscar rifadores y rifas mientras se escribe.
 *
 *   const b = crearBusqueda(repo, () => pintar(b.estado()));
 *   b.escribir('electro');   // espera un instante, cancela la anterior y pide una sola vez
 *   b.tal();                 // «Buscar «labadora» tal como está»
 *   b.reintentar();
 *   b.cerrar();
 *
 * Sin conexión busca en lo último que cargó y lo dice (`sin_conexion`). Lo que ya se veía sigue en pantalla mientras
 * llega lo nuevo, para que la lista no parpadee.
 */
import { ErrorDatos, type RepositorioCompradores } from '../repositorio';
import type { Categoria, FechaISO, Id, Pesos, Rifa } from '../tipos';
import { faltan, fecha, nombreLoteria } from './formato';

export interface RifadorHallado {
  id: Id;
  nombre: string;
  iniciales: string;
  /** Solo si eligió uno. */
  alias?: string;
  ciudad?: string;
  verificado: boolean;
  foto?: string;
  /** 0: hoy no tiene rifas, pero se le puede seguir. */
  rifasEnVenta: number;
  loSigo: boolean;
}

export interface RifaHallada {
  id: Id;
  nombre: string;
  /** El grupo: con él sale el dibujo si no hay foto. */
  categoria: Categoria;
  esCombo?: boolean;
  portada?: string;
  rifadorId: Id;
  rifadorNombre: string;
  rifadorVerificado: boolean;
  precioBoleto: Pesos;
  moneda?: string;
  fechaSorteo: FechaISO;
  /** «Lotería de Medellín». */
  loteria?: string;
  estado: 'en_venta' | 'cerrada';
  /** «Sorteada»: solo al buscar por código sale una que ya no está en venta. */
  estadoTexto: string;
}

export interface ListaHallada<T> {
  items: T[];
  total: number;
  /** La página siguiente, si hay más. */
  siguiente?: number;
}

export interface Hallazgo {
  /** Lo que se resalta en cada resultado. */
  palabras: string[];
  /** Lo que de verdad se buscó, si se arregló una letra. */
  corregido?: string;
  rifadores: ListaHallada<RifadorHallado>;
  rifas: ListaHallada<RifaHallada>;
  /** Solo si no hay rifas con lo buscado. `otras`: nada se parece y no se les dice parecidas. */
  parecidas?: { son: 'parecidas' | 'otras'; rifas: RifaHallada[]; rifadores: RifadorHallado[] };
}

export interface OpcionesBuscar {
  /** Para seguir bajando por una de las dos listas. Los totales de las dos van siempre. */
  solo?: 'rifas' | 'rifadores';
  /** Sin arreglar la letra mal. */
  exacto?: boolean;
  pagina?: number;
  porPagina?: number;
  /** DANE, 5 cifras: la ciudad que la persona eligió para mirar. */
  municipio?: string;
  /** Cancela la petición. */
  senal?: AbortSignal;
}

export const NADA_HALLADO: Hallazgo = { palabras: [], rifadores: { items: [], total: 0 }, rifas: { items: [], total: 0 } };

// ---- Texto -------------------------------------------------------------------------------------

/** Una letra sin tilde y en minúscula. Conserva el largo: así se sabe qué parte del texto resaltar. */
const letra = (c: string): string => c.normalize('NFD').charAt(0).toLowerCase();
const llano = (t: string): string => [...t].map(letra).join('');

export const palabrasDe = (q: string): string[] =>
  llano(q)
    .split(/[^\p{L}\d]+/u)
    .filter((p) => p.length > 1);

export const esCodigoRifa = (q: string): boolean => /^\s*rf[\s-]*\d{1,8}\s*$/i.test(q);

/** Hay algo que buscar: una letra suelta todavía no. */
export const sePuedeBuscar = (q: string): boolean => palabrasDe(q).length > 0 || esCodigoRifa(q);

export interface Trozo {
  texto: string;
  marcado: boolean;
}

/** Parte el texto para resaltar lo buscado. Solo desde el comienzo de una palabra, como busca el servidor. */
export function resaltar(texto: string, palabras: readonly string[]): Trozo[] {
  const letras = [...texto];
  const plano = letras.map(letra);
  const junto = plano.join('');
  const marca = letras.map(() => false);
  for (const p of palabras) {
    const buscada = llano(p);
    if (buscada.length < 2) continue;
    for (let i = junto.indexOf(buscada); i >= 0; i = junto.indexOf(buscada, i + 1)) {
      if (i > 0 && /[\p{L}\d]/u.test(plano[i - 1] ?? '')) continue;
      for (let k = i; k < i + buscada.length; k++) marca[k] = true;
    }
  }
  const salida: Trozo[] = [];
  letras.forEach((c, i) => {
    const marcado = marca[i] ?? false;
    const ultimo = salida.at(-1);
    if (ultimo?.marcado === marcado) ultimo.texto += c;
    else salida.push({ texto: c, marcado });
  });
  return salida;
}

const diceAlgo = (texto: string | undefined, palabras: readonly string[]) => Boolean(texto) && resaltar(texto ?? '', palabras).some((t) => t.marcado);

/** La última línea de la rifa: la lotería si fue lo que buscó; si no, cuánto falta. */
export function detalleDeRifa(r: RifaHallada, palabras: readonly string[], ahora: Date = new Date()): string {
  if (r.estado !== 'en_venta') return r.estadoTexto;
  if (r.loteria && diceAlgo(r.loteria.replace(/^Lotería( de(l| la)?)?/i, ''), palabras)) return r.loteria;
  return Date.parse(r.fechaSorteo) > ahora.getTime() ? `Sortea en ${faltan(ahora, r.fechaSorteo)}` : `Sorteo ${fecha(r.fechaSorteo)}`;
}

/** «@electrohogar · Cali». */
export const detalleDeRifador = (r: RifadorHallado): string => [r.alias ? `@${r.alias}` : '', r.ciudad ?? ''].filter(Boolean).join(' · ');

/** La rifa completa (catálogo) como sale en el buscador. */
export function halladaDe(r: Rifa): RifaHallada {
  return {
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    ...(r.esCombo ? { esCombo: true } : {}),
    ...(r.portada ? { portada: r.portada } : {}),
    rifadorId: r.rifadorId,
    rifadorNombre: r.rifadorNombre ?? '',
    rifadorVerificado: r.rifadorVerificado ?? false,
    precioBoleto: r.precioBoleto,
    ...(r.moneda ? { moneda: r.moneda } : {}),
    fechaSorteo: r.fechaSorteo,
    ...(r.loteria ? { loteria: nombreLoteria(r.loteria) } : {}),
    estado: r.estado === 'en_venta' ? 'en_venta' : 'cerrada',
    estadoTexto: r.estado === 'en_venta' ? 'En venta' : 'Ya no está en venta',
  };
}

/** Busca en lo que ya está en el equipo: todas las palabras, sin tildes y en cualquier orden. */
export function buscarEn(q: string, rifas: readonly RifaHallada[], rifadores: readonly RifadorHallado[]): Hallazgo {
  const palabras = palabrasDe(q);
  const codigo = esCodigoRifa(q) ? Number(q.replace(/\D/g, '')) : null;
  if (!palabras.length && codigo === null) return NADA_HALLADO;
  const todas = (...textos: (string | undefined)[]) => palabras.every((p) => textos.some((t) => diceAlgo(t, [p])));
  const ciudades = new Map(rifadores.map((r) => [r.id, r]));
  const suyas = rifas.filter((r) => {
    if (codigo !== null) return Number(r.id.replace(/\D/g, '')) === codigo;
    const quien = ciudades.get(r.rifadorId);
    return todas(r.nombre, r.categoria, r.loteria, r.rifadorNombre, quien?.ciudad, quien?.alias);
  });
  const quienes = rifadores.filter((r) => (codigo !== null ? suyas.some((x) => x.rifadorId === r.id) : todas(r.nombre, r.alias, r.ciudad)));
  return { palabras, rifas: { items: suyas, total: suyas.length }, rifadores: { items: quienes, total: quienes.length } };
}

// ---- Lo último que cargó ----------------------------------------------------------------------

/** Lo que ya pasó por la pantalla, para buscar sin conexión. Vive mientras la app esté abierta. */
export function crearCargado(maximo = 400) {
  const rifas = new Map<Id, RifaHallada>();
  const rifadores = new Map<Id, RifadorHallado>();
  const guardar = <T extends { id: Id }>(donde: Map<Id, T>, lista: readonly T[]) => {
    for (const x of lista) {
      donde.delete(x.id);
      donde.set(x.id, x);
      if (donde.size > maximo) donde.delete(donde.keys().next().value as Id);
    }
  };
  return {
    rifas: (lista: readonly RifaHallada[]) => guardar(rifas, lista.filter((r) => r.estado === 'en_venta')),
    rifadores: (lista: readonly RifadorHallado[]) => guardar(rifadores, lista),
    buscar: (q: string): Hallazgo => buscarEn(q, [...rifas.values()].reverse(), [...rifadores.values()].reverse()),
    olvidar() {
      rifas.clear();
      rifadores.clear();
    },
  };
}

// ---- Mientras se escribe -----------------------------------------------------------------------

export type EstadoBusqueda =
  /** No hay nada escrito: lo que buscó antes. */
  | { paso: 'vacio' }
  /** `antes`: lo que se veía, mientras llega lo nuevo. */
  | { paso: 'buscando'; q: string; antes?: Hallazgo }
  | { paso: 'listo'; q: string; hallazgo: Hallazgo; exacto: boolean }
  /** `hallazgo` sale de lo último que cargó. */
  | { paso: 'sin_conexion'; q: string; hallazgo: Hallazgo }
  | { paso: 'fallo'; q: string };

/** Lo que se espera entre letra y letra, en milisegundos. */
export const ESPERA_ENTRE_LETRAS = 250;

export interface OpcionesBusqueda {
  espera?: number;
  /** Cuántas de cada una. */
  porPagina?: number;
  /** La ciudad que la persona eligió para mirar. */
  municipio?: () => string | undefined;
}

export type Busqueda = ReturnType<typeof crearBusqueda>;

export function crearBusqueda(repo: Pick<RepositorioCompradores, 'buscar' | 'buscarEnLoCargado'>, alCambiar: () => void, opciones: OpcionesBusqueda = {}) {
  const { espera = ESPERA_ENTRE_LETRAS, porPagina = 4 } = opciones;
  let estado: EstadoBusqueda = { paso: 'vacio' };
  let reloj: ReturnType<typeof setTimeout> | undefined;
  let corte: AbortController | undefined;
  let ultima = { q: '', exacto: false };

  const poner = (nuevo: EstadoBusqueda) => {
    estado = nuevo;
    alCambiar();
  };
  const cancelar = () => {
    clearTimeout(reloj);
    corte?.abort();
    corte = undefined;
  };

  async function pedir(q: string, exacto: boolean) {
    const este = new AbortController();
    corte = este;
    const municipio = opciones.municipio?.();
    try {
      const hallazgo = await repo.buscar(q, { porPagina, exacto, senal: este.signal, ...(municipio ? { municipio } : {}) });
      if (corte === este) poner({ paso: 'listo', q, hallazgo, exacto });
    } catch (e) {
      if (corte !== este) return;
      const sinRed = e instanceof ErrorDatos && e.codigo === 'sin_conexion';
      poner(sinRed ? { paso: 'sin_conexion', q, hallazgo: repo.buscarEnLoCargado(q) } : { paso: 'fallo', q });
    }
  }

  function buscar(texto: string, exacto: boolean, yaMismo: boolean) {
    const q = texto.trim();
    cancelar();
    ultima = { q, exacto };
    if (!sePuedeBuscar(q)) {
      if (estado.paso !== 'vacio') poner({ paso: 'vacio' });
      return;
    }
    const antes = estado.paso === 'listo' ? estado.hallazgo : estado.paso === 'buscando' ? estado.antes : undefined;
    poner({ paso: 'buscando', q, ...(antes ? { antes } : {}) });
    if (yaMismo) void pedir(q, exacto);
    else reloj = setTimeout(() => void pedir(q, exacto), espera);
  }

  return {
    estado: () => estado,
    escribir(texto: string) {
      // Un espacio al final no cambia lo que se busca.
      if (texto.trim() === ultima.q && estado.paso !== 'vacio') return;
      buscar(texto, false, false);
    },
    /** Eligió algo de la lista: sin esperar. */
    elegir: (texto: string) => buscar(texto, false, true),
    /** «Buscar «labadora» tal como está». */
    tal: () => buscar(ultima.q, true, true),
    reintentar: () => buscar(ultima.q, ultima.exacto, true),
    /** Siguió o dejó de seguir: se cambia aquí sin volver a buscar. */
    siguiendo(id: Id, si: boolean) {
      if (estado.paso !== 'listo') return;
      poner({ ...estado, hallazgo: conSeguido(estado.hallazgo, id, si) });
    },
    cerrar: cancelar,
  };
}

/** El mismo hallazgo con ese rifador seguido, o no. */
export function conSeguido(h: Hallazgo, id: Id, si: boolean): Hallazgo {
  const cambia = (lista: RifadorHallado[]) => lista.map((r) => (r.id === id ? { ...r, loSigo: si } : r));
  return {
    ...h,
    rifadores: { ...h.rifadores, items: cambia(h.rifadores.items) },
    ...(h.parecidas ? { parecidas: { ...h.parecidas, rifadores: cambia(h.parecidas.rifadores) } } : {}),
  };
}

// ---- Lo que buscaste ---------------------------------------------------------------------------

/** Cuántas se recuerdan. */
const RECIENTES = 6;

/** Se guarda solo en el equipo de la persona, como texto. */
export function leerRecientes(texto: string | null): string[] {
  try {
    const x: unknown = JSON.parse(texto ?? '[]');
    return Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string').slice(0, RECIENTES) : [];
  } catch {
    return [];
  }
}

export function conReciente(lista: readonly string[], q: string): string[] {
  const limpio = q.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!sePuedeBuscar(limpio)) return [...lista];
  return [limpio, ...lista.filter((x) => llano(x) !== llano(limpio))].slice(0, RECIENTES);
}

export const sinReciente = (lista: readonly string[], q: string): string[] => lista.filter((x) => x !== q);
