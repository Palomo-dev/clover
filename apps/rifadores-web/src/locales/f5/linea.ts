/**
 * «Cómo va» de la revisión a partir de los hitos de la rifa (`rifa.linea`). Los pasos del operador (Radicada,
 * Autorizada) salen solo si la rifa va por ese camino; si no, la aprueba Clover.
 */
import { formatearFecha, formatearHora, type HitoRevision, type Rifa } from '@clover/datos-rifadores';

/** En qué va la rifa. */
export type VistaRevision = 'en-revision' | 'observaciones' | 'corregida' | 'radicada' | 'autorizada' | 'en-venta' | 'cerrada';

const VISTAS: readonly VistaRevision[] = ['en-revision', 'observaciones', 'corregida', 'radicada', 'autorizada', 'en-venta'];

export interface PasoLinea {
  titulo: string;
  tipo: 'hecho' | 'actual' | 'observacion' | 'pendiente';
  detalles: string[];
  /** El paso trae la resolución del operador. */
  resolucion?: boolean;
}

const esCorreccion = (h: HitoRevision, i: number) => i > 0 && h.estado === 'En revisión';

/** La vista que pide la variante (`?estado=`) o la del estado real de la rifa. */
export function vistaDe(rifa: Rifa, variante = ''): VistaRevision {
  if (variante === 'aprobada') return 'autorizada';
  const pedida = VISTAS.find((v) => v === variante);
  if (pedida) return pedida;
  switch (rifa.estado) {
    case 'Borrador':
    case 'En revisión':
      return rifa.linea.some(esCorreccion) ? 'corregida' : 'en-revision';
    case 'Con observaciones':
      return 'observaciones';
    case 'Radicada':
      return 'radicada';
    case 'Autorizada':
    case 'Aprobada':
      return 'autorizada';
    case 'Rechazada':
    case 'Cancelada':
      return 'cerrada';
    default:
      return 'en-venta';
  }
}

export function construirLinea(rifa: Rifa, vista: VistaRevision): PasoLinea[] {
  const { linea } = rifa;
  const fecha = (f: (h: HitoRevision, i: number) => boolean): string | undefined => {
    const h = linea.find(f);
    return h ? formatearFecha(h.fecha) : undefined;
  };
  const enviada = fecha((_, i) => i === 0) ?? formatearFecha(rifa.enviada ?? rifa.creada);
  const obs = linea.find((h) => h.estado === 'Con observaciones');
  const observada = obs ? formatearFecha(obs.fecha) : enviada;
  const corregida = fecha(esCorreccion) ?? observada;
  const radicada = fecha((h) => h.estado === 'Radicada');
  const autorizada = fecha((h) => h.estado === 'Autorizada' || h.estado === 'Aprobada');
  const enVenta = fecha((h) => h.estado === 'En venta');
  // A-01: el cierre lo da la rifa; aquí no se calcula.
  const hasta = rifa.cierreVentas ? `, hasta el ${formatearFecha(rifa.cierreVentas)} a las ${formatearHora(rifa.cierreVentas)}` : '';

  const pasos: PasoLinea[] = [{ titulo: 'Enviada', tipo: 'hecho', detalles: [enviada] }];
  const aprobada: PasoLinea = { titulo: 'Aprobada por Clover', tipo: 'pendiente', detalles: [] };
  const venta: PasoLinea = { titulo: 'En venta', tipo: 'pendiente', detalles: [] };

  if (vista === 'cerrada') {
    const fin = linea.find((h) => h.estado === rifa.estado);
    return [...pasos, { titulo: rifa.estado === 'Cancelada' ? 'Cancelada' : 'No aprobada', tipo: 'observacion', detalles: [...(fin ? [formatearFecha(fin.fecha)] : []), ...(fin?.nota ? [fin.nota] : [])] }];
  }
  if (vista === 'en-revision')
    return [
      ...pasos,
      { titulo: 'En revisión', tipo: 'actual', detalles: [`Desde el ${enviada}`] },
      { ...aprobada, detalles: ['Cuando la aprobemos, la publicas'] },
      { ...venta, detalles: [`Cuando la publiques${hasta}`] },
    ];
  if (vista === 'observaciones')
    return [
      ...pasos,
      { titulo: 'En revisión', tipo: 'hecho', detalles: [enviada] },
      { titulo: 'Con observaciones', tipo: 'observacion', detalles: [observada, 'Corrige lo que te pedimos para seguir'] },
      aprobada,
      venta,
    ];

  if (obs) pasos.push({ titulo: 'Con observaciones', tipo: 'hecho', detalles: [`Resuelta el ${corregida}`, ...(obs.nota ? [obs.nota] : [])] });
  if (vista === 'corregida') return [...pasos, { titulo: 'Corregida', tipo: 'actual', detalles: [corregida, 'La estamos revisando otra vez'] }, aprobada, venta];

  const conOperador = vista === 'radicada' || !!rifa.autorizacion;
  pasos.push({ titulo: 'En revisión', tipo: 'hecho', detalles: [`Terminó el ${(conOperador ? radicada : autorizada) ?? corregida}`] });
  if (vista === 'radicada')
    return [
      ...pasos,
      { titulo: 'Presentada ante el operador', tipo: 'actual', detalles: [radicada ? `Desde el ${radicada}` : 'Esperamos su respuesta'] },
      { titulo: 'Autorizada', tipo: 'pendiente', detalles: ['Recibes el número de autorización'] },
      venta,
    ];
  if (conOperador)
    pasos.push(
      { titulo: 'Presentada ante el operador', tipo: 'hecho', detalles: radicada ? [radicada] : [] },
      { titulo: 'Autorizada', tipo: 'hecho', detalles: [[autorizada, rifa.autorizacion].filter(Boolean).join(' · ')], resolucion: true },
    );
  else pasos.push({ titulo: 'Aprobada por Clover', tipo: 'hecho', detalles: autorizada ? [autorizada] : [] });
  pasos.push(
    vista === 'en-venta'
      ? { titulo: 'En venta', tipo: 'actual', detalles: [...(enVenta ? [enVenta] : []), 'Tu rifa está publicada y vendiendo'] }
      : { titulo: 'En venta', tipo: 'actual', detalles: [`Cuando la publiques${hasta}`] },
  );
  return pasos;
}
