/**
 * «Tu control»: límites de gasto, pausa y autoexclusión.
 *
 * Toda cuenta empieza sin límites. Los montos van en la moneda del país de la cuenta (`moneda`) y los valores rápidos y la
 * línea de ayuda también son de ese país: las pantallas muestran lo que llega, sin escribir «$» ni «106» a mano.
 */
import type { ArchivoDescargado, FechaISO, Id } from './tipos';

export type PeriodoLimite = 'dia' | 'semana' | 'mes';
export type PlazoAutoexclusion = '6_meses' | '1_ano' | 'sin_fecha';

/** Subir o quitar un límite, en espera. */
export interface CambioLimite {
  /** true: pidió quitarlo. */
  quitar: boolean;
  /** Lo que pidió; vacío si lo quiere quitar. */
  valor?: number;
  confirmarDesde: FechaISO;
  confirmarHasta: FechaISO;
  sePuedeConfirmar: boolean;
}

export interface LimiteGasto {
  periodo: PeriodoLimite;
  moneda: string;
  valor: number;
  /** Pagado más lo que está en reserva. */
  lleva: number;
  enReserva: number;
  queda: number;
  porcentaje: number;
  renuevaEn: FechaISO;
  desde: FechaISO;
  /** Hasta entonces se puede bajar, pero no subir ni quitar. */
  obligatorioHasta?: FechaISO;
  cambio?: CambioLimite;
}

export interface RegresoPedido {
  confirmarDesde: FechaISO;
  confirmarHasta: FechaISO;
  sePuedeConfirmar: boolean;
  periodo: PeriodoLimite;
  limite: number;
  moneda: string;
}

export interface Autoexclusion {
  codigo: string;
  plazo: PlazoAutoexclusion;
  desde: FechaISO;
  /** Vacío: sin fecha. */
  hasta?: FechaISO;
  diasRestantes?: number;
  /** Se cumplió el plazo. Sigue activa hasta que la persona pida volver. */
  cumplida: boolean;
  puedePedirVolver: boolean;
  volverDesde: FechaISO;
  regreso?: RegresoPedido;
}

export interface OpcionPausa {
  horas: number;
  nombre: string;
  hasta: FechaISO;
}

export interface OpcionPlazo {
  plazo: PlazoAutoexclusion;
  nombre: string;
  hasta?: FechaISO;
  minimoHasta: FechaISO;
  texto: string;
}

export interface OpcionesControl {
  botones: Record<PeriodoLimite, number[]>;
  botonesVolver: number[];
  pausas: OpcionPausa[];
  plazos: OpcionPlazo[];
  esperaSubirDias: number;
  confirmarDias: number;
  esperaVolverDias: number;
  limiteVolverMeses: number;
}

export interface TuControl {
  estado: 'libre' | 'pausa' | 'autoexclusion';
  /** La del país de la cuenta. */
  moneda: string;
  gastado: Record<PeriodoLimite, number>;
  /** Lo de los últimos 30 días. */
  ultimoMes: number;
  enReserva: number;
  mes: { boletos: number; rifas: number };
  /** Vacío: no tiene. De más corto a más largo. */
  limites: LimiteGasto[];
  /** Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta. */
  faltaEnEstaMoneda: boolean;
  pausa?: { desde: FechaISO; hasta: FechaISO };
  autoexclusion?: Autoexclusion;
  opciones: OpcionesControl;
  /** Gasta más de cierta cifra y no tiene límite: se le pregunta una vez al mes. */
  preguntarLimite?: { gastado: number };
  /** «106», «988», «113, opción 5». */
  lineaAyuda: string;
  /** Boletos que siguen en juego. */
  porSortear: number;
}

export interface LimitePuesto extends TuControl {
  resultado: 'puesto' | 'bajado' | 'en_espera';
  /** Los más cortos que quedaban por encima y bajaron con él. */
  tambienBajaron: PeriodoLimite[];
}

export interface CompraDelMes {
  rifaId: Id;
  rifa: string;
  compradaEn: FechaISO;
  numeros: string[];
  boletoId: Id;
  valor: number;
  devuelto: number;
}

export interface ActividadGasto {
  /** «2026-12» */
  mes: string;
  moneda: string;
  gastado: number;
  /** Los seis últimos, del más viejo al de hoy. */
  meses: { mes: string; gastado: number }[];
  compras: CompraDelMes[];
  siempre: { gastado: number; devuelto: number; premios: number; boletos: number };
}

export interface CodigoControl {
  /** Tapado: «la***@ejemplo.com». */
  destino: string;
  cifras: number;
  venceEn: FechaISO;
  reenviarEnSegundos: number;
}

/** Desde dónde se pidió: queda en el registro. */
export type OrigenControl = 'app' | 'web' | 'asistente';

export interface MetodosControl {
  control(): Promise<TuControl>;
  /** Un mes («2026-12»); sin él, el de hoy. */
  actividadGasto(mes?: string): Promise<ActividadGasto>;
  /** Poner o bajar rige de una vez; subir queda en espera. */
  ponerLimite(periodo: PeriodoLimite, valor: number): Promise<LimitePuesto>;
  /** Queda en espera. */
  quitarLimite(periodo: PeriodoLimite): Promise<TuControl>;
  confirmarCambioLimite(periodo: PeriodoLimite): Promise<TuControl>;
  cancelarCambioLimite(periodo: PeriodoLimite): Promise<TuControl>;
  /** «¿Quieres ponerte un límite?» ya se mostró: no se repite este mes. */
  preguntaLimiteVista(): Promise<void>;
  /** Si ya está en pausa, la alarga. */
  tomarPausa(horas: number, origen?: OrigenControl): Promise<TuControl>;
  pedirCodigoAutoexclusion(plazo: PlazoAutoexclusion): Promise<CodigoControl>;
  autoexcluirse(plazo: PlazoAutoexclusion, codigo: string, origen?: OrigenControl): Promise<TuControl>;
  pedirCodigoRegreso(): Promise<CodigoControl>;
  pedirRegreso(p: { periodo: PeriodoLimite; limite: number; codigo: string }): Promise<TuControl>;
  /** Mejor sigo sin comprar. */
  cancelarRegreso(): Promise<TuControl>;
  confirmarRegreso(): Promise<TuControl>;
  constanciaAutoexclusion(): Promise<ArchivoDescargado>;
}
