/** Asistente de Clover: conversaciones guardadas, tarjetas de cada respuesta y cambios que solo pasan si se confirman. */
import { formatearPesos } from '../formato';
import type { ArchivoParaSubir, BorradorRifa, InstanteISO } from '../tipos';

export type PasoAsistente = 'premio' | 'numeros' | 'sorteo' | 'evidencias' | 'poliza' | 'resumen';

export interface DatoBloque {
  etiqueta: string;
  valor: string;
  nota?: string;
  /** No se leyó bien o no coincide. */
  revisar?: boolean;
}

/** Lo que acompaña a una respuesta. Lo arma el servidor con los datos de la rifa. Las que traen `accionId` proponen un cambio. */
export type BloqueAsistente =
  | { tipo: 'calculo'; titulo: string; minimo: string; detalle: string; cumple: boolean; estado: string }
  | { tipo: 'pendientes'; listos: number; total: number; filas: { texto: string; listo: boolean; paso: PasoAsistente }[]; pie: string | null }
  | { tipo: 'sugerencia'; accionId: string; texto: string; /** Sin esto, el texto solo se copia. */ cambio: { antes: string; despues: string } | null }
  | { tipo: 'factura'; accionId: string; filas: DatoBloque[]; nota: string; cambios: DatoBloque[] }
  | { tipo: 'guion'; accionId: string; tramos: { tiempo: string; imagen: string; dices: string }[]; resumen: string }
  | { tipo: 'subtitulos'; accionId: string; lineas: { tiempo: string; texto: string; alerta: boolean }[]; observaciones: string[] }
  | { tipo: 'revision'; filas: { regla: string; cumple: boolean; observacion?: string }[]; pie: string }
  | { tipo: 'garantias'; rifaId: string; resumen: string; aviso: string | null; filas: { titulo: string; cumple: boolean; explicacion: string }[] }
  | { tipo: 'pausa'; texto: string };

export interface MensajeAsistente {
  id: string;
  autor: 'yo' | 'asistente' | 'equipo';
  texto: string;
  bloques: BloqueAsistente[];
  sugerencias: string[];
  instante: InstanteISO;
}

export interface CharlaAsistente {
  id: string;
  /** Lo primero que se preguntó. */
  titulo: string;
  actividad: InstanteISO;
}

export interface DetalleCharlaAsistente extends CharlaAsistente {
  mensajes: MensajeAsistente[];
  /** Para pedir los de antes; `null` si ya están todos. */
  antes: number | null;
}

export interface CambioAplicado {
  /** `rifa`: ya quedó guardado. `app`: el contenido se entrega para ponerlo donde va. */
  donde: 'rifa' | 'app';
  aviso: string;
  puedeDeshacer: boolean;
}

export interface ServiciosAsistente {
  crearCharlaAsistente(contexto?: { rifaId?: string; paso?: PasoAsistente }): Promise<CharlaAsistente>;
  listarCharlasAsistente(): Promise<CharlaAsistente[]>;
  obtenerCharlaAsistente(id: string, antes?: number): Promise<DetalleCharlaAsistente>;
  borrarCharlaAsistente(id: string): Promise<void>;
  /** `archivo`: factura en PDF, JPG o PNG; con `proposito: 'video_contenido'`, el video al que se le escriben los subtítulos. Los errores del servidor (número de tarjeta, tope del mes) traen su mensaje. */
  enviarAlAsistente(charlaId: string, texto: string, archivo?: { archivo: ArchivoParaSubir; nombre: string; proposito?: 'evidencia' | 'video_contenido' }): Promise<MensajeAsistente>;
  /** Aplica el cambio propuesto. `ACCION_VENCIDA` a los 15 minutos. */
  confirmarCambioAsistente(accionId: string): Promise<CambioAplicado>;
  descartarCambioAsistente(accionId: string): Promise<void>;
  /** Solo la descripción. `CAMBIO_POSTERIOR` si ya se editó de nuevo. */
  deshacerCambioAsistente(accionId: string): Promise<string>;
  /** «Sí, por hoy no». Devuelve lo que responde el asistente. */
  pausarAsistente(): Promise<string>;
}

/**
 * Lo que falta para enviar la rifa, mirando el borrador: sale sin preguntarle al asistente (al abrir el panel en «crear»).
 * `deEjemplo`: la rifa del ejemplo, que ya trae todo menos las dos pruebas.
 */
export function pendientesDeBorrador(b: BorradorRifa | null, adelanto: number, deEjemplo = false): BloqueAsistente & { tipo: 'pendientes' } {
  const prueba = (id: 'factura' | 'serial' | 'propiedad') => Boolean(b?.evidencias.find((x) => x.id === id && (x.archivo || x.estado !== 'Pendiente')));
  const filas: { texto: string; listo: boolean; paso: PasoAsistente }[] = [
    { texto: 'Fotos y descripción', listo: deEjemplo || Boolean(b?.premio.descripcion), paso: 'premio' },
    { texto: 'Números y precio', listo: deEjemplo || Boolean(b?.boletos && b.precio), paso: 'numeros' },
    { texto: 'Fecha del sorteo', listo: deEjemplo || Boolean(b?.fechaSorteo), paso: 'sorteo' },
    { texto: 'Serial del premio', listo: deEjemplo || prueba('serial'), paso: 'evidencias' },
    { texto: 'Factura del premio', listo: prueba('factura'), paso: 'evidencias' },
    { texto: 'Prueba de propiedad', listo: prueba('propiedad'), paso: 'evidencias' },
  ];
  const pago = adelanto ? `Al final pagas por adelantado ${formatearPesos(adelanto)} en derechos, comisión y póliza.` : 'No pagas nada por adelantado: la comisión se descuenta de lo que vendas.';
  return { tipo: 'pendientes', listos: filas.filter((f) => f.listo).length, total: filas.length, filas, pie: `${pago} Los valores finales los confirma Clover.` };
}

/** «Te faltan 2 cosas. Con eso la puedes enviar.» */
export function frasePendientes({ listos, total }: { listos: number; total: number }): string {
  const n = total - listos;
  return n === 0 ? 'No te falta nada. Ya la puedes enviar.' : n === total ? 'Esto es lo que necesita una rifa para enviarla.' : `Te ${n === 1 ? 'falta 1 cosa' : `faltan ${n} cosas`}. Con eso la puedes enviar.`;
}
