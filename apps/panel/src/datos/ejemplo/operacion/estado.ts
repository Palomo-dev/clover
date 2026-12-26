/**
 * Estado en memoria del grupo «Operación». Cada pantalla guarda aquí sus registros;
 * las acciones los cambian y los conteos de pendientes salen de ellos.
 */
import type { Aleatorio, TransmisionEstado } from "./aleatorio";
import type {
  Aprobacion, ClavePersona, DobleAprobacion, Fecha, FechaHora, IdMovimiento, IdRifa, IdUsuario, Motivo, Pesos,
  PremioMayor, Riesgo, Sugerencia,
} from "../../tipos/comun";
import type {
  Alerta, Archivo, CapturaFuente, DatoRotulado, Devolucion, DocumentoTramite, EstadoPerfil, EstadoRevision, NivelRifa,
  PagoPrevio, PasoTramite, Radicado, Reprogramacion, RespuestaARegistrar, RespuestaOperador, TipoVerificacion,
} from "../../tipos/operacion";

export interface Perfil {
  id: IdUsuario;
  nombre: string;
  nombreCompleto: string;
  alias: string;
  tipo: TipoVerificacion;
  empresa?: string;
  pideSer: string;
  riesgo: Riesgo;
  recibido: FechaHora;
  estado: EstadoPerfil;
  motivoCola: string;
  responsable?: ClavePersona;
  orden: number;
  documento: string;
  nacimiento: Fecha;
  ciudad: string;
  cuentaCreada: Fecha;
  verificadoContacto: boolean;
  compras: { boletos: number; rifas: number };
  reportes: number;
  intento: number;
  puntajes: { rostro: number; vida: number; documento: number };
  datos: [number, number];
  consulta: { id: string; cuando: FechaHora };
  selfie: FechaHora;
  sugerencia?: Sugerencia;
  senales: DatoRotulado[];
  revisandoAhora?: { quien: ClavePersona; desde: FechaHora };
  decision?: Aprobacion & { motivo?: Motivo; nota?: string; permitirNuevoIntento?: boolean };
}

export interface Revision {
  id: IdRifa;
  riesgo: Riesgo;
  recibido: FechaHora;
  estado: EstadoRevision;
  responsable?: ClavePersona;
  orden: number;
  sugerencia?: Sugerencia;
  /** Otras rifas del rifador en el mismo mes de creación. */
  otrasDelMes: IdRifa[];
  categoria: string;
  descripcion: string;
  fotos?: string[];
  precioReferencia?: { valor: Pesos; nota: string };
  factura: {
    archivo: Archivo;
    numero: string;
    emisor: string;
    aNombreDe: string;
    nit?: string;
    fecha: Fecha;
    valor: Pesos;
    serial: string;
    serialEnFoto: boolean;
  };
  /** Sin dato, «autorizada». */
  nivel?: NivelRifa;
  poliza: { archivo: Archivo; numero: string; valorAsegurado: Pesos; vigenciaDesde: Fecha; vigenciaHasta: Fecha };
  pagos: PagoPrevio[];
  rifador: { tipoPersona: "persona natural" | "persona jurídica"; verificado?: Fecha };
  redaccion?: string;
  aprobacion?: Aprobacion;
  rechazo?: Aprobacion & { motivo: Motivo };
  reapertura?: DobleAprobacion;
  devolucion?: Aprobacion & Devolucion;
  apelacion?: { archivo: Archivo; cuando: FechaHora };
  excluidos: ClavePersona[];
}

export interface Tramite {
  id: IdRifa;
  aprobacion: Aprobacion;
  paso: PasoTramite;
  orden: number;
  responsable?: ClavePersona;
  documentos: DocumentoTramite[];
  radicado?: Radicado;
  respuesta?: RespuestaOperador;
  sugerencia?: Sugerencia;
  registro?: Aprobacion & { respuesta: RespuestaARegistrar };
}

export interface CompraBoleto {
  usuario: IdUsuario;
  comprado: FechaHora;
  movimiento: IdMovimiento;
  valor: Pesos;
}

export interface Sorteo {
  id: IdRifa;
  numeroSorteo?: string;
  /** Desde cuándo está en la cola de A6. */
  recibido: FechaHora;
  compradores: number;
  ventasCerradas?: FechaHora;
  reportePrevio?: { cuando: FechaHora; quien: ClavePersona; acuse: FechaHora; archivo: Archivo };
  fuentes: { 1?: CapturaFuente; 2?: CapturaFuente };
  anteriores: CapturaFuente[];
  asignados: { fuente1?: ClavePersona; fuente2?: ClavePersona; confirma?: ClavePersona };
  confirmacion?: Aprobacion & { premio: PremioMayor; numero: string };
  pedido?: Aprobacion & { fuente: 1 | 2; nota: string };
  correccion?: {
    doble: DobleAprobacion;
    fuentes: [CapturaFuente, CapturaFuente];
    pausaEntregaDesde: FechaHora;
    antes: { premio: PremioMayor; numero: string; confirmo: Aprobacion };
  };
  /** Boletos conocidos (los que el diseño nombra). */
  boletos: Record<string, CompraBoleto>;
  /** A-22: números que no se vendieron (vacío si se vendió todo) y boletos anulados antes del cierre. */
  noVendidos?: number[];
  anulados?: number[];
  /** A-10: reservas abiertas mientras la venta sigue (10 minutos cada una). */
  reservados?: number;
  /** A-20: trámite ante el operador cuando el ganador no se vendió. */
  reprogramacion?: Reprogramacion;
}

export interface EstadoOperacion {
  /** TA1 y TA2: sorteos con número aleatorio y sus transmisiones (ver aleatorio.ts). */
  aleatorios: Map<IdRifa, Aleatorio>;
  transmisiones: Map<IdRifa, TransmisionEstado>;
  perfiles: Map<IdUsuario, Perfil>;
  revisiones: Map<IdRifa, Revision>;
  tramites: Map<IdRifa, Tramite>;
  sorteos: Map<IdRifa, Sorteo>;
  alertas: Map<string, Alerta>;
  /** Quién aprobó cada rifa (separación de funciones en A6). */
  aprobaciones: Map<IdRifa, Aprobacion>;
  contadores: { radicadoReal: number; radicadoSimulado: number };
}
