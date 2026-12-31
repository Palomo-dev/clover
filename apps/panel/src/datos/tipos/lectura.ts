/**
 * A6 · Lo que Clover lee solo en las páginas de las loterías, las dudas que decide una persona y el cambio de fecha
 * cuando la lotería juega otro día. Solo llega del servidor.
 */
import type { Aprobacion, Fecha, FechaHora, IdRifa, Resultado } from "./comun";
import type { CapturaFuente } from "./operacion";
import type { ArchivoSubido } from "./servidor";

type R<T = undefined> = Promise<Resultado<T>>;

export type DudaSorteo = "no_coinciden" | "una_fuente" | "sin_lectura" | "otro_dia" | "por_confirmar";

/** Una de las dos páginas que Clover mira. */
export interface FuenteLeida {
  fuente: 1 | 2;
  nombre: string;
  /** La que abre una persona. */
  pagina?: string;
  /** false: falta el permiso por escrito o no hay cómo leerla. */
  leeSola: boolean;
  ultimoIntento?: FechaHora;
  falla?: string;
}

/** Un número posible y con qué boleto ganaría. `fuente` 3: el que escribió una persona. */
export interface OpcionResultado {
  fuente: number;
  numero: string;
  serie: string;
  boleto: string;
  /** Sin titular: ese número no se vendió. */
  titular?: string;
}

export interface LecturaSorteo {
  duda?: DudaSorteo;
  titulo?: string;
  decidirAntes?: FechaHora;
  /** El día en que jugó la lotería, si no es el de la rifa. */
  jugoEl?: Fecha;
  fuentes: FuenteLeida[];
  opciones: OpcionResultado[];
  /** Lo que escribió una persona, con su evidencia: es lo que revisa quien confirma. */
  escrita?: Omit<CapturaFuente, "fuente">;
  /** Quién puede decidir ahora: ni aprobó la rifa ni escribió el resultado. */
  puedenDecidir: string[];
  aprobaron: string[];
  /** Quien mira ya escribió el resultado: lo confirma otra persona. */
  loEscribiste: boolean;
  puede: boolean;
  razon?: string;
}

export interface PropuestaFecha {
  antes: FechaHora;
  /** Sin fecha: no se sabe qué hace esa lotería en festivo. */
  despues?: FechaHora;
  festivo?: string;
  numeroSorteo?: string;
  loAnuncia: boolean;
  pagina?: string;
  /** El último festivo que ya pasó con esa lotería. */
  casoAnterior?: { tocaba: Fecha; jugo: Fecha; numeroSorteo?: string; lectura: string };
  motivo?: string;
}

export interface CambioFecha {
  antes: FechaHora;
  despues?: FechaHora;
  motivo: string;
  enlace?: string;
  acto?: string;
  hechoPor?: string;
  hechoEn: FechaHora;
  avisos?: { avisados: number; terminado: boolean };
}

/** Un cambio que ya pidió una persona y espera a otra. */
export interface CambioPedido {
  codigo: string;
  antes: FechaHora;
  despues: FechaHora;
  motivo: string;
  enlace?: string;
  acto?: string;
  primera: Aprobacion;
  puedesFirmar: boolean;
  puedesRechazar: boolean;
  razon?: string;
}

export interface FechaSorteo {
  vigente?: FechaHora;
  cierre?: FechaHora;
  /** Con autorización, el cambio lleva acto y dos firmas. */
  conAutorizacion: boolean;
  propuesta?: PropuestaFecha;
  pedido?: CambioPedido;
  puede: boolean;
  razon?: string;
  compradores: number;
  /** Los días en que juega la lotería. Otro día se puede, con advertencia. */
  diasDeJuego: Fecha[];
  cambios: CambioFecha[];
}

/** Cómo va la fecha de una rifa en la lista de Próximos. */
export type CambioEnLista = "por_decidir" | "espera_firma" | "cambiada";

/** Lo que escribió una persona, tal como lo vio en la página. */
export interface ResultadoEscrito {
  fuente: string;
  numero: string;
  serie: string;
  numeroSorteo?: string;
  fechaSorteo?: Fecha;
  enlace?: string;
  evidencia?: ArchivoSubido;
}

export interface DecisionSorteo {
  /** El número de una de las lecturas. */
  fuente?: 1 | 2 | 3;
  escrito?: ResultadoEscrito;
  revise: boolean;
  /** La rifa pasa al día en que jugó la lotería. */
  pasarFecha: boolean;
  motivo?: string;
  enlace?: string;
}

export interface EntradaCambioFecha {
  fecha: Fecha;
  motivo: string;
  enlace?: string;
  acto?: string;
}

/** La página como estaba cuando Clover la leyó. */
export interface CopiaGuardada {
  fuente: string;
  url: string;
  leida: FechaHora;
  resultado: string;
  huella: string;
  pagina: string;
}

export interface RepositorioLectura {
  decidirSorteo(token: string, id: IdRifa, decision: DecisionSorteo): R;
  /** Pregunta ahora mismo a las páginas de la lotería. */
  volverALeer(token: string, id: IdRifa): R;
  /** «No es este sorteo». */
  descartarLectura(token: string, id: IdRifa): R;
  copiaGuardada(token: string, lectura: string): R<CopiaGuardada>;
  /** Verificada por Clover: cambia y avisa. Con autorización: queda pedido y lo firma otra persona. */
  cambiarFechaSorteo(token: string, id: IdRifa, entrada: EntradaCambioFecha, conAutorizacion: boolean): R;
  /** «La fecha está bien»: no se vuelve a proponer. */
  fechaEstaBien(token: string, id: IdRifa): R;
}
