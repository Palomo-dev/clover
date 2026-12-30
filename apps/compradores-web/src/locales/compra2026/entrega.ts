/** Entrega de un combo, premio por premio: qué se dice de cada uno y qué se puede hacer (lógica pura). */
import { fecha, type PremioComboReclamo, type PremioRifa, type Rifa } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { premioCorto } from '@/locales/f2/formato';
import { franjaCorta } from './caso';

export type AccionPremio = 'acta' | 'recibi' | 'pasos' | 'coordinar' | 'propuesta' | 'cita' | 'verificar' | 'pedir' | 'respaldo' | null;

export interface FilaPremio {
  apoyo: string;
  chapa: { texto: string; tono: 'exito' | 'activa' | 'pendiente' | 'alerta'; icono: NombreIcono };
  accion: AccionPremio;
}

const hora = (h: string) => h.replace(/^0/, '');

/** El premio de la rifa (con foto, papeles y datos) que corresponde al de la entrega. */
export const premioDeLaRifa = (rifa: Pick<Rifa, 'premios'>, p: Pick<PremioComboReclamo, 'id' | 'nombre'>): PremioRifa | undefined =>
  rifa.premios?.find((x) => x.id === p.id) ?? rifa.premios?.find((x) => x.nombre === p.nombre);

/** `responde`: quién cubre si el rifador no entrega («Clover» o «la aseguradora»). `pedidoEl`: ya se pidió que responda. */
export function filaDePremio(p: PremioComboReclamo, d: { responde: string; pedidoEl?: string | undefined; conRespaldo?: boolean; /** Para saber si ya es el día de la cita. */ hoy?: Date }): FilaPremio {
  const recibido = corto(p).startsWith('la ') ? 'Recibida' : 'Recibido';
  if (p.entregado) return { apoyo: p.recibidoEn ? `${recibido} el ${fecha(p.recibidoEn)}` : recibido, chapa: { texto: recibido, tono: 'exito', icono: 'check' }, accion: 'acta' };
  const vence = p.venceEntrega ? fecha(p.venceEntrega) : '';
  if (d.pedidoEl) return { apoyo: `Lo pediste el ${fecha(d.pedidoEl)}`, chapa: { texto: `Responde ${d.responde}`, tono: 'activa', icono: 'poliza' }, accion: d.conRespaldo ? 'respaldo' : null };
  if (p.pausada) return { apoyo: 'Clover está revisando un caso', chapa: { texto: 'En pausa', tono: 'pendiente', icono: 'reloj' }, accion: null };
  if (p.vencida || p.estadoCodigo === 'atrasado') return { apoyo: vence ? `Debía llegar el ${vence}` : 'Ya pasó la fecha', chapa: { texto: 'No ha llegado', tono: 'alerta', icono: 'alerta' }, accion: 'pedir' };
  switch (p.estadoCodigo) {
    case 'cita_acordada':
      return {
        apoyo: p.cita ? `${fecha(p.cita.fecha)} · ${franjaCorta(p.cita.franja)}${ciudadCorta(p.cita.lugar)}` : 'Con fecha acordada',
        chapa: { texto: 'Cita acordada', tono: 'activa', icono: 'fecha' },
        accion: p.cita && d.hoy && Date.parse(`${p.cita.fecha.slice(0, 10)}T00:00:00-05:00`) > d.hoy.getTime() ? 'cita' : 'recibi',
      };
    case 'en_escritura':
    case 'en_registro':
      return {
        apoyo: p.estadoCodigo === 'en_registro' ? 'Se está registrando a tu nombre' : p.citaNotaria ? `Firma en la notaría el ${fecha(p.citaNotaria.fecha)} · ${hora(p.citaNotaria.hora)}` : 'Falta la cita en la notaría',
        chapa: { texto: p.estado ?? 'En escritura', tono: 'pendiente', icono: 'reloj' },
        accion: 'pasos',
      };
    case 'acta_en_revision':
      return { apoyo: 'El rifador ya registró la entrega', chapa: { texto: 'Confirma tú', tono: 'activa', icono: 'documento' }, accion: 'recibi' };
    case 'por_corregir':
      return { apoyo: 'El rifador está corrigiendo el acta', chapa: { texto: p.estado ?? 'Por corregir', tono: 'pendiente', icono: 'documento' }, accion: 'cita' };
    case 'espera_identidad':
      return { apoyo: p.venceReclamo ? `Reclámal${recibido === 'Recibida' ? 'a' : 'o'} antes del ${fecha(p.venceReclamo)}` : 'Falta verificar tu identidad', chapa: { texto: 'Por reclamar', tono: 'pendiente', icono: 'reloj' }, accion: 'verificar' };
    case 'prescrito':
      return { apoyo: 'Se venció el plazo para reclamarlo', chapa: { texto: 'Prescrito', tono: 'pendiente', icono: 'reloj' }, accion: null };
    default:
      if (p.propuesta === 'mia') return { apoyo: 'Te avisamos cuando responda el rifador', chapa: { texto: 'Fecha propuesta', tono: 'pendiente', icono: 'reloj' }, accion: 'propuesta' };
      if (p.propuesta === 'rifador') return { apoyo: 'El rifador te propuso una fecha', chapa: { texto: 'Responde tú', tono: 'activa', icono: 'fecha' }, accion: 'propuesta' };
      return { apoyo: vence ? `Lo recibes máximo el ${vence}` : 'Falta acordar la entrega', chapa: { texto: p.estado ?? 'Por coordinar', tono: 'pendiente', icono: 'reloj' }, accion: 'coordinar' };
  }
}

