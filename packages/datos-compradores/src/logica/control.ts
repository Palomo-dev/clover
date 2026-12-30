/** Textos y cuentas de «Tu control» que usan igual la app móvil y la web. */
import type { LimiteGasto, OpcionesControl, PeriodoLimite, TuControl } from '../control';
import { ErrorDatos } from '../repositorio';
import type { FechaISO, Rifa } from '../tipos';
import { cantidad, diaMes, fecha, hora, partesColombia, pesos } from './formato';

export const PERIODOS: readonly PeriodoLimite[] = ['dia', 'semana', 'mes'];
export const PERIODO: Record<PeriodoLimite, { chip: string; nombre: string; este: string; Este: string; corre: string; entre: string }> = {
  dia: { chip: 'Día', nombre: 'día', este: 'hoy', Este: 'Hoy', corre: 'De medianoche a medianoche', entre: 'en un día' },
  semana: { chip: 'Semana', nombre: 'semana', este: 'esta semana', Este: 'Esta semana', corre: 'De lunes a domingo', entre: 'entre lunes y domingo' },
  mes: { chip: 'Mes', nombre: 'mes', este: 'este mes', Este: 'Este mes', corre: 'Del 1 al último día', entre: 'en un mes' },
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** «23 de junio de 2027» */
export function diaLargo(f: FechaISO | Date): string {
  const p = partesColombia(f);
  return `${p.dia} de ${MESES[p.mes - 1]} de ${p.anio}`;
}
/** «30 de diciembre» */
export function diaSinAno(f: FechaISO | Date): string {
  const p = partesColombia(f);
  return `${p.dia} de ${MESES[p.mes - 1]}`;
}
/** «miércoles 30 de diciembre» */
export function diaConSemana(f: FechaISO | Date): string {
  const p = partesColombia(f);
  return `${DIAS[new Date(Date.UTC(p.anio, p.mes - 1, p.dia)).getUTCDay()]} ${diaSinAno(f)}`;
}
/** El sorteo pasó a otro día: lo que se lee en el boleto y en la página de la rifa. `null` si no ha cambiado. */
export function avisoCambioFecha(rifa: Pick<Rifa, 'fechaSorteo' | 'cambioFecha'>, conBoleto: boolean): { titulo: string; texto: string } | null {
  if (!rifa.cambioFecha) return null;
  const dia = diaConSemana(rifa.fechaSorteo);
  return conBoleto
    ? { titulo: `Tu sorteo pasa al ${dia}`, texto: `${rifa.cambioFecha.motivo}. Tu boleto sigue valiendo.` }
    : { titulo: `El sorteo pasa al ${dia}`, texto: `${rifa.cambioFecha.motivo}.` };
}
/** «miércoles 30 de diciembre a las 18:20» */
export const diaYHora = (f: FechaISO | Date): string => `${diaConSemana(f)} a las ${hora(f)}`;
/** «30/12» */
export const fechaCorta = (f: FechaISO | Date): string => fecha(f).slice(0, 5);

/** «Diciembre de 2026» a partir de «2026-12». */
export function nombreMes(mes: string): string {
  const [a, m] = mes.split('-');
  const nombre = MESES[Number(m) - 1] ?? '';
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} de ${a}`;
}
/** «Dic» */
export const mesCorto = (mes: string): string => {
  const n = MESES[Number(mes.split('-')[1]) - 1] ?? '';
  return `${n.charAt(0).toUpperCase()}${n.slice(1, 3)}`;
};

/** Encima de cada barra: «210 mil», «1,2 M», «0». */
export function plataCorta(v: number): string {
  if (v >= 1_000_000) return `${(Math.round(v / 100_000) / 10).toString().replace('.', ',')} M`;
  if (v >= 10_000) return `${Math.round(v / 1000)} mil`;
  return pesos(v).replace('$ ', '');
}

export const seRenueva = (l: Pick<LimiteGasto, 'periodo' | 'renuevaEn'>): string =>
  l.periodo === 'dia' ? 'Se renueva mañana' : l.periodo === 'semana' ? 'Se renueva el lunes' : `Se renueva el ${diaMes(l.renuevaEn)}`;
/** Con la hora, al ponerlo. */
export const cuandoSeRenueva = (p: PeriodoLimite): string => (p === 'dia' ? 'Se renueva cada día a las 00:00' : p === 'semana' ? 'Se renueva el lunes a las 00:00' : 'Se renueva el 1 a las 00:00');

/** Desde el 80 % la barra avisa en ámbar. */
export const vaCerca = (l: Pick<LimiteGasto, 'porcentaje'>): boolean => l.porcentaje >= 80;

/** Solo cifras, sin ceros a la izquierda y con tope: «$ 200.000» → 200000. */
export const leerMonto = (texto: string): number => Number(texto.replace(/\D/g, '').slice(0, 10) || '0');

export const limiteDe = (c: TuControl | null | undefined, p: PeriodoLimite): LimiteGasto | undefined => c?.limites.find((l) => l.periodo === p);

export interface ChoqueLimites {
  /** Bajo el valor. */
  error: string;
  /** Qué hacer. */
  nota: string;
  /** Al que hay que bajarlo para que cuadre. */
  tope: number;
}
/** El del día no pasa el de la semana, ni el de la semana el del mes. */
export function choqueDe(c: TuControl, periodo: PeriodoLimite, valor: number): ChoqueLimites | null {
  const i = PERIODOS.indexOf(periodo);
  const mayor = c.limites.filter((l) => PERIODOS.indexOf(l.periodo) > i && l.valor < valor).sort((a, b) => a.valor - b.valor)[0];
  if (!mayor) return null;
  const el = (p: PeriodoLimite) => (p === 'semana' ? 'de la semana' : `del ${PERIODO[p].nombre}`);
  const suyo = mayor.periodo === 'semana' ? 'de la semana' : 'del mes';
  return {
    error: `Es más que tu límite ${suyo}: ${pesos(mayor.valor, c.moneda)}.`,
    nota: `El ${el(periodo)} no puede pasar el ${suyo}. Baja este o cambia el ${suyo}.`,
    tope: mayor.valor,
  };
}

/** Los más cortos que también bajan si pone este valor. */
export const bajanConEl = (c: TuControl, periodo: PeriodoLimite, valor: number): LimiteGasto[] => c.limites.filter((l) => PERIODOS.indexOf(l.periodo) < PERIODOS.indexOf(periodo) && l.valor > valor);

export const gastadoYReservado = (c: TuControl, p: PeriodoLimite): number => c.gastado[p] + c.enReserva;

/** El límite que menos deja para esta compra y cuánto quedaría. Vacío si no tiene límites en esa moneda. */
export function trasLaCompra(c: TuControl | null | undefined, total: number, moneda = 'COP'): { limite: LimiteGasto; queda: number } | null {
  const l = c?.limites.filter((x) => x.moneda === moneda).sort((a, b) => a.queda - b.queda)[0];
  return l ? { limite: l, queda: l.queda - total } : null;
}

/** Lo que dice el servidor al frenar una compra por el límite. */
export interface TopeDeCompra {
  titulo: string;
  mensaje: string;
  periodo: PeriodoLimite;
  limite: number;
  lleva: number;
  queda: number;
  /** Cuántos boletos sí alcanzan; 0 si ninguno. */
  alcanzan: number;
  precio: number;
  moneda: string;
  renuevaEn: FechaISO;
}
export type FrenoDeCompra =
  | ({ tipo: 'limite' } & TopeDeCompra)
  | { tipo: 'falta_limite'; mensaje: string; moneda: string }
  | { tipo: 'pausa' | 'autoexclusion'; mensaje: string; hasta?: FechaISO }
  | { tipo: 'verificacion'; mensaje: string };

/** Por qué «Tu control» no dejó comprar o ver. `null`: el error es otro. */
export function frenoDe(e: unknown): FrenoDeCompra | null {
  if (!(e instanceof ErrorDatos)) return null;
  const x = ((e.detalle as { detalles?: Record<string, unknown> } | undefined)?.detalles ?? {}) as Record<string, unknown>;
  const n = (k: string) => (typeof x[k] === 'number' ? (x[k] as number) : 0);
  const t = (k: string) => (typeof x[k] === 'string' ? (x[k] as string) : '');
  switch (e.codigo) {
    case 'limite_de_gasto': {
      const periodo = PERIODOS.find((p) => p === x.periodo) ?? 'mes';
      return { tipo: 'limite', titulo: t('titulo') || 'Esta compra pasa tu límite', mensaje: e.message, periodo, limite: n('limite'), lleva: n('lleva'), queda: n('queda'), alcanzan: n('alcanzan'), precio: n('precio'), moneda: t('moneda') || 'COP', renuevaEn: t('renueva_en') };
    }
    case 'falta_limite':
      return { tipo: 'falta_limite', mensaje: e.message, moneda: t('moneda') || 'COP' };
    case 'cuenta_en_pausa':
      return { tipo: 'pausa', mensaje: e.message, ...(t('hasta') ? { hasta: t('hasta') } : {}) };
    case 'cuenta_autoexcluida':
      return { tipo: 'autoexclusion', mensaje: e.message, ...(t('hasta') ? { hasta: t('hasta') } : {}) };
    case 'rifas_ocultas':
      return { tipo: x.motivo === 'pausa' ? 'pausa' : 'autoexclusion', mensaje: e.message, ...(t('hasta') ? { hasta: t('hasta') } : {}) };
    case 'verificacion_pedida':
      return { tipo: 'verificacion', mensaje: e.message };
    default:
      return null;
  }
}

/** Lo que queda de pausa, en grande: «6» «días y 4 horas». */
export function faltaDePausa(ahora: Date, hasta: FechaISO): { cifra: string; resto: string } {
  const min = Math.max(0, Math.ceil((Date.parse(hasta) - ahora.getTime()) / 60_000));
  const dias = Math.floor(min / 1440);
  const horas = Math.floor((min % 1440) / 60);
  if (dias > 0) return { cifra: String(dias), resto: `${dias === 1 ? 'día' : 'días'}${horas ? ` y ${cantidad(horas, 'hora')}` : ''}` };
  if (horas > 0) return { cifra: String(horas), resto: `${horas === 1 ? 'hora' : 'horas'}${min % 60 ? ` y ${cantidad(min % 60, 'minuto')}` : ''}` };
  return { cifra: String(min), resto: min === 1 ? 'minuto' : 'minutos' };
}

/** «De 24 horas a 30 días» */
export function rangoPausas(o: OpcionesControl): string {
  const a = o.pausas[0];
  const b = o.pausas[o.pausas.length - 1];
  return a && b && a !== b ? `De ${a.nombre} a ${b.nombre}` : (a?.nombre ?? 'Unos días sin comprar');
}

/** La línea de cada país. Solo de la de Colombia decimos de quién es y su horario; de las demás, lo que vale para todas. */
export function lineaDeAyuda(numero: string): { nombre: string; marcar: string; corto: string; largo: string; rotulo: string; familia: string } {
  const co = numero === '106';
  return {
    nombre: `Línea ${numero}`,
    /** «113, opción 5» se marca 113. */
    marcar: `tel:${(numero.split(',')[0] ?? '').replace(/\D/g, '')}`,
    corto: co ? 'Gratis y a toda hora' : 'Gratis y en reserva',
    largo: co ? 'Gratis, en reserva y a toda hora. Es del Ministerio de Salud, no de Clover.' : 'Gratis y en reserva. No es de Clover: atiende la línea de ayuda de tu país.',
    rotulo: co ? 'Línea nacional de salud mental' : 'Línea de ayuda de tu país',
    familia: 'También orienta a familiares',
  };
}
export const NOMBRE_DOCUMENTO = (moneda: string): string => (moneda === 'COP' ? 'cédula' : 'documento');

/** «6 meses», «1 año» o «Sin fecha», según cuánto duró. */
export const PLAZO: Record<'6_meses' | '1_ano' | 'sin_fecha', string> = { '6_meses': '6 meses', '1_ano': '1 año', sin_fecha: 'Sin fecha' };

/** Cuándo empieza el periodo siguiente, a medianoche de Colombia. */
export function proximaRenovacion(p: PeriodoLimite, ahora: Date): Date {
  const x = partesColombia(ahora);
  const medianoche = (mes: number, dia: number) => new Date(Date.UTC(x.anio, mes - 1, dia, 5));
  if (p === 'mes') return medianoche(x.mes + 1, 1);
  if (p === 'dia') return medianoche(x.mes, x.dia + 1);
  return medianoche(x.mes, x.dia + 7 - ((new Date(Date.UTC(x.anio, x.mes - 1, x.dia)).getUTCDay() + 6) % 7));
}
/** «lunes 28» */
export const diaYNumero = (f: FechaISO | Date): string => diaConSemana(f).split(' de ')[0] ?? '';
export const enDias = (ahora: Date, dias: number): Date => new Date(ahora.getTime() + dias * 86_400_000);

/** «Hasta mañana a las 18:20», «Hasta el miércoles 30 a las 18:20» o «Hasta el 22 de enero a las 18:20». */
export function hastaPausa(ahora: Date, hasta: FechaISO): string {
  const dias = (Date.parse(hasta) - ahora.getTime()) / 86_400_000;
  const cuando = fecha(hasta) === fecha(enDias(ahora, 1)) ? 'mañana' : dias <= 7.1 ? `el ${diaYNumero(hasta)}` : `el ${diaSinAno(hasta)}`;
  return `Hasta ${cuando} a las ${hora(hasta)}`;
}
/** Último día en que cuenta el límite: «domingo 27». */
export const ultimoDia = (l: Pick<LimiteGasto, 'renuevaEn'>): string => diaYNumero(new Date(Date.parse(l.renuevaEn) - 1000));

/** Lo que dice la tarjeta mientras un cambio espera, y si ya se puede responder. */
export function textoCambio(l: LimiteGasto): string | null {
  const c = l.cambio;
  if (!c) return null;
  const que = c.quitar ? 'quitarlo' : `subirlo a ${pesos(c.valor ?? 0, l.moneda)}`;
  return c.sePuedeConfirmar ? `¿Todavía quieres ${que}? Tienes hasta el ${fechaCorta(c.confirmarHasta)}.` : `Pediste ${que}. Confírmalo el ${fechaCorta(c.confirmarDesde)}.`;
}
/** «semana» y «mes» → «El de la semana y el del mes no cambian.»; vacío si no tiene otros. */
export function losOtros(c: TuControl, p: PeriodoLimite): string {
  const otros = c.limites.filter((l) => l.periodo !== p).map((l) => (l.periodo === 'semana' ? 'el de la semana' : `el del ${PERIODO[l.periodo].nombre}`));
  if (otros.length === 0) return '';
  const lista = otros.join(' y ');
  return `${lista.charAt(0).toUpperCase()}${lista.slice(1)} ${otros.length === 1 ? 'no cambia' : 'no cambian'}.`;
}
/** Los plazos que alargan la autoexclusión que ya tiene. */
export const plazosParaAlargar = (c: TuControl): OpcionesControl['plazos'] => {
  const x = c.autoexclusion;
  if (!x) return c.opciones.plazos;
  const hasta = x.hasta;
  if (!hasta) return [];
  return c.opciones.plazos.filter((p) => !p.hasta || Date.parse(p.hasta) > Date.parse(hasta) + 86_400_000);
};
