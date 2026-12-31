/**
 * Loterías, fechas de sorteo válidas (R9), cifras ganadoras y cupo mensual.
 */
import { diaSemana, diasEntre, formatearHora, nombreDia, nombreMes, sumarDias } from './formato';
import type { RepositorioRifadores } from './repositorio';
import type { CantidadBoletos, FechaDeLoteria, FechaISO, IdLoteria, Loteria, Rifa, TamanoRifa } from './tipos';

/** En el orden de la semana: así se ofrecen. */
export const LOTERIAS: readonly Loteria[] = [
  { id: 'tolima', nombre: 'Lotería del Tolima', diaSemana: 1, hora: '22:30' },
  { id: 'huila', nombre: 'Lotería del Huila', diaSemana: 2, hora: '23:00' },
  { id: 'manizales', nombre: 'Lotería de Manizales', diaSemana: 3, hora: '23:00' },
  { id: 'bogota', nombre: 'Lotería de Bogotá', diaSemana: 4, hora: '23:00' },
  { id: 'medellin', nombre: 'Lotería de Medellín', diaSemana: 5, hora: '23:00' },
  { id: 'boyaca', nombre: 'Lotería de Boyacá', diaSemana: 6, hora: '23:00' },
];

export function loteria(id: IdLoteria): Loteria {
  const l = LOTERIAS.find((x) => x.id === id);
  if (!l) throw new Error(`Lotería desconocida: ${id}`);
  return l;
}

/** La fecha cae en día de sorteo de la lotería y a más de `diasMinimos` días de hoy. */
export function esFechaSorteoValida(fecha: FechaISO, idLoteria: IdLoteria, hoy: FechaISO, diasMinimos: number): boolean {
  return diaSemana(fecha) === loteria(idLoteria).diaSemana && diasEntre(hoy, fecha) > diasMinimos;
}

/** Primera fecha posible: hoy + diasMinimos + 1. */
export function primeraFechaPosible(hoy: FechaISO, diasMinimos: number): FechaISO {
  return sumarDias(hoy, diasMinimos + 1);
}

/** Las fechas de todas las loterías, para elegir una y ver enseguida sus días. */
export async function fechasDeLoterias(repo: Pick<RepositorioRifadores, 'fechasDeLoteria'>, desde: FechaISO, hasta: FechaISO): Promise<Record<IdLoteria, FechaDeLoteria[]>> {
  const listas = await Promise.all(LOTERIAS.map(async (l) => [l.id, await repo.fechasDeLoteria(l.id, desde, hasta)] as const));
  return Object.fromEntries(listas) as Record<IdLoteria, FechaDeLoteria[]>;
}

const numeroDeDia = (fecha: FechaISO): number => Number(fecha.slice(8, 10));

