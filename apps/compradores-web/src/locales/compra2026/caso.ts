/** Textos y momentos del respaldo pedido (lógica pura): en qué va el caso y cómo se dicen sus fechas. */
import { fecha, fechaHora, partesColombia, type CasoRespaldo, type RespaldoPremio } from '@clover/datos-compradores';

export type MomentoCaso = 'pedir' | 'espera' | 'curso' | 'propuesta' | 'comprado' | 'acordado' | 'recibido' | 'cumplido' | 'cancelado';

export function momentoCaso(r: RespaldoPremio): MomentoCaso {
  const c = r.caso;
  if (!c) return r.puedePedir ? 'pedir' : 'espera';
  if (c.estado === 'entregado') return 'cumplido';
  if (c.estado === 'cancelado') return 'cancelado';
  if (c.estado === 'espera_ganador' && c.propuesta) return 'propuesta';
  if (c.estado === 'compra_aprobada') return c.recibidoEn ? 'recibido' : c.cita ? 'acordado' : 'comprado';
  return 'curso';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «5 de enero». */
export function diaYMes(iso: string): string {
  const p = partesColombia(iso);
  return `${p.dia} de ${MESES[p.mes - 1]}`;
}

/** «Entre 09:00 y 12:00» → «Entre las 9:00 y las 12:00». */
export const franjaConArticulo = (franja: string): string => franja.replace(/(?:las )?\b0?(\d{1,2}:\d{2})/g, 'las $1');

/** «Entre 09:00 y 12:00» → «9:00 a 12:00». */
export const franjaCorta = (franja: string): string =>
  franja.replace(/^entre (?:las )?(.+) y (?:las )?(.+)$/i, '$1 a $2').replace(/\b0(\d:\d{2})/g, '$1');

/** La ciudad con que termina una dirección («Calle 00 # 00-00, Medellín»), si la escribieron. */
export function ciudadDeDireccion(direccion: string): string | undefined {
  const ultima = direccion.split(',').at(-1)?.trim() ?? '';
  return direccion.includes(',') && /^[\p{L}][\p{L} .]*$/u.test(ultima) && !/^(apto|apartamento|casa|torre|piso|barrio|int)\b/i.test(ultima) ? ultima : undefined;
}

export interface PasoCaso {
  titulo: string;
  texto?: string;
  estado: 'hecho' | 'actual' | 'pendiente';
}

/** Los cuatro pasos. Sin detalle de la fuente se dice lo que sí se sabe: cuándo se pidió y cuándo llega. */
export function pasosDelCaso(c: CasoRespaldo): PasoCaso[] {
  const actual = c.pasos.findIndex((p) => !p.hecho);
  return c.pasos.map((p, i) => {
    const sabido = p.clave === 'pediste' ? fechaHora(c.pedidoEn) : p.clave === 'entrega' && c.cita ? [fecha(c.cita.fecha), c.cita.franja && franjaCorta(c.cita.franja)].filter(Boolean).join(' · ') : undefined;
    const texto = p.detalle ?? sabido;
    return { titulo: p.texto, estado: p.hecho ? 'hecho' : i === actual ? 'actual' : 'pendiente', ...(texto ? { texto } : {}) };
  });
}
