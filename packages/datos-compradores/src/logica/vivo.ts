/** Cuándo sale un en vivo, dicho como lo diría una persona. Siempre en hora de Colombia. */
import type { FechaISO } from '../tipos';
import { diaConSemana, diaSinAno } from './control';
import { partesColombia } from './formato';

const DIA = 86_400_000;
const FIJO = '\u00A0';

/** «7:00 p. m.» */
export function hora12(f: FechaISO | Date): string {
  const p = partesColombia(f);
  return `${p.hora % 12 || 12}:${String(p.minuto).padStart(2, '0')}${FIJO}${p.hora < 12 ? 'a.' : 'p.'}${FIJO}m.`;
}

/** Días de calendario entre hoy y esa fecha. */
function diasHasta(ahora: Date, f: FechaISO): number {
  const dia = (x: FechaISO | Date) => {
    const p = partesColombia(x);
    return Date.UTC(p.anio, p.mes - 1, p.dia);
  };
  return Math.round((dia(f) - dia(ahora)) / DIA);
}

/** «hoy a las 7:00 p. m.», «el sábado a las 7:00 p. m.» o, si falta una semana o más, «el 9 de enero a las 7:00 p. m.». */
export function cuandoSale(f: FechaISO, ahora: Date): string {
  const dias = diasHasta(ahora, f);
  const dia = dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : dias < 7 ? `el ${diaConSemana(f).split(' ')[0]}` : `el ${diaSinAno(f)}`;
  return `${dia} a las ${hora12(f)}`;
}

/** Título de la espera. Si ya pasó la hora y nadie ha salido, no se promete una hora vencida. */
export const tituloEspera = (f: FechaISO, ahora: Date): string => (Date.parse(f) <= ahora.getTime() ? 'Ya casi sale en vivo' : `Sale en vivo ${cuandoSale(f, ahora)}`);

/** «2 de enero · 38 minutos» */
export function fichaGrabacion(fecha: FechaISO, segundos?: number): string {
  if (!segundos) return diaSinAno(fecha);
  const m = Math.max(1, Math.round(segundos / 60));
  return `${diaSinAno(fecha)} · ${m} ${m === 1 ? 'minuto' : 'minutos'}`;
}
