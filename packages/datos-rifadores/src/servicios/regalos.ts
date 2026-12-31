/**
 * Regalos a quienes ya compraron: rondas de una rifa, quiénes ganaron, la prueba de entrega y cómo se eligió.
 * Quien rifa solo ve alias. El dinero como regalo existe en el contrato, pero está apagado (`disponible: false`).
 */
import type { FechaISO, InstanteISO, Pesos } from '../tipos';

export type TipoRegalo = 'bono' | 'producto' | 'dinero';
export type EstadoRonda = 'programado' | 'cerrado' | 'solicitado' | 'entregando' | 'cumplido' | 'cancelado';
export type EstadoGanadorRegalo = 'por_datos' | 'por_entregar' | 'enviado' | 'cumplido' | 'vencido' | 'atrasado' | 'en_revision';

export interface ChequeoPrueba {
  codigo: string;
  texto: string;
  cumplido: boolean;
}

export interface PruebaRegalo {
  archivoRef: string;
  subida: InstanteISO;
  coincide: boolean;
  chequeos: ChequeoPrueba[];
  /** Por qué la mira una persona, si es el caso. */
  motivo?: string;
}

/** Quien ganó dice que no le llegó. */
export interface ReclamoRegalo {
  motivo: string;
  detalle?: string;
  cuando: InstanteISO;
  /** Mandó un pantallazo. */
  conArchivo: boolean;
  respuesta?: string;
}

export interface GanadorRegalo {
  id: string;
  alias: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  puesto: number;
  /** Entró porque otra persona no dejó sus datos. */
  suplente: boolean;
  estado: EstadoGanadorRegalo;
  elegido: InstanteISO;
  /** Veces que se le recordó dejar sus datos. */
  avisos: number;
  datosHasta?: InstanteISO;
  entregarHasta?: InstanteISO;
  enviado?: InstanteISO;
  /** Plazo para arreglarlo cuando dice que no le llegó. */
  arreglarHasta?: InstanteISO;
  aTiempo?: boolean;
  cerrado?: InstanteISO;
  /** Lo que escribió al confirmar. */
  agradecimiento?: string;
  pruebas: PruebaRegalo[];
  reclamo?: ReclamoRegalo;
  /** Lo que resolvió una persona de Clover. */
  decision?: string;
  puede: { verDatos: boolean; subirPrueba: boolean; responder: boolean };
}

export interface RondaRegalo {
  codigo: string;
  nombre: string;
  tipo: TipoRegalo;
  /** «2 bonos de $ 100.000». */
  que: string;
  descripcion?: string;
  valor: Pesos;
  cantidad: number;
  total: Pesos;
  bonoVence?: FechaISO;
  estado: EstadoRonda;
  estadoTexto: string;
  /** Cuándo se programó. La API todavía no lo dice. */
  programado?: InstanteISO;
  elegirEn: InstanteISO;
  listaCerrada?: InstanteISO;
  /** Personas en la lista; `null` si aún no se sabe. */
  participan: number | null;
  elegidos?: InstanteISO;
  cerrado?: InstanteISO;
  /** Ya hay lista sellada: cualquiera puede revisar cómo se eligió. */
  conPrueba: boolean;
}

export interface DetalleRegalo extends RondaRegalo {
  puede: { cambiarFecha: boolean; elegirAhora: boolean; cancelar: boolean };
  ganadores: GanadorRegalo[];
}

export interface RegalosDeRifa {
  rifaId: string;
  usadas: number;
  maximo: number;
  ganadoresMaximo: number;
  valorMinimo: Pesos;
  participan: number;
  /** Cierre de ventas: la elección va antes. */
  antesDe?: InstanteISO;
  puedeCrear: boolean;
  /** Por qué no se puede crear otro. `REGALO_ATRASADO`: hay uno sin entregar. */
  impedimento?: { codigo: string; mensaje: string };
  tipos: { tipo: TipoRegalo; disponible: boolean; nota?: string }[];
  /** «Me comprometo a entregarlo en 3 días…» */
  compromiso: string;
  rondas: RondaRegalo[];
}

export interface NuevoRegalo {
  tipo: TipoRegalo;
  nombre?: string;
  /** La tienda del bono o el producto. */
  descripcion: string;
  valor: Pesos;
  cantidad: number;
  fotoRef?: string;
  /** Sin fecha: se elige al confirmar. */
  elegirEn?: InstanteISO;
  acepta: boolean;
  /** Una por intento: repetir el envío no crea dos regalos. */
  clave: string;
}

