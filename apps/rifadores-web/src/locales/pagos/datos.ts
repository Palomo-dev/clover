/**
 * La plata de todas tus rifas. Las sumas son las del extracto (`GET /rifador/extracto`), con los nombres del PDF y del
 * Excel. En qué va cada rifa sale de la lista de rifas, el historial y la liquidación de cada una que ya sorteó.
 */
import { formatearFecha, formatearPesos, resumenExtracto, type Extracto, type CuentaBancaria, type Liquidacion, type RepositorioRifadores, type Rifa, type RifaPasada } from '@clover/datos-rifadores';
import { faseReal } from '@/locales/f6/liquidacion';

export interface FilaPago {
  rifaId: string;
  titulo: string;
  categoria?: string;
  /** Las fotos del premio, la portada de primera. */
  fotosRef?: readonly string[];
  situacion: string;
  ventas: number;
  va: string;
  detalle: string;
  falla?: boolean;
  /** Las ventas siguen guardadas en Clover. */
  guardada: boolean;
  transferido?: { valor: number; fecha?: string };
  boton: { texto: string; href: string; principal?: boolean };
}

export interface DatosPagos {
  filas: FilaPago[];
  /** Los últimos 12 meses. */
  extracto: Extracto;
  cuenta?: CuentaBancaria;
  /** Hasta cuánto sale sin que lo aprueben dos personas. */
  tope: number;
  /** Días hábiles para revisar el acta y para transferir, si el servidor los dice. */
  revisionDias?: number;
  pagoDias?: number;
  hoy: string;
}

const SIN_VENTAS: readonly Rifa['estado'][] = ['Borrador', 'En revisión', 'Con observaciones', 'Radicada', 'Aprobada', 'Autorizada', 'Rechazada', 'Cancelada'];

type Base = Pick<Rifa, 'id' | 'titulo' | 'estado' | 'fechaSorteo'> & { ventas: number; categoria?: string; fotosRef?: readonly string[]; horaSorteo?: string; cierre?: string };

/** `null`: esa rifa no tiene plata que mostrar. */
export function filaDePago(r: Base, liq: Liquidacion | null, hoy: string, pagoDias?: number): FilaPago | null {
  if (SIN_VENTAS.includes(r.estado)) return null;
  const base = `/rifas/${encodeURIComponent(r.id)}`;
  const comun = { rifaId: r.id, titulo: r.titulo, ...(r.categoria ? { categoria: r.categoria } : {}), ...(r.fotosRef ? { fotosRef: r.fotosRef } : {}), ventas: liq?.ventas ?? r.ventas };
  const ver = { texto: 'Ver', href: base };
  if (r.estado === 'En venta') return { ...comun, situacion: 'En venta', va: 'Guardada', detalle: `Sigue en venta hasta el ${formatearFecha(r.cierre ?? r.fechaSorteo).slice(0, 5)}`, guardada: true, boton: ver };
  if (r.estado === 'Ganador no vendido')
    return { ...comun, situacion: 'Ganador no vendido', va: 'Guardada', detalle: 'Se sortea de nuevo entre los vendidos', guardada: true, boton: { texto: 'Ver', href: `${base}/sorteo` } };
  if (r.estado === 'Ventas cerradas') {
    const cuando = r.fechaSorteo === hoy ? 'hoy' : `el ${formatearFecha(r.fechaSorteo).slice(0, 5)}`;
    return { ...comun, situacion: `Sortea ${cuando}${r.horaSorteo ? `, ${r.horaSorteo}` : ''}`, va: 'Guardada', detalle: 'Después del sorteo entregas', guardada: true, boton: { texto: 'Ver', href: `${base}/sorteo` } };
  }
  const pago = `${base}/liquidacion`;
  if (!liq && r.estado === 'Premio entregado')
    return { ...comun, situacion: 'Premio entregado', va: 'En revisión', detalle: 'Estamos haciendo tu liquidación', guardada: true, boton: { texto: 'Ver', href: pago } };
  const fase = liq ? faseReal(liq) : r.estado === 'Liquidada' ? 'transferido' : 'espera';
  if (fase === 'devuelto')
    return { ...comun, situacion: 'Premio entregado', va: 'El banco la devolvió', detalle: liq?.devuelto?.motivo ?? 'Revisa los datos de tu cuenta', falla: true, guardada: true, boton: { texto: 'Corregir', href: '/cuenta/banco', principal: true } };
  if (fase === 'transferido') {
    const fecha = liq?.linea.find((l) => l.estado === 'Transferido')?.fecha;
    return {
      ...comun,
      situacion: 'Terminada',
      va: 'Transferida',
      detalle: [liq && formatearPesos(liq.desembolso), fecha && formatearFecha(fecha)].filter(Boolean).join(' · '),
      guardada: false,
      ...(liq ? { transferido: { valor: liq.desembolso, ...(fecha ? { fecha } : {}) } } : {}),
      boton: { texto: 'Ver cuenta', href: pago },
    };
  }
  if (fase === 'espera')
    return { ...comun, situacion: 'Ya sorteó', va: 'Te falta entregar', detalle: liq && !liq.dobleAprobacion ? 'Sale sola cuando se valide el acta' : 'Sale cuando se valide el acta', guardada: true, boton: { texto: 'Entregar', href: `${base}/entrega`, principal: true } };
  const sale = liq?.saleSolo && liq.programadoPara ? `Sale sola el ${formatearFecha(liq.programadoPara.slice(0, 10))}` : '';
  return {
    ...comun,
    situacion: 'Premio entregado',
    va: fase === 'aprobado' ? 'Aprobada' : 'En revisión',
    detalle: fase === 'aprobado' ? (pagoDias ? `Llega en máximo ${pagoDias} días hábiles` : 'Llega en 1 día hábil') : sale || (liq?.dobleAprobacion ? 'La aprueban dos personas' : 'La revisa Clover'),
    guardada: true,
    boton: { texto: 'Ver', href: pago },
  };
}

