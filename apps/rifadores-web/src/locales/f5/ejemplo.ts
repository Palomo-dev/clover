/**
 * Borrador de ejemplo del flujo 5: cómo Motos del Valle creó la rifa de la moto (rifa/COMUN.md,
 * «Fechas del flujo de creación»). Las cifras salen de la rifa del repositorio; los nombres y pesos
 * de archivos son los marcadores web de diseno/rweb/f5.md. Solo se usa con el repositorio de ejemplo,
 * mientras no haya un borrador guardado.
 */
import { aplicarPorcentaje, HOY_CREACION, type BorradorRifa, type Evidencia, type ReglasRifa, type Rifa } from '@clover/datos-rifadores';
import { megas, sumarMeses } from './comun';

export type MedioPago = 'PSE' | 'Tarjeta débito o crédito' | 'Nequi' | 'Daviplata';

export interface ArchivoLocal {
  nombre: string;
  /** Bytes; 0 si no se conoce (archivo ya subido en otra sesión). */
  bytes: number;
  /** URL local (`URL.createObjectURL`) para la vista previa. */
  url?: string;
  /** Marcador de las mesas: subida a medias, 0 a 100 (solo el borrador de ejemplo). */
  progreso?: number;
  /** Subida en curso con `repo.subirArchivo`. */
  subiendo?: boolean;
  /** Referencia del archivo subido (`ARC-…`): es lo que se guarda en el borrador. */
  referencia?: string;
  /** La subida fue simulada (fuente de ejemplo): el archivo no salió del equipo. */
  simulado?: boolean;
  /** Identifica una subida en curso aunque la lista cambie de orden. */
  clave?: string;
  duracion?: string;
}

/** Lo que el asistente guarda en el navegador y `BorradorRifa` no trae (vista previa de archivos, medio de pago). */
export interface DatosLocales {
  fotos: ArchivoLocal[];
  video: ArchivoLocal | null;
  evidencias: Partial<Record<Evidencia['id'], ArchivoLocal>>;
  polizaPropia: { archivo: ArchivoLocal | null; aseguradora: string; numero: string; vigencia: string };
  /** La cotización de la aliada ya se eligió (R11). */
  polizaElegida: boolean;
  medio: MedioPago;
}

/** El archivo está subido (o es un marcador terminado del ejemplo) y no tiene error. */
export function archivoListo(a: (ArchivoLocal & { error?: string }) | null | undefined): boolean {
  return !!a && !a.error && !a.subiendo && (a.progreso === undefined || a.progreso >= 100);
}

let claves = 0;
/** Clave única para seguir una subida en curso. */
export function nuevaClave(): string {
  claves += 1;
  return `S${claves}`;
}

/** Horas de guardado de la app en cada paso (diseno/rweb/f5.md §2) y la del pago. */
export const HORAS_EJEMPLO: Record<number, string> = { 1: '10:42', 2: '10:48', 3: '10:51', 4: '10:58', 5: '11:03', 6: '11:05' };
export const HORA_PAGO_EJEMPLO = '11:07';

/** Descripción del premio del ejemplo (rifa/f5.md, R7). */
const DESCRIPCION =
  'Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre de Motos del Valle S.A.S. y garantía de fábrica. La entregamos en nuestra sede de Cali.';

export const EVIDENCIAS_BASE: Evidencia[] = [
  { id: 'factura', nombre: 'Factura de compra', estado: 'Pendiente' },
  { id: 'serial', nombre: 'Serial del premio', estado: 'Pendiente' },
  { id: 'propiedad', nombre: 'Prueba de propiedad', estado: 'Pendiente' },
];

export function nuevoId(): string {
  return `BR-${Date.now().toString(36)}`;
}

export function borradorVacio(): BorradorRifa {
  return { id: nuevoId(), paso: 1, premio: {}, evidencias: EVIDENCIAS_BASE.map((e) => ({ ...e })), actualizado: `${HOY_CREACION}T10:42:00-05:00` };
}

export function localesVacios(): DatosLocales {
  return { fotos: [], video: null, evidencias: {}, polizaPropia: { archivo: null, aseguradora: '', numero: '', vigencia: '' }, polizaElegida: false, medio: 'PSE' };
}