/** «Sábado 2 de enero». */
export function diaLargo(fecha: FechaISO): string {
  const dia = nombreDia(fecha);
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${numeroDeDia(fecha)} de ${nombreMes(Number(fecha.slice(5, 7)))}`;
}

/** «Cierra la venta el jueves 31, 23:00». */
export function textoCierreDeFecha({ cierreVentas }: FechaDeLoteria): string {
  const dia = cierreVentas.slice(0, 10);
  return `Cierra la venta el ${nombreDia(dia)} ${numeroDeDia(dia)}, ${formatearHora(cierreVentas)}`;
}

/** «El viernes 1 es festivo: la lotería juega el sábado». `null` si juega el día de siempre. */
export function textoFestivo({ fecha, enVezDe }: FechaDeLoteria): string | null {
  return enVezDe ? `El ${nombreDia(enVezDe)} ${numeroDeDia(enVezDe)} es festivo: la lotería juega el ${nombreDia(fecha)}` : null;
}

/** Fechas válidas de sorteo entre la primera posible y `hasta` (incluida). */
export function fechasSorteoValidas(idLoteria: IdLoteria, hoy: FechaISO, diasMinimos: number, hasta: FechaISO): FechaISO[] {
  const fechas: FechaISO[] = [];
  let f = primeraFechaPosible(hoy, diasMinimos);
  while (diasEntre(f, hasta) >= 0) {
    if (esFechaSorteoValida(f, idLoteria, hoy, diasMinimos)) fechas.push(f);
    f = sumarDias(f, 1);
  }
  return fechas;
}

/** Tamaño del catálogo para una cantidad de boletos, o `undefined` si no está en el catálogo. */
export function buscarTamano(boletos: CantidadBoletos, catalogo: readonly TamanoRifa[]): TamanoRifa | undefined {
  return catalogo.find((t) => t.boletos === boletos);
}

/** Boletos que quedan a la venta: los que dice el servidor o, si no los da, los emitidos menos vendidos y reservados. */
export function disponiblesDe(rifa: Pick<Rifa, 'boletos' | 'vendidos' | 'reservados' | 'disponibles'>): number {
  return rifa.disponibles ?? Math.max(0, rifa.boletos - rifa.vendidos - rifa.reservados);
}

/** Igual que `buscarTamano`, pero falla si la cantidad no está en el catálogo. */
export function tamanoDe(boletos: CantidadBoletos, catalogo: readonly TamanoRifa[]): TamanoRifa {
  const t = buscarTamano(boletos, catalogo);
  if (!t) throw new Error(`La cantidad ${boletos} no está en el catálogo de tamaños.`);
  return t;
}

/** Tamaños que se pueden elegir: los habilitados y, solo en ensayo, los «por validar». */
export function tamanosDisponibles(catalogo: readonly TamanoRifa[], ensayo: boolean): TamanoRifa[] {
  return catalogo.filter((t) => t.estado === 'habilitado' || (ensayo && t.estado === 'por validar'));
}

/** Cuántas cifras tiene el número ganador según la regla del tamaño. */
export function cifrasGanadoras(tamano: TamanoRifa): number {
  return tamano.regla.tipo === 'ultimas-cifras' ? tamano.regla.cifras : tamano.regla.cifrasNumero + tamano.regla.cifrasSerie;
}

const PALABRAS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];

/** Número en palabras para los textos de ayuda: 3 → «tres». */
export function cifrasEnPalabras(n: number): string {
  return PALABRAS[n] ?? String(n);
}

/** Boleto ganador a partir del premio mayor: número «5427» (y serie, si la regla la usa). */
export function boletoGanador(premio: { numero: string; serie?: string }, tamano: TamanoRifa): number {
  const numero = premio.numero.replace(/\D/g, '');
  const r = tamano.regla;
  if (r.tipo === 'ultimas-cifras') return Number(numero.slice(-r.cifras));
  const serie = (premio.serie ?? '').replace(/\D/g, '');
  if (!serie) throw new Error('Este tamaño necesita la serie del premio mayor.');
  return Number(serie.slice(-r.cifrasSerie) + numero.slice(-r.cifrasNumero).padStart(r.cifrasNumero, '0'));
}

/**
 * Cómo sale el ganador, en una frase, para R15: «Las últimas tres cifras del número 5427: 427.»
 * o «La última cifra de la serie 123 y las cuatro cifras del número 5427: 3 y 5427 → 35427.»
 */
export function explicarGanador(premio: { numero: string; serie?: string }, tamano: TamanoRifa): string {
  const r = tamano.regla;
  const ganador = String(boletoGanador(premio, tamano)).padStart(tamano.cifras, '0');
  if (r.tipo === 'ultimas-cifras') {
    const todas = r.cifras >= premio.numero.length;
    return `${todas ? `Las ${cifrasEnPalabras(r.cifras)} cifras` : `Las últimas ${cifrasEnPalabras(r.cifras)} cifras`} del número ${premio.numero}: ${ganador}.`;
  }
  const serie = premio.serie ?? '';
  const parteSerie = serie.slice(-r.cifrasSerie);
  const parteNumero = premio.numero.slice(-r.cifrasNumero);
  const deSerie = r.cifrasSerie === 1 ? 'La última cifra de la serie' : `Las últimas ${cifrasEnPalabras(r.cifrasSerie)} cifras de la serie`;
  return `${deSerie} ${serie} y las ${cifrasEnPalabras(r.cifrasNumero)} cifras del número ${premio.numero}: ${parteSerie} y ${parteNumero} → ${ganador}.`;
}

/** Texto de ayuda del sorteo (R9 y compradores), según la regla del tamaño. */
export function textoAyudaSorteo(tamano: TamanoRifa, idLoteria: IdLoteria, fecha: string): string {
  const r = tamano.regla;
  const lot = `del premio mayor de la ${loteria(idLoteria).nombre} del ${fecha}`;
  if (r.tipo === 'ultimas-cifras') {
    const parte = r.cifras >= 4 && tamano.cifras === r.cifras ? `${cifrasEnPalabras(r.cifras)} cifras coinciden` : `últimas ${cifrasEnPalabras(r.cifras)} cifras coinciden`;
    return `El ganador es el boleto cuyas ${parte} con las ${lot}.`;
  }
  const deSerie = r.cifrasSerie === 1 ? 'la última cifra de la serie' : `las últimas ${cifrasEnPalabras(r.cifrasSerie)} cifras de la serie`;
  return `El ganador es el boleto que forman ${deSerie} y las ${cifrasEnPalabras(r.cifrasNumero)} cifras del número ${lot}.`;
}

/** Instante de cierre de ventas: `horas` antes del sorteo. Devuelve `HH:MM` del mismo día. */
export function horaCierreVentas(horaSorteo: string, horas: number): string {
  const [h, m] = horaSorteo.split(':').map(Number) as [number, number];
  const total = (((h - horas) % 24) + 24) % 24;
  return `${String(total).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface Cupo {
  usadas: number;
  maximo: number;
  restantes: number;
  /** Primer día del mes siguiente, si no queda cupo. */
  proximaFecha?: FechaISO;
}

/** Cupo mensual a partir de las fechas de envío a revisión de sus rifas. */
export function calcularCupo(enviadas: FechaISO[], hoy: FechaISO, maximo: number): Cupo {
  const mes = hoy.slice(0, 7);
  const usadas = enviadas.filter((f) => f.slice(0, 7) === mes).length;
  const restantes = Math.max(0, maximo - usadas);
  const cupo: Cupo = { usadas, maximo, restantes };
  if (restantes === 0) {
    const [a, m] = mes.split('-').map(Number) as [number, number];
    const siguiente = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
    cupo.proximaFecha = `${siguiente}-01`;
  }
  return cupo;
}