/** Un año hacia atrás, lo más que cubre el extracto: así entra todo lo que sigue guardado, también en enero. */
export function unAnoAntes(hoy: string): string {
  const d = new Date(`${hoy}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 365);
  return d.toISOString().slice(0, 10);
}

const dePasada = (p: RifaPasada): Base => ({ id: p.id, titulo: p.titulo, estado: p.estado, fechaSorteo: p.fechaSorteo, ventas: p.vendidos * p.precio });

export async function leerPagos(r: RepositorioRifadores, hoy: string): Promise<DatosPagos> {
  const [rifas, historial, rifador, reglas, extracto] = await Promise.all([r.listarRifas(), r.listarHistorial(), r.obtenerRifador(), r.obtenerReglas(), r.obtenerExtracto(unAnoAntes(hoy), hoy)]);
  const vistas = new Set(rifas.map((x) => x.id));
  const todas: Base[] = [
    ...rifas.map((x) => ({
      id: x.id,
      titulo: x.titulo,
      estado: x.estado,
      fechaSorteo: x.fechaSorteo,
      horaSorteo: x.horaSorteo,
      ventas: x.vendidos * x.precio,
      categoria: x.premio.categoria,
      ...(x.premio.fotosRef ? { fotosRef: x.premio.fotosRef } : {}),
      ...(x.cierreVentas ? { cierre: x.cierreVentas.slice(0, 10) } : {}),
    })),
    ...historial.filter((p) => !vistas.has(p.id)).map(dePasada),
  ];
  const filas = await Promise.all(
    todas.map(async (x) => {
      const cerro = !SIN_VENTAS.includes(x.estado) && !['En venta', 'Ventas cerradas', 'Ganador no vendido'].includes(x.estado);
      return filaDePago(x, cerro ? await r.obtenerLiquidacion(x.id) : null, hoy, reglas.pagoDiasHabiles);
    }),
  );
  return { filas: filas.filter((f) => f !== null), extracto, ...(rifador.cuentaBancaria ? { cuenta: rifador.cuentaBancaria } : {}), tope: reglas.umbralDobleAprobacion, ...(reglas.revisionActaDiasHabiles ? { revisionDias: reglas.revisionActaDiasHabiles } : {}), ...(reglas.pagoDiasHabiles ? { pagoDias: reglas.pagoDiasHabiles } : {}), hoy };
}

/** El tablero con una rifa en cada momento (`?estado=varias` y `devuelto`), solo con el ejemplo. */
export function escenaPagos(escena: string, d: DatosPagos): DatosPagos {
  if (escena !== 'varias' && escena !== 'devuelto') return d;
  const liq = (extra: Partial<Liquidacion>): Liquidacion => ({
    rifaId: '',
    ventas: 118_400_000,
    pasarela: 3_433_600,
    derechosAjustados: 0,
    devolucionDerechos: 0,
    comisionAjustada: 0,
    devolucionComision: 0,
    desembolso: 114_966_400,
    adelanto: 0,
    dobleAprobacion: true,
    cuentaTerminaEn: '4321',
    linea: [{ estado: 'Transferido', fecha: '2026-11-18' }],
    ...extra,
  });
  const honda = filaDePago({ id: 'RF-00151', titulo: 'Moto Honda CB 190R', estado: 'Ventas cerradas', fechaSorteo: d.hoy, horaSorteo: '23:00', ventas: 27_900_000, categoria: 'Motos' }, null, d.hoy);
  const iphone = filaDePago(
    { id: 'RF-00138', titulo: 'iPhone 17', estado: 'Sorteada', fechaSorteo: '2026-11-27', ventas: 12_400_000, categoria: 'Celulares' },
    liq({ ventas: 12_400_000, dobleAprobacion: false, linea: [{ estado: 'Entrega registrada', actual: true }] }),
    d.hoy,
  );
  const carro = filaDePago(
    { id: 'RF-00130', titulo: 'Kia Picanto 2026', estado: 'Premio entregado', fechaSorteo: '2026-11-06', ventas: 118_400_000, categoria: 'Carros' },
    liq(escena === 'devuelto' ? { devuelto: { motivo: 'El número de cuenta no existe' } } : {}),
    d.hoy,
  );
  const [moto] = d.filas;
  const otras = [moto, honda, iphone].filter((f) => !!f);
  const filas = carro ? (escena === 'devuelto' ? [carro, ...otras] : [...otras, carro]) : otras;
  // La escena suma sus propias rifas, con la comisión y la pasarela del ejemplo (8 % y 2,9 %).
  const porRifa = filas.map((f) => ({
    rifaId: f.rifaId,
    titulo: f.titulo,
    vendido: f.ventas,
    transferido: f.transferido?.valor ?? 0,
    guardadas: f.guardada ? f.ventas : 0,
    teQueda: f.guardada ? f.ventas - Math.round(f.ventas * 0.109) : 0,
    estado: f.situacion,
  }));
  return { ...d, filas, extracto: { ...d.extracto, porRifa, resumen: resumenExtracto(porRifa) } };
}