/** Adónde entregarle, sin su nombre ni su documento. */
export interface DatosEntregaRegalo {
  alias: string;
  que: string;
  filas: { etiqueta: string; valor: string }[];
  /** Lo que se copia: el correo o la dirección. */
  copiar?: string;
  nota: string;
}

/** Lo que el sistema leyó en la prueba, antes de guardarla. */
export interface LecturaPrueba {
  coincide: boolean;
  /** Falta en una foto del producto. */
  valor?: Pesos;
  fecha?: InstanteISO;
  destino?: string;
  chequeos: ChequeoPrueba[];
}

/** Cómo se eligió, para que cualquiera repita la cuenta. */
export interface PruebaEleccion {
  codigo: string;
  participaron: number;
  listaSellada?: InstanteISO;
  numeroAlAzar?: InstanteISO;
  puestos: number[];
  huella?: string;
  /** El servidor repitió la cuenta y dio lo mismo. `null`: todavía no se puede repetir. */
  daLoMismo: boolean | null;
}

export interface ServiciosRegalos {
  obtenerRegalos(rifaId: string): Promise<RegalosDeRifa>;
  obtenerRegalo(codigo: string): Promise<DetalleRegalo>;
  crearRegalo(rifaId: string, regalo: NuevoRegalo): Promise<DetalleRegalo>;
  cambiarFechaRegalo(codigo: string, elegirEn: InstanteISO): Promise<DetalleRegalo>;
  elegirRegaloAhora(codigo: string): Promise<DetalleRegalo>;
  cancelarRegalo(codigo: string): Promise<DetalleRegalo>;
  /** Queda en la bitácora que los abriste. */
  datosGanadorRegalo(codigo: string, ganadorId: string): Promise<DatosEntregaRegalo>;
  leerPruebaRegalo(codigo: string, ganadorId: string, archivoRef: string): Promise<LecturaPrueba>;
  guardarPruebaRegalo(codigo: string, ganadorId: string, prueba: { archivoRef: string; mostrarEnCanal: boolean }): Promise<DetalleRegalo>;
  responderReclamoRegalo(codigo: string, ganadorId: string, texto: string): Promise<DetalleRegalo>;
  pruebaEleccionRegalo(codigo: string): Promise<PruebaEleccion>;
  /** La lista sellada, tal cual (JSON): su SHA-256 es la huella publicada. */
  listaSelladaRegalo(codigo: string): Promise<Blob>;
  /** El archivo de la prueba que subiste, o el pantallazo del reclamo. `null` en el ejemplo. */
  archivoRegalo(codigo: string, ganadorId: string, que: 'prueba' | 'reclamo'): Promise<Blob | null>;
}

/** Errores del formulario, con los mismos textos del servidor. */
export interface ErroresRegalo {
  descripcion?: string;
  valor?: string;
  cantidad?: string;
  elegirEn?: string;
}

/** `ahora` y `elegirEn` con zona `-05:00`: se comparan como texto. */
export function validarRegalo(
  r: Pick<NuevoRegalo, 'tipo' | 'descripcion' | 'valor' | 'cantidad' | 'elegirEn'> & { enFecha: boolean },
  de: Pick<RegalosDeRifa, 'valorMinimo' | 'ganadoresMaximo' | 'antesDe'>,
  ahora: InstanteISO,
  pesos: (v: number) => string,
  fecha: (i: InstanteISO) => string,
): ErroresRegalo {
  const e: ErroresRegalo = {};
  if (r.tipo !== 'dinero' && r.descripcion.trim().length < 3) e.descripcion = r.tipo === 'bono' ? 'Escribe en qué tienda se usa el bono.' : 'Escribe qué producto es.';
  if (r.valor < de.valorMinimo) e.valor = `El mínimo es ${pesos(de.valorMinimo)} por persona.`;
  if (r.cantidad < 1 || r.cantidad > de.ganadoresMaximo) e.cantidad = `Pueden ser de 1 a ${de.ganadoresMaximo} ganadores por ronda.`;
  if (r.enFecha) {
    if (!r.elegirEn) e.elegirEn = 'Elige la fecha y la hora, o «Ahora mismo».';
    else if (Date.parse(r.elegirEn) < Date.parse(ahora) + 5 * 60_000) e.elegirEn = 'Elige una hora por lo menos 5 minutos después de ahora.';
    else if (de.antesDe && Date.parse(r.elegirEn) > Date.parse(de.antesDe)) e.elegirEn = `Elige una fecha antes del ${fecha(de.antesDe)}.`;
  }
  return e;
}