/** « en Medellín», solo si el lugar es una ciudad y no una dirección larga. */
function ciudadCorta(lugar?: string): string {
  const ciudad = lugar && (/\ben ([^:,]+):/.exec(lugar)?.[1] ?? (/^[\p{L} .]{3,30}$/u.test(lugar) ? lugar : undefined));
  return ciudad ? ` en ${ciudad}` : '';
}

/** «la moto, el carro y el apartamento». */
export function enumerar(nombres: string[]): string {
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : (nombres[0] ?? '');
}

/** El premio en corto: «el carro» aunque se llame «Renault Kwid 2027», si la rifa dice que es un vehículo. */
export function corto(p: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>): string {
  const pista = `${p.nombre} ${p.categoriaCodigo ?? ''}`;
  if (/\bmotos?\b/i.test(pista)) return 'la moto';
  if (/\bcarros?\b/i.test(pista)) return 'el carro';
  return premioCorto(p);
}

/** Lo que se comprueba antes de decir «lo recibí». */
export function casillasDe(p: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>, tipo?: PremioRifa['tipo']): string[] {
  const femenino = corto(p).startsWith('la ');
  const nuevo = femenino ? 'Está nueva y es la de la rifa.' : 'Está nuevo y es el de la rifa.';
  if (tipo === 'vivienda') return ['Me dieron las llaves.', 'La escritura quedó registrada a mi nombre.', 'Firmé el acta de entrega.'];
  if (tipo === 'vehiculo' || /moto|carro/.test(corto(p))) return [nuevo, 'Me dieron la tarjeta de propiedad y el SOAT.', 'Firmé el acta de entrega.'];
  return [nuevo, 'Me dieron la factura y la garantía.', 'Firmé el acta de entrega.'];
}

/** «El apartamento sigue pendiente.» */
export function loQueSigue(otros: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>[]): string {
  if (otros.length === 0) return 'Con este ya los tienes todos.';
  const uno = otros.length === 1 ? otros[0] : undefined;
  if (uno) return `Solo confirmas este premio. ${corto(uno).replace(/^./, (l) => l.toUpperCase())} sigue pendiente.`;
  return `Solo confirmas este premio. Los otros ${otros.length} siguen pendientes.`;
}

/** Cita en la notaría como archivo de calendario (.ics), con aviso el día antes. */
export function citaIcs(c: { notaria: string; fecha: string; hora: string }, titulo: string, uid: string): string {
  const inicio = new Date(/T/.test(c.fecha) ? c.fecha : `${c.fecha}T${c.hora.padStart(5, '0')}:00-05:00`);
  const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const limpio = (t: string) => t.replace(/([,;\\])/g, '\\$1');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clover//Entrega//ES',
    'BEGIN:VEVENT',
    `UID:${uid}@goclover.app`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(inicio)}`,
    `DTEND:${utc(new Date(inicio.getTime() + 60 * 60 * 1000))}`,
    `SUMMARY:${limpio(titulo)}`,
    `LOCATION:${limpio(c.notaria)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${limpio(titulo)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Primero lo que ya se recibió y después lo que llega antes. */
export function porFecha(premios: PremioComboReclamo[]): PremioComboReclamo[] {
  const cuando = (p: PremioComboReclamo) => Date.parse(p.recibidoEn ?? p.cita?.fecha ?? p.citaNotaria?.fecha ?? p.venceEntrega ?? '') || Infinity;
  return [...premios].sort((a, b) => Number(b.entregado) - Number(a.entregado) || cuando(a) - cuando(b) || a.orden - b.orden);
}