/**
 * Archivos de un borrador guardado (otra sesión o la API): solo se conocen sus referencias, así que
 * se muestran sin vista previa ni peso. Así las fotos, el video, las evidencias y la póliza propia
 * siguen contando y se pueden quitar o cambiar.
 */
export function localesDesdeBorrador(b: BorradorRifa): DatosLocales {
  const l = localesVacios();
  const refs = b.premio.fotosRef ?? [];
  l.fotos = refs.map((referencia, i) => ({ nombre: `Foto ${i + 1}`, bytes: 0, referencia }));
  if (b.premio.videoRef) l.video = { nombre: 'Video del premio', bytes: 0, referencia: b.premio.videoRef };
  for (const e of b.evidencias) {
    if (e.archivo) l.evidencias[e.id] = { nombre: e.archivo, bytes: 0, ...(/^ARC-/.test(e.archivo) ? { referencia: e.archivo } : {}) };
  }
  if (b.poliza?.modo === 'propia') {
    l.polizaPropia = {
      archivo: b.poliza.documentoRef ? { nombre: 'Póliza', bytes: 0, referencia: b.poliza.documentoRef } : null,
      aseguradora: '',
      numero: b.poliza.numero ?? '',
      vigencia: '',
    };
  }
  return l;
}

/**
 * Meses de vigencia mínima de la póliza después del sorteo (supuesto de rifa/f5.md). La API aún no lo publica como
 * parámetro: cuando lo haga, se lee de las reglas. Es el único lugar donde está el número.
 */
export const MESES_VIGENCIA_POLIZA = 4;

/** Vigencia mínima de la póliza: `MESES_VIGENCIA_POLIZA` meses después del sorteo. */
export function vigenciaMinima(fechaSorteo: string): string {
  return sumarMeses(fechaSorteo, MESES_VIGENCIA_POLIZA);
}

/** El borrador lleno de las mesas, a partir de la rifa de la moto del repositorio. */
export function borradorEjemplo(rifa: Rifa, reglas: ReglasRifa): { borrador: BorradorRifa; locales: DatosLocales } {
  const valor = rifa.premio.valor;
  const borrador: BorradorRifa = {
    id: 'BR-00142',
    paso: 1,
    premio: { nombre: rifa.premio.nombre, categoria: rifa.premio.categoria, descripcion: DESCRIPCION, valor, fotos: 5, tieneVideo: true },
    boletos: rifa.boletos,
    precio: rifa.precio,
    loteria: rifa.loteria,
    fechaSorteo: rifa.fechaSorteo,
    // El cierre de ventas lo da la rifa del repositorio (A-01); la app no lo calcula.
    ...(rifa.cierreVentas ? { cierreVentas: rifa.cierreVentas } : {}),
    evidencias: [
      { id: 'factura', nombre: 'Factura de compra', archivo: 'factura-moto.pdf', estado: 'Cargada' },
      { id: 'serial', nombre: 'Serial del premio', archivo: 'chasis.pdf', estado: 'Cargada' },
      { id: 'propiedad', nombre: 'Prueba de propiedad', archivo: 'certificado-inventario.pdf', estado: 'Pendiente' },
    ],
    poliza: { modo: 'aliada', valorAsegurado: valor, costo: aplicarPorcentaje(valor, reglas.porcentajes.poliza.valor), vigente: true },
    actualizado: `${HOY_CREACION}T10:42:00-05:00`,
  };
  const locales: DatosLocales = {
    fotos: Array.from({ length: 5 }, (_, i) => ({ nombre: `foto-${i + 1}.jpg`, bytes: megas(2.1) })),
    video: { nombre: 'video-premio.mp4', bytes: megas(38.5), duracion: '0:42' },
    evidencias: {
      factura: { nombre: 'factura-moto.pdf', bytes: megas(1.2) },
      serial: { nombre: 'chasis.pdf', bytes: megas(2.4) },
      propiedad: { nombre: 'certificado-inventario.pdf', bytes: megas(3.1), progreso: 62 },
    },
    polizaPropia: {
      archivo: { nombre: 'poliza-propia.pdf', bytes: megas(0.9), progreso: 62 },
      aseguradora: 'Aseguradora (marcador)',
      numero: '000000',
      vigencia: vigenciaMinima(rifa.fechaSorteo),
    },
    polizaElegida: true,
    medio: 'PSE',
  };
  return { borrador, locales };
}
