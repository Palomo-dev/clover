/**
 * Formatos de Clover: pesos con punto de miles (`$ 80.000`), fechas `DD/MM/AAAA`,
 * horas `HH:MM`, boletos `N.º 0427`, porcentajes `2,9 %`. Nunca se abrevia.
 */
import type { Extracto, FechaISO, InstanteISO, Pesos } from './tipos';

/** Signo menos tipográfico, el que usan los diseños en los descuentos. */
export const MENOS = '−';

/** Agrupa un entero positivo con punto de miles: 18240000 → `18.240.000`. */
export function agruparMiles(n: number): string {
  const entero = Math.round(Math.abs(n));
  return entero.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

let moneda = 'COP';

/** La moneda del país de la cuenta. La pone el repositorio cuando llega el perfil; al cerrar la sesión vuelve a pesos. */
export function fijarMoneda(codigo: string | null | undefined): void {
  moneda = codigo || 'COP';
}

/**
 * `$ 80.000`. En una cuenta de otro país dice su moneda: `MXN 1.500`. Con `signo: true` los negativos llevan `− $ 2.320.000`
 * y los positivos `+ $ 1.120.000`. Los espacios no se parten: el signo y la cifra van siempre en el mismo renglón.
 */
export function formatearPesos(valor: Pesos, opciones: { signo?: boolean } = {}): string {
  const texto = `${moneda === 'COP' ? '$' : moneda}\u00a0${agruparMiles(valor)}`;
  if (valor < 0) return `${MENOS}\u00a0${texto}`;
  if (opciones.signo && valor > 0) return `+\u00a0${texto}`;
  return texto;
}

/** `14 %`, `2,9 %` (coma decimal y espacio antes del signo). */
export function formatearPorcentaje(valor: number): string {
  const texto = Number.isInteger(valor) ? valor.toString() : valor.toString().replace('.', ',');
  return `${texto} %`;
}

/**
 * Cifras con que se escriben los boletos de una rifa de `boletos` números: nunca menos de
 * cuatro (`N.º 0427` se ve igual en las tres apps) y las que haga falta para el mayor número
 * (100.000 boletos → cinco: `N.º 04271`). Si el catálogo trae las cifras, pásalas directo.
 */
export function cifrasBoleto(boletos: number): number {
  return Math.max(4, String(Math.max(0, boletos - 1)).length);
}

/** Número de boleto con ceros a la izquierda: 427 → `0427`; con `cifras` 5 → `00427`. */
export function numeroBoleto(n: number, cifras = 4): string {
  return n.toString().padStart(cifras, '0');
}

/** `N.º 0427` (o `N.º 00427` con cinco cifras). */
export function formatearBoleto(n: number, cifras = 4): string {
  return `N.º ${numeroBoleto(n, cifras)}`;
}

/** Cantidad con punto de miles: 1000 → `1.000`. */
export function formatearCantidad(n: number): string {
  return agruparMiles(n);
}

function partesFecha(fecha: FechaISO): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!m) throw new Error(`Fecha inválida: ${fecha}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** `2027-01-15` → `15/01/2027`. Acepta también un instante ISO. */
export function formatearFecha(fecha: FechaISO | InstanteISO): string {
  const [a, m, d] = partesFecha(fecha);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}

/** Hora `HH:MM` de un instante ISO (la hora local escrita en el instante, sin convertir zonas). */
export function formatearHora(instante: InstanteISO): string {
  const m = /T(\d{2}):(\d{2})/.exec(instante);
  if (!m) throw new Error(`Instante inválido: ${instante}`);
  return `${m[1]}:${m[2]}`;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

/** Día de la semana (0 domingo) de una fecha ISO, calculado en UTC para no depender de la zona. */
export function diaSemana(fecha: FechaISO): number {
  const [a, m, d] = partesFecha(fecha);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

export function nombreDia(fecha: FechaISO): string {
  return DIAS[diaSemana(fecha)] ?? '';
}

export function nombreMes(mes: number): string {
  return MESES[mes - 1] ?? '';
}

/** `viernes 15/01/2027`. */
export function formatearFechaConDia(fecha: FechaISO): string {
  return `${nombreDia(fecha)} ${formatearFecha(fecha)}`;
}

/** Mes de una fecha en palabras: `2026-11-30` → `noviembre`. */
export function mesEnPalabras(fecha: FechaISO): string {
  return nombreMes(partesFecha(fecha)[1]);
}

/** Primer dígito en mayúscula, el resto igual. */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Suma días a una fecha ISO (en UTC). */
export function sumarDias(fecha: FechaISO, dias: number): FechaISO {
  const [a, m, d] = partesFecha(fecha);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return t.toISOString().slice(0, 10);
}

/** Días entre dos fechas ISO (b − a). */
export function diasEntre(a: FechaISO, b: FechaISO): number {
  const [a1, m1, d1] = partesFecha(a);
  const [a2, m2, d2] = partesFecha(b);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Las cuatro cifras del extracto, con los nombres del PDF y del Excel. */
export function resumenExtracto(filas: Extracto['porRifa']): Extracto['resumen'] {
  const suma = (k: 'vendido' | 'transferido' | 'guardadas' | 'teQueda') => filas.reduce((s, f) => s + f[k], 0);
  return [
    { clave: 'vendido', texto: 'Vendido', valor: suma('vendido') },
    { clave: 'transferido', texto: 'Te transferimos', valor: suma('transferido') },
    { clave: 'guardadas', texto: 'Ventas guardadas', valor: suma('guardadas') },
    { clave: 'te_queda', texto: 'Te queda después de comisión y pasarela', valor: suma('teQueda') },
  ];
}
