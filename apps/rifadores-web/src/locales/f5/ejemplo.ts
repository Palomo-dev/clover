/**
 * Borrador de ejemplo del flujo 5: cómo Motos del Valle creó la rifa de la moto (rifa/COMUN.md,
 * «Fechas del flujo de creación»). Las cifras salen de la rifa del repositorio; los nombres y pesos
 * de archivos son los marcadores web de diseno/rweb/f5.md. Solo se usa con el repositorio de ejemplo,
 * mientras no haya un borrador guardado.
 */
import { aplicarPorcentaje, HOY_CREACION, type BorradorRifa, type Evidencia, type FacturaLeida, type LecturaSerial, type ReglasRifa, type Rifa } from '@clover/datos-rifadores';
import { megas, sumarMeses } from './comun';

/** Cómo va la lectura opcional de la factura con el asistente. */
export type EstadoLectura = 'ninguna' | 'leyendo' | 'leida' | 'confirmada' | 'no-pudo';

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
  /** Hora en que terminó de subir (`HH:MM`). */
  subida?: string;
  /** No se subió porque no cumple: por qué, en corto («12 MB», «No es foto»). */
  noSirve?: string;
}

/** Lo que el asistente guarda en el navegador y `BorradorRifa` no trae (vista previa de archivos, medio de pago). */
export interface DatosLocales {
  fotos: ArchivoLocal[];
  video: ArchivoLocal | null;
  evidencias: Partial<Record<Evidencia['id'], ArchivoLocal>>;
  /** Chasis (o serial) y motor, tal como se van escribiendo; a la evidencia pasan completos. */
  serial?: { numero: string; motor: string };
  lectura?: EstadoLectura;
  /** Lo que el servidor leyó en la factura recién subida. `null`: se está leyendo o no se pudo. */
  facturaLeida?: FacturaLeida | null;
  /** Lo leído en la foto del serial recién subida: una ayuda para escribirlo. */
  serialLeido?: LecturaSerial;
  polizaPropia: { archivo: ArchivoLocal | null; aseguradora: string; numero: string; vigencia: string };
  /** La cotización de la aliada ya se eligió (R11). */
  polizaElegida: boolean;
  medio: MedioPago;
}

/** El archivo está subido (o es un marcador terminado del ejemplo) y no tiene error. */
export function archivoListo(a: (ArchivoLocal & { error?: string }) | null | undefined): boolean {
  return !!a && !a.error && !a.noSirve && !a.subiendo && (a.progreso === undefined || a.progreso >= 100);
}

let claves = 0;
/** Clave única para seguir una subida en curso. */
export function nuevaClave(): string {
  claves += 1;
  return `S${claves}`;
}

/** Horas de guardado de la app en cada paso (diseno/rweb/f5.md §2) y la del pago. */
export const HORAS_EJEMPLO: Record<number, string> = { 1: '10:42', 2: '10:48', 3: '10:49', 4: '10:51', 5: '10:58', 6: '11:03', 7: '11:05' };
export const HORA_PAGO_EJEMPLO = '11:07';

/** Descripción del premio del ejemplo (rifa/f5.md, R7). */
const DESCRIPCION =
  'Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre de Motos del Valle S.A.S. y garantía de fábrica. La entregamos en nuestra sede de Cali.';

/** Lo que «lee» el asistente en la factura del ejemplo. Con la API se lee de verdad (`leerFactura`). */
export const LECTURA_FACTURA = {
  vendedor: 'Distribuidora de motos (marcador) · NIT 800.000.000-0',
  numero: 'FE-0000',
  fecha: '2026-11-03',
  producto: 'Motocicleta Yamaha MT-03 modelo 2027',
  vin: '00000000000000000',
  motor: '0000000000',
} as const;

export const EVIDENCIAS_BASE: [Evidencia, ...Evidencia[]] = [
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
    if (e.id === 'serial' && e.datos) l.serial = { numero: String(e.datos.vin ?? e.datos.serial ?? e.datos.imei ?? ''), motor: String(e.datos.numero_motor ?? '') };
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
    lugar: { tipo: 'pais', codigos: [], texto: 'Todo el país' },
    loteria: rifa.loteria,
    fechaSorteo: rifa.fechaSorteo,
    // El cierre de ventas lo da la rifa del repositorio (A-01); la app no lo calcula.
    ...(rifa.cierreVentas ? { cierreVentas: rifa.cierreVentas } : {}),
    evidencias: [
      { id: 'factura', nombre: 'Factura de compra', archivo: 'factura-moto.pdf', estado: 'Cargada' },
      { id: 'serial', nombre: 'Serial del premio', archivo: 'chasis.pdf', estado: 'Cargada', datos: { vin: LECTURA_FACTURA.vin, numero_motor: LECTURA_FACTURA.motor } },
      { id: 'propiedad', nombre: 'Prueba de propiedad', archivo: 'certificado-inventario.pdf', estado: 'Cargada' },
    ],
    poliza: { modo: 'aliada', valorAsegurado: valor, costo: aplicarPorcentaje(valor, reglas.porcentajes.poliza.valor), vigente: true },
    actualizado: `${HOY_CREACION}T10:42:00-05:00`,
  };
  const locales: DatosLocales = {
    fotos: Array.from({ length: 5 }, (_, i) => ({ nombre: `foto-${i + 1}.jpg`, bytes: megas(2.1) })),
    video: { nombre: 'video-premio.mp4', bytes: megas(38.5), duracion: '0:42' },
    evidencias: {
      factura: { nombre: 'factura-moto.pdf', bytes: megas(1.2), subida: '10:54' },
      serial: { nombre: 'chasis.pdf', bytes: megas(2.4), subida: '10:56' },
      propiedad: { nombre: 'certificado-inventario.pdf', bytes: megas(3.1), subida: '10:57' },
    },
    serial: { numero: LECTURA_FACTURA.vin, motor: LECTURA_FACTURA.motor },
    lectura: 'leida',
    polizaPropia: {
      archivo: { nombre: 'poliza-propia.pdf', bytes: megas(0.9) },
      aseguradora: 'Aseguradora (marcador)',
      numero: '000000',
      vigencia: vigenciaMinima(rifa.fechaSorteo),
    },
    polizaElegida: true,
    medio: 'PSE',
  };
  return { borrador, locales };
}
