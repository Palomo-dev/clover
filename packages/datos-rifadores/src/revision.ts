/**
 * «Cómo va» de la revisión a partir de los hitos de la rifa (`rifa.linea`). Los pasos del operador (Radicada,
 * Autorizada) salen solo si la rifa va por ese camino; si no, la aprueba Clover.
 */
import { conArticulo, deEse, enMayuscula, esFemenino, nombreCorto, unir } from './combo';
import { formatearFecha, formatearHora } from './formato';
import { quienAutoriza } from './lugar';
import { loteria as datosLoteria } from './sorteo';
import type { HitoRevision, PlanPremios, PremioCombo, Rifa, TipoPruebaPremio } from './tipos';

/** En qué va la rifa. */
export type VistaRevision = 'en-revision' | 'observaciones' | 'corregida' | 'radicada' | 'autorizada' | 'en-venta' | 'cerrada';

const VISTAS: readonly VistaRevision[] = ['en-revision', 'observaciones', 'corregida', 'radicada', 'autorizada', 'en-venta'];

export interface PasoRevision {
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

export function construirLinea(rifa: Rifa, vista: VistaRevision): PasoRevision[] {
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

  const pasos: PasoRevision[] = [{ titulo: 'Enviada', tipo: 'hecho', detalles: [enviada] }];
  const aprobada: PasoRevision = { titulo: 'Aprobada por Clover', tipo: 'pendiente', detalles: [] };
  const venta: PasoRevision = { titulo: 'En venta', tipo: 'pendiente', detalles: [] };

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

const PAPELES: [RegExp, TipoPruebaPremio, string][] = [
  [/aval[uú]o/i, 'avaluo', 'avalúo'],
  [/tradici[oó]n|hipoteca|embargo/i, 'tradicion', 'certificado de tradición'],
  [/paz y salvo/i, 'paz_y_salvo', 'paz y salvo'],
  [/chasis/i, 'serial', 'número de chasis'],
  [/serial|imei/i, 'serial', 'serial'],
  [/factura/i, 'factura', 'factura'],
];
/** Qué papel hay que corregir, por lo que escribió el equipo. */
export function papelObservado(p: Pick<PremioCombo, 'observacion' | 'pruebas'>): { tipo: TipoPruebaPremio; nombre: string } | null {
  const x = PAPELES.find(([patron, tipo]) => patron.test(p.observacion ?? '') && p.pruebas.some((y) => y.tipo === tipo));
  return x ? { tipo: x[1], nombre: x[2] } : null;
}
/** «Subir otro avalúo», «Corregir el chasis». */
export const textoCorregir = (p: PremioCombo) => {
  const papel = papelObservado(p);
  if (!papel) return `Corregir ${conArticulo(p)}`;
  return papel.tipo === 'factura' ? 'Subir otra factura' : papel.tipo === 'serial' ? `Corregir el ${papel.nombre}` : `Subir otro ${papel.nombre}`;
};


/** Lo que escribió el equipo al devolver la rifa y cuándo. */
export function textoObservacion(rifa: Rifa): { texto: string; fecha: string | null } {
  const obs = [...rifa.linea].reverse().find((h) => h.estado === 'Con observaciones');
  const nota = obs?.nota?.trim().replace(/\.$/, '');
  // El consejo del PDF solo sirve para la factura; en las demás manda lo que escribió el equipo.
  const observada = rifa.evidencias.find((e) => e.estado === 'Por corregir')?.id ?? 'factura';
  const consejo = observada === 'factura' ? 'Sube el PDF original que te dio el vendedor, completo y legible.' : '';
  return { texto: [nota ? `${nota}.` : '', consejo].filter(Boolean).join(' '), fecha: obs ? formatearFecha(obs.fecha) : null };
}

export const devueltos = (plan: PlanPremios) => plan.premios.filter((p) => p.estado === 'devuelto');
export const aprobados = (plan: PlanPremios) => plan.premios.filter((p) => p.estado === 'aprobado');

/** «Lo que falta para publicar»: los premios aprobados, el que se corrige y lo que sigue. */
export function lineaCombo(rifa: Rifa, plan: PlanPremios): PasoRevision[] {
  const { fecha } = textoObservacion(rifa);
  const bien = aprobados(plan);
  const juega = rifa.tipoSorteo === 'aleatorio' ? null : datosLoteria(rifa.loteria).nombre;
  const verificada = rifa.nivelGarantias === 'verificada';
  return [
    ...(bien.length
      ? [{ titulo: `${enMayuscula(unir(bien.map(nombreCorto)))} ${bien.length > 1 ? (bien.every(esFemenino) ? 'aprobadas' : 'aprobados') : bien.every(esFemenino) ? 'aprobada' : 'aprobado'}`, tipo: 'hecho' as const, detalles: fecha ? [fecha] : [] }]
      : []),
    ...devueltos(plan).map((p, i) => {
      const papel = papelObservado(p);
      return { titulo: papel ? `Corriges ${papel.tipo === 'factura' ? 'la' : 'el'} ${papel.nombre} ${deEse(p)}` : `Corriges ${conArticulo(p)}`, tipo: i === 0 ? ('actual' as const) : ('pendiente' as const), detalles: ['Lo volvemos a revisar'] };
    }),
    { titulo: verificada ? 'Clover la aprueba' : 'Se activa la póliza', tipo: 'pendiente', detalles: [verificada ? `Con los ${plan.premios.length} premios revisados` : `Cubre los ${plan.premios.length} premios`] },
    verificada
      ? { titulo: 'Firmas el respaldo y la publicas', tipo: 'pendiente', detalles: [`Clover responde por los ${plan.premios.length} premios`] }
      : { titulo: 'La autoridad la aprueba', tipo: 'pendiente', detalles: [`${enMayuscula(quienAutoriza(rifa.lugar))}${juega ? ` · con la ${juega}` : ''}`] },
  ];
}

