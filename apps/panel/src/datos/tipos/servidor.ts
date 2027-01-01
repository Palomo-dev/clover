/**
 * Lo que el servidor tiene y las pantallas de 2026 muestran: el respaldo de Clover, los regalos, los pagos que
 * salen solos, las videollamadas de Perfiles, los avisos a la autoridad y la reprogramación del sorteo.
 * Todo llega de la API; con los datos de ejemplo estas operaciones responden «no disponible».
 */
import type {
  Aprobacion, ClavePersona, EstadoRifa, Fecha, FechaHora, FiltroCola, IdCaso, IdMovimiento, IdReporte, IdRifa, IdUsuario, IdVideo, Motivo, OpcionMotivo, Pagina, Pesos, Resultado,
  Riesgo, Sugerencia,
} from "./comun";
import type { ArchivoExportado, DiaSemana } from "./dinero";
import type { ClavesSenales } from "./operacion";
import type { Hilo } from "./moderacion";
import type { RepositorioAutomatica, RevisionAutomatica } from "./automatica";
import type { RepositorioLectura } from "./lectura";

type R<T = undefined> = Promise<Resultado<T>>;
/** Un archivo que la persona elige en el formulario. */
export interface ArchivoSubido {
  nombre: string;
  tipo: string;
  bytes: Uint8Array<ArrayBuffer>;
}

// ───────────────────────────── TA1 · Reprogramar y avisos a la autoridad ─────────────────────────────

export interface FilaReprogramacion {
  id: string;
  estado: "solicitada" | "registrada" | "aprobada" | "rechazada";
  motivo?: string;
  acto?: string;
  fechaPropuesta?: FechaHora;
  nuevaFecha?: FechaHora;
  solicitada?: Aprobacion;
  registrada?: Aprobacion;
  aprobada?: Aprobacion;
}

/** Las reglas las manda el servidor: con autoridad, un acto y dos personas; sin ella, un motivo y una. */
export interface ReprogramacionAzar {
  rifa: { id: IdRifa; nombre: string; verificada: boolean };
  sorteo: FechaHora;
  porque: string;
  pideActo: boolean;
  pideMotivo: boolean;
  personas: 1 | 2;
  /** Franja del sorteo: «08:00» a «22:00». */
  horaDesde: string;
  horaHasta: string;
  /** El sorteo quedó sin ganador vendido, detenido o suspendido: se puede dar otra fecha. */
  abierta: boolean;
  filas: FilaReprogramacion[];
  puede: boolean;
}

export interface EntradaReprogramarAzar {
  nuevaFecha: FechaHora;
  acto?: string;
  motivo?: string;
}

export interface RepositorioReprogramacion {
  reprogramacionAzar(token: string, id: IdRifa): R<ReprogramacionAzar>;
  reprogramarAzar(token: string, id: IdRifa, entrada: EntradaReprogramarAzar): R;
  aprobarReprogramacionAzar(token: string, id: IdRifa, reprogramacion: string): R;
}

export interface AvisoAutoridad {
  id: string;
  rifa?: IdRifa;
  asunto: string;
  texto: string;
  creado: FechaHora;
  enviado: boolean;
  enviadoEn?: FechaHora;
  destino?: string;
  intentos: number;
}
export interface AvisosAutoridad {
  correoConfigurado: boolean;
  pendientes: number;
  mensaje?: string;
  avisos: AvisoAutoridad[];
}
export interface RepositorioAvisosAutoridad {
  avisosAutoridad(token: string, soloPendientes?: boolean): R<AvisosAutoridad>;
}

// ───────────────────────────── Países ─────────────────────────────

/** Un país de Clover. La autoridad solo la ve el equipo: en público sugiere que respalda las rifas Verificadas por Clover. */
export interface Pais {
  codigo: string;
  nombre: string;
  activo: boolean;
  moneda: string;
  simbolo: string;
  zonaHoraria: string;
  indicativo: string;
  idiomaLegal: string;
  autoridad?: string;
  /** Por qué no se puede abrir todavía; sin él, se puede. */
  porQueNo?: string;
  /** Avisos a la autoridad que esperan un correo. */
  avisosGuardados?: number;
  /** Código del cambio que espera a otra persona. */
  pendiente?: string;
  /** Cuántas personas pidieron «Avísame cuando abran». */
  interesados: number;
  /** Lo que necesita para abrir, y qué ya está. */
  queFalta: { clave: string; texto: string; listo: boolean }[];
}
/** Un texto legal de un país. Sin publicar: espera que otra persona anote quién lo revisó. */
export interface TextoPais {
  id: string;
  nombre: string;
  idioma: string;
  /** `false`: es una traducción para leer. */
  vale: boolean;
  version: string;
  desde: Fecha;
  titulo: string;
  puntos: { titulo: string; texto: string }[];
  corto: { titulo: string; texto: string }[];
  publicado: boolean;
  revisado: boolean;
  abogado?: string;
  puedoRevisar: boolean;
}
export interface TextoPaisNuevo {
  clave: string;
  idioma: string;
  titulo: string;
  corto: { titulo: string; texto: string }[];
  puntos: { titulo: string; texto: string }[];
  desde?: string;
}
export interface CambioPais {
  autoridad?: string;
  idiomaLegal?: string;
  activo?: boolean;
}
export interface RepositorioPaises {
  paises(token: string): R<Pais[]>;
  /** Lo aprueba otra persona. */
  proponerPais(token: string, codigo: string, cambio: CambioPais, motivo: Motivo): R;
  textosDePais(token: string, codigo: string): R<TextoPais[]>;
  cargarTextoPais(token: string, codigo: string, texto: TextoPaisNuevo): R;
  /** Anota quién lo revisó y lo publica. No lo hace quien lo cargó. */
  revisarTextoPais(token: string, codigo: string, id: string, abogado: string, tarjeta: string): R;
}

// ───────────────────────────── Respaldo de Clover ─────────────────────────────

export type SegmentoRespaldos = "por_atender" | "activos" | "cerrados";
export type EstadoCasoRespaldo =
  | "por_llamar" | "por_cotizar" | "espera_ganador" | "por_aprobar" | "compra_aprobada" | "entregado" | "cancelado";

export interface FilaRespaldo {
  codigo: string;
  rifa: { id: IdRifa; nombre: string; combo: boolean };
  rifador: { id: IdUsuario; nombre: string };
  estado: string;
  estadoTexto: string;
  cubreHasta: Pesos;
  venceEntrega?: FechaHora;
  /** `tope`, `poliza` o `caso`: lo que espera a una persona. */
  pendiente?: string;
  caso?: { codigo: string; estado: EstadoCasoRespaldo; pedido?: FechaHora };
}

export interface LlamadaRespaldo {
  resultado: "va_a_entregar" | "no_va_a_entregar" | "no_contesto";
  nota?: string;
  quien: ClavePersona;
  cuando: FechaHora;
}

export interface CasoRespaldo {
  codigo: string;
  estado: EstadoCasoRespaldo;
  premio: { nombre: string; valor: Pesos };
  ganador: string;
  boleto?: number;
  motivo: string;
  detalle?: string;
  direccion?: string;
  pedido: FechaHora;
  vencio?: FechaHora;
  llamadas: LlamadaRespaldo[];
  llamadasMinimas: number;
  cotizacion?: { proveedor: string; descripcion: string; valor: Pesos; declarado?: Pesos; mismoPremio: boolean; valorComercial?: Pesos; porQue?: string; cuando?: FechaHora };
  respuestaGanador?: string;
  compra?: { valor: Pesos; deVentas: Pesos; deFondo: Pesos; quedaParaElRifador?: Pesos; primera?: ClavePersona; segunda?: ClavePersona; aprobada?: FechaHora };
  cita?: { fecha: Fecha; franja: string };
  /** Quien ganó ya firmó la declaración juramentada en la app. Sin ella, se sube la de papel. */
  declaracionRecibida: boolean;
  entregado?: FechaHora;
  cobro: { debia: Pesos; pago: Pesos; debe: Pesos };
  acciones: { llamar: boolean; cotizar: boolean; aprobarCompra: boolean; rechazarCompra: boolean; rifadorEntrego: boolean; entregar: boolean; cobrar: boolean };
}

export interface DetalleRespaldo extends FilaRespaldo {
  activado?: FechaHora;
  compromiso?: { texto: string; huella: string; firmante: string; firmado?: FechaHora };
  tope: { general: Pesos; aprobado?: Pesos; superado: boolean; pedido?: FechaHora };
  poliza?: { aseguradora: string; numero: string; valor: Pesos; hasta?: Fecha };
  cuentas: { vendido: Pesos; comision: Pesos; pasarela: Pesos; guardado: Pesos; pondriaElFondo: Pesos };
  casoAbierto?: CasoRespaldo;
  otrosCasos: { codigo: string; estado: string }[];
  /** Pedidos (tope, anulación…) que esperan a otra persona. */
  pedidos: PedidoAprobacion[];
  motivoFinal?: string;
  acciones: { pedirTope: boolean; revisarPoliza: boolean; anular: boolean };
}

export interface FondoRespaldo {
  saldo: Pesos;
  minimo: Pesos;
  bajoElMinimo: boolean;
  activos: number;
  casosAbiertos: number;
  premiosCubiertos: Pesos;
  ventasGuardadas: Pesos;
  tendriaQuePoner: Pesos;
  alcanza: boolean;
  porCobrar: Pesos;
  tope: Pesos;
  porcentaje: number;
  nota?: string;
  movimientos: { cuando: FechaHora; que: string; rifa?: IdRifa; valor: Pesos }[];
  pedidos: PedidoAprobacion[];
}

/** Un pedido de doble aprobación genérico (`/admin/aprobaciones`). */
/** Lo que se cambia de una lotería: solo lo que venga. */
export interface CambioLoteria {
  dia?: DiaSemana;
  hora?: string;
  pagina?: string;
  /** Si su día es festivo juega el siguiente día hábil; si no, no se sabe. */
  siguienteHabil?: boolean;
  leeOficial?: boolean;
  leeSegunda?: boolean;
}

export interface PedidoAprobacion {
  codigo: string;
  accion: string;
  titulo: string;
  objeto?: string;
  motivo?: string;
  valor?: number;
  /** Lo que quedaría, con palabras: «Le gusta 40 · Cierra pronto 20». */
  cambio?: string;
  /** Solo en las reglas de Tu control: lo que hay y lo que quedaría. */
  regla?: { antes: ReglaJuego["valor"]; despues: ReglaJuego["valor"] };
  /** Solo en `derechos.registrar_giro`: lo que hay que comparar con el soporte. */
  giro?: GiroDerechos;
  pidio?: Aprobacion;
  puedeAprobar: boolean;
  puedeRechazar: boolean;
  razon?: string;
  listaRechazo?: string;
}

export interface EntradaCotizacion {
  proveedor: string;
  descripcion: string;
  valor: Pesos;
  mismoPremio: boolean;
  porQue?: string;
  /** Lo que vale el equivalente en el mercado. Nunca menos que el valor declarado. */
  valorComercial?: Pesos;
  archivo: ArchivoSubido;
}

export interface RepositorioRespaldos {
  colaRespaldos(token: string, filtro: FiltroCola & { segmento?: SegmentoRespaldos }): R<{ segmentos: Record<SegmentoRespaldos, number>; filas: Pagina<FilaRespaldo> }>;
  detalleRespaldo(token: string, codigo: string): R<DetalleRespaldo>;
  fondoRespaldo(token: string): R<FondoRespaldo>;
  llamarRifadorRespaldo(token: string, caso: string, resultado: LlamadaRespaldo["resultado"], nota?: string): R;
  cotizarRespaldo(token: string, caso: string, entrada: EntradaCotizacion): R;
  aprobarCompraRespaldo(token: string, caso: string, entrada: { mismoOEquivalente: boolean; rifadorNoEntrego: boolean; motivo?: Motivo; nota?: string }): R;
  devolverCompraRespaldo(token: string, caso: string, motivo: string): R;
  citarRespaldo(token: string, caso: string, fecha: Fecha, franja: string): R;
  entregarRespaldo(token: string, caso: string, entrada: { acta: ArchivoSubido; foto: ArchivoSubido; declaracion?: ArchivoSubido; serial?: string; lugar?: string }): R;
  rifadorEntregoRespaldo(token: string, caso: string): R;
  cobrarRespaldo(token: string, caso: string, valor: Pesos, referencia: string): R;
  pedirTopeRespaldo(token: string, codigo: string, tope: Pesos, motivo: Motivo): R;
  rechazarTopeRespaldo(token: string, codigo: string, motivo: string): R;
  revisarPolizaRespaldo(token: string, codigo: string, acepta: boolean, motivo?: string): R;
  anularRespaldo(token: string, codigo: string, motivo: Motivo): R;
  aportarFondoRespaldo(token: string, valor: Pesos, referencia: string, motivo: Motivo): R;
  reporteRespaldos(token: string, formato: "pdf" | "xlsx" | "csv"): R<ArchivoExportado>;
}

// ───────────────────────────── Regalos ─────────────────────────────

export type SegmentoRegalos = "por_resolver" | "en_curso" | "cumplidos" | "todos";

export interface FilaRegalo {
  codigo: string;
  nombre: string;
  que: string;
  rifa: IdRifa;
  premio: string;
  rifador: string;
  estado: string;
  estadoTexto: string;
  elegir?: FechaHora;
  vence?: FechaHora;
  porResolver: { id: string; alias: string; motivo: string }[];
}

export interface GanadorRegalo {
  id: string;
  alias: string;
  puesto: number;
  boleto: string;
  suplente: boolean;
  estado: string;
  estadoTexto: string;
  entregarHasta?: FechaHora;
  enviado?: FechaHora;
  datos?: string;
  diasAtraso: number;
  aTiempo?: boolean;
  pruebas: { archivo: string; subida?: FechaHora; coincide: boolean; chequeos: { codigo: string; texto: string; cumple: boolean }[] }[];
  /** Lo que contó quien ganó y lo que respondió el rifador. */
  reclamo?: { motivo: string; detalle?: string; cuando?: FechaHora; respuesta?: string; informacion: { id: string; texto?: string; archivo?: string; cuando?: FechaHora }[] };
  persona?: { motivo: string; vence?: FechaHora };
  decision?: string;
  freno?: string;
  acciones: { escribir: boolean; ultimoPlazo: boolean; sancionar: boolean; resolver: boolean; revisarPrueba: boolean; levantarFreno: boolean };
}

export interface DetalleRegalo extends FilaRegalo {
  descripcion?: string;
  valor: Pesos;
  cantidad: number;
  total: Pesos;
  participan: number;
  /** `otros` suma los motivos que el servidor agregue y el panel todavía no conozca. */
  porFuera: { mismaCuenta: number; mismaPersona: number; rifadorYEquipo: number; mismaDireccion: number; otros: number };
  listaCerrada?: FechaHora;
  elegidos?: FechaHora;
  compromiso?: { texto: string; cuando?: FechaHora };
  nota?: string;
  puedeDetener: boolean;
  puede: boolean;
  ganadores: GanadorRegalo[];
}

export interface MetricasRegalos {
  regalos: number;
  personas: number;
  aTiempo: { cuantos: number; de: number };
  sinIntervenir: { cuantos: number; de: number };
  valorEntregado: Pesos;
  nota?: string;
}

export interface ComprobacionRegalo {
  coincide: boolean | null;
  pasos: { titulo: string; detalle: string }[];
  elegidos: { puesto: number; alias: string; boleto?: string }[];
  datos: { etiqueta: string; valor: string }[];
}

export interface RepositorioRegalos {
  colaRegalos(token: string, filtro: FiltroCola & { segmento?: SegmentoRegalos }): R<{ segmentos: Record<SegmentoRegalos, number>; filas: Pagina<FilaRegalo> }>;
  metricasRegalos(token: string): R<MetricasRegalos>;
  detalleRegalo(token: string, codigo: string): R<DetalleRegalo>;
  comprobarRegalo(token: string, codigo: string): R<ComprobacionRegalo>;
  detenerRegalo(token: string, codigo: string, motivo: Motivo): R;
  escribirRegalo(token: string, codigo: string, ganador: string, mensaje: string): R;
  ultimoPlazoRegalo(token: string, codigo: string, ganador: string, hasta: FechaHora, queDijo: string): R;
  resolverRegalo(token: string, codigo: string, ganador: string, respuesta: "entregar_otra_vez" | "si_se_entrego" | "bono_mismo_valor", explicacion: string): R;
  aceptarPruebaRegalo(token: string, codigo: string, ganador: string, motivo: Motivo): R;
  pedirPruebaRegalo(token: string, codigo: string, ganador: string, mensaje: string): R;
  sancionarRegalo(token: string, codigo: string, ganador: string, tipo: "advertencia" | "suspension", motivo: Motivo): R;
  levantarFrenoRegalo(token: string, codigo: string, ganador: string, motivo: Motivo): R;
}

// ───────────────────────────── Juego responsable ─────────────────────────────

export type PlazoExclusion = "6_meses" | "1_ano" | "sin_fecha";
export type SegmentoExclusiones = "activas" | "regresos" | "terminadas";
export type EstadoIntentoCuenta = "frenado" | "por_revisar" | "verificacion_pedida" | "otra_persona" | "misma_persona";

export interface ResumenJuego {
  conLimite: number;
  /** De quienes compraron en el mes. */
  conLimitePorcentaje: number;
  enPausa: number;
  pausasMes: number;
  autoexclusiones: number;
  autoexclusionesMes: number;
  frenadas: number;
  limites: { periodo: "dia" | "semana" | "mes"; personas: number }[];
  plazos: { plazo: PlazoExclusion; nombre: string; personas: number }[];
  porSoporte: number;
  conteos: { autoexclusiones: number; devoluciones: number; intentos: number; regresos: number; pedidos: number };
  pendientes: { tipo: "devolucion" | "pedido" | "intento"; id: string; titulo: string; detalle: string; usuario: string; desde?: FechaHora; vence?: FechaHora }[];
}

/** Lleva el código del usuario, nunca su nombre ni su cédula. */
export interface FilaExclusion {
  codigo: string;
  usuario: string;
  estado: "activa" | "volviendo" | "terminada";
  plazo: PlazoExclusion;
  plazoTexto: string;
  origen: string;
  origenTexto: string;
  aplicadaPor?: string;
  desde: FechaHora;
  /** Sin fecha: no viene. */
  hasta?: FechaHora;
  diasRestantes?: number;
  cumplida: boolean;
  /** Desde cuándo puede pedir volver. */
  volverDesde?: FechaHora;
  regreso?: { pedido?: FechaHora; desde?: FechaHora; hasta?: FechaHora; limite?: number; periodo?: string; moneda: string };
  terminada?: FechaHora;
}

export interface DetalleExclusion extends FilaExclusion {
  datos: { nombre?: string; documento?: string; correo?: string; celular?: string };
  reservasLiberadas: number;
  cobroTarde?: CobroTarde;
  enPie: { porSortear: number; premios: number };
  historia: { cuando: FechaHora; que: string }[];
  consultas: { quien: string; motivo: string; cuando: FechaHora }[];
  puede: boolean;
}

export interface DatosDePersona {
  nombre?: string;
  documento?: string;
  correo?: string;
  celular?: string;
  hasta?: FechaHora;
}

export interface PedidoExclusion {
  id: string;
  usuario: string;
  estado: "abierto" | "aplicado" | "descartado";
  canal: string;
  mensaje: string;
  desdeLaCuenta: boolean;
  codigoConfirmado?: FechaHora;
  recibidoPor?: string;
  recibido?: FechaHora;
  vence?: FechaHora;
  resueltoPor?: string;
  resuelto?: FechaHora;
  nota?: string;
  pausaHasta?: FechaHora;
  autoexclusion?: string;
  plazos: { plazo: PlazoExclusion; nombre: string; hasta?: FechaHora }[];
  puede: boolean;
}

export interface CobroTarde {
  referencia: string;
  usuario: string;
  autoexclusion?: string;
  rifa?: string;
  premio?: string;
  moneda: string;
  sorteo?: FechaHora;
  valor: number;
  medio: string;
  devuelto: boolean;
  pagado?: FechaHora;
  excluida?: FechaHora;
  confirmado?: FechaHora;
  devolucion?: { codigo: string; estado: string; pedida?: FechaHora };
}

export interface FilaIntento {
  id: string;
  coincide: "documento" | "celular";
  titulo: string;
  estado: EstadoIntentoCuenta;
  veces: number;
  usuario: string;
  autoexclusion: string;
  creado?: FechaHora;
  vence?: FechaHora;
}

export interface CuentaComparada {
  usuario: string;
  documento?: string;
  correo?: string;
  celular?: string;
  creada?: FechaHora;
  compras: number;
  comprado: number;
}

export interface DetalleIntento extends FilaIntento {
  conAutoexclusion: CuentaComparada;
  otraCuenta?: CuentaComparada;
  verificacionPedida?: FechaHora;
  documentoLeido?: FechaHora;
  resueltoPor?: string;
  resuelto?: FechaHora;
  nota?: string;
  puede: boolean;
}

/** Una regla de «Tu control» en Configuración. `pais`: vacío, rige para todos. */
export interface ReglaJuego {
  clave: string;
  base: string;
  pais?: string;
  valor: number | number[] | string;
  unidad: string;
  rango?: { cuantos: number; desde: number; hasta: number };
  pendiente: boolean;
}

export interface RepositorioJuego {
  resumenJuego(token: string): R<ResumenJuego>;
  autoexclusiones(token: string, f: FiltroCola & { segmento?: SegmentoExclusiones }): R<Pagina<FilaExclusion>>;
  autoexclusion(token: string, codigo: string): R<DetalleExclusion>;
  verDatosExclusion(token: string, codigo: string, motivo: Motivo): R<DatosDePersona>;
  pedidosExclusion(token: string): R<PedidoExclusion[]>;
  anotarPedidoExclusion(token: string, p: { usuario: string; canal: string; mensaje: string; desdeLaCuenta: boolean }): R<string>;
  codigoPedidoExclusion(token: string, id: string, plazo: PlazoExclusion): R;
  aplicarPedidoExclusion(token: string, id: string, p: { plazo: PlazoExclusion; codigo: string; explicacion: string; esLaPersona: boolean }): R<string>;
  descartarPedidoExclusion(token: string, id: string, nota: string): R;
  cobrosTarde(token: string, f: FiltroCola): R<Pagina<CobroTarde>>;
  intentosCuenta(token: string, f: FiltroCola): R<Pagina<FilaIntento>>;
  intentoCuenta(token: string, id: string): R<DetalleIntento>;
  verificarIntento(token: string, id: string): R;
  decidirIntento(token: string, id: string, decision: "otra_persona" | "misma_persona", nota: string): R;
  constanciaExclusion(token: string, codigo: string): R<ArchivoExportado>;
  informeJuego(token: string, f: { formato: "pdf" | "xlsx" | "csv"; desde: string; hasta: string; pais: string }): R<ArchivoExportado>;
  reglasJuego(token: string): R<ReglaJuego[]>;
}

// ───────────────────────────── Pagos que salen solos ─────────────────────────────

export interface PagoSolo {
  movimiento: string;
  rifa: { id: IdRifa; nombre: string; rifador: string; moneda?: string };
  valor: Pesos;
  estado: "programado" | "frenado" | "pagado" | "devuelto";
  texto: string;
  sale?: FechaHora;
  frenaHasta?: FechaHora;
  chequeos: { codigo: string; texto: string; cumple: boolean }[];
  frenado?: { quien?: string; cuando?: FechaHora; motivo?: string };
}

export interface PagosSolos {
  encendido: boolean;
  tope: Pesos;
  horaSalida: string;
  horaLimite: string;
  salenHoy: number;
  valorHoy: Pesos;
  programados: number;
  salieronSolos: number;
  filas: PagoSolo[];
  puedeFrenar: boolean;
}

export interface RepositorioPagosSolos {
  pagosSolos(token: string): R<PagosSolos>;
  frenarPagoSolo(token: string, rifa: IdRifa, motivo: string): R;
  apagarPagosSolos(token: string, motivo: string): R;
}

// ───────────────────────────── A3 · Videollamadas ─────────────────────────────

export interface Videollamada {
  id: string;
  usuario?: IdUsuario;
  nombre: string;
  representante?: string;
  estado: "pedida" | "agendada" | "resuelta";
  estadoTexto: string;
  pedida: FechaHora;
  agendarAntesDe?: FechaHora;
  agendadaPara?: FechaHora;
  enlace?: string;
  inasistencias: number;
}

export interface RepositorioVideollamadas {
  videollamadas(token: string): R<{ filas: Videollamada[]; puede: boolean }>;
  agendarVideollamada(token: string, id: string, cuando: FechaHora, enlace: string): R;
  resolverVideollamada(
    token: string,
    id: string,
    entrada: { resultado: "aprobada" | "rechazada" | "no_asistio"; motivo?: Motivo; nota?: string; confirmaRevision?: boolean; personasDistintas?: boolean; permitirNuevoIntento?: boolean },
  ): R;
}

// ───────────────────────────── A7 · Cuentas bancarias y A13 · Fotos ─────────────────────────────

/** Una línea de lo que el servidor leyó de un certificado. `sin_leer`: hay que mirarlo en el papel. */
export interface LineaLeida {
  texto: string;
  estado: "coincide" | "no_coincide" | "sin_leer";
  dice?: string;
}

export interface CuentaBancariaRifador {
  id: string;
  estado: "por_confirmar" | "confirmada" | "devuelta";
  estadoTexto: string;
  usuario?: IdUsuario;
  /** El titular del perfil. */
  rifador: string;
  /** El titular que dice la cuenta. */
  titular: string;
  titularCoincide: boolean;
  banco: string;
  tipo: string;
  ultimos4: string;
  /** Referencia del archivo de la certificación, si se puede abrir. */
  certificacion?: string;
  /** Falta si el servidor no la leyó. */
  lectura?: LineaLeida[];
  registrada: FechaHora;
  confirmada?: FechaHora;
  devuelta?: FechaHora;
  motivo?: string;
  motivoDetalle?: string;
  reviso?: string;
}

export interface FotoPorRevisar {
  codigo: string;
  estado: "en_revision" | "publicada" | "rechazada";
  /** «Foto de un grupo», «Foto de una novedad»… */
  que: string;
  archivo?: string;
  /** Lo que se escribió junto a la foto. */
  texto?: string;
  donde: string;
  rifa?: IdRifa;
  subio: { codigo: string; nombre: string };
  subida: FechaHora;
  decidida?: FechaHora;
  motivo?: string;
  motivoDetalle?: string;
  revision?: RevisionAutomatica;
}

/** El certificado de Cámara de Comercio nuevo de una empresa, junto al vigente. */
export interface CertificadoPorRevisar {
  id: string;
  estado: "en_revision" | "aprobada" | "devuelta";
  estadoTexto: string;
  usuario?: IdUsuario;
  empresa: string;
  nit?: string;
  representante?: string;
  /** Referencias de los archivos que se pueden abrir. */
  nuevo?: string;
  vigente?: string;
  /** Falta si el servidor no lo leyó. */
  lectura?: LineaLeida[];
  enviado: FechaHora;
  resuelto?: FechaHora;
  motivo?: string;
  motivoDetalle?: string;
  reviso?: string;
}

export interface RepositorioCuentasFotos {
  certificados(token: string, estado: "en_revision" | "aprobada" | "devuelta" | "todas"): R<{ filas: CertificadoPorRevisar[]; puede: boolean }>;
  decidirCertificado(token: string, id: string, entrada: { aprobar: boolean; motivo?: Motivo }): R;
  cuentasBancarias(token: string, estado: "por_confirmar" | "confirmada" | "devuelta" | "todas"): R<{ filas: CuentaBancariaRifador[]; puede: boolean }>;
  decidirCuentaBancaria(token: string, id: string, entrada: { confirmar: boolean; motivo?: Motivo }): R;
  fotosPorRevisar(token: string, estado: "en_revision" | "publicada" | "rechazada" | "todas"): R<{ filas: FotoPorRevisar[]; puede: boolean }>;
  /** `explicacion`: al publicar algo que la revisión automática frenó. */
  decidirFoto(token: string, codigo: string, entrada: { aprobar: boolean; motivo?: Motivo; explicacion?: string }): R;
}

// ───────────────────────────── En vivo ─────────────────────────────

export type FiltroEnVivos = "ahora" | "hoy" | "proximos" | "anteriores";
export type EstadoEnVivo = "programado" | "en_vivo" | "reconectando" | "terminado" | "cortado";
export type EstadoGrabacion = "procesando" | "lista" | "sin_grabacion" | "borrada";

export interface FilaEnVivo {
  id: string;
  rifa: IdRifa;
  premio: string;
  rifador: string;
  estado: EstadoEnVivo;
  programado?: FechaHora;
  inicio?: FechaHora;
  fin?: FechaHora;
  /** Personas viendo en este momento. */
  conectados: number;
  /** Reportes sin atender y de qué es el principal. */
  reportes: number;
  reporte?: string;
  recordatorios: number;
  grabacion?: EstadoGrabacion;
  /** Dirección HLS de la señal mientras está al aire; en el detalle, también la grabación si ya quedó lista. */
  video?: string;
}

export interface ComentarioEnVivo {
  id: number;
  autor: "comprador" | "rifador" | "clover";
  alias: string;
  texto: string;
  cuando: FechaHora;
  quitado: boolean;
}

export interface ReporteEnVivo {
  id: string;
  motivo: string;
  detalle?: string;
  /** El comentario reportado; sin él, el reporte es de todo el en vivo. */
  comentario?: string;
  /** Para quitarlo desde el reporte. */
  comentarioId?: number;
  cuando: FechaHora;
  estado: "abierto" | "con_corte" | "sin_falta";
}

export interface CorteEnVivo {
  motivo: string;
  detalle?: string;
  /** Quién lo cortó. */
  por?: string;
  levantado: boolean;
}

export interface DetalleEnVivo extends FilaEnVivo {
  finMotivo?: string;
  corte?: CorteEnVivo;
  comentarios: ComentarioEnVivo[];
  reportesTodos: ReporteEnVivo[];
  puedeCortar: boolean;
  puedeLevantar: boolean;
}

/** Cada escritura devuelve el en vivo como quedó. */
export interface RepositorioEnVivo {
  enVivos(token: string, f: { filtro: FiltroEnVivos; pagina?: number; porPagina?: number }): R<Pagina<FilaEnVivo>>;
  enVivo(token: string, id: string): R<DetalleEnVivo>;
  cortarEnVivo(token: string, id: string, motivo: Motivo): R<DetalleEnVivo>;
  comentarEnVivo(token: string, id: string, texto: string): R<DetalleEnVivo>;
  quitarComentarioEnVivo(token: string, id: string, comentario: number): R<DetalleEnVivo>;
  /** Se miró y no hay falta: los reportes abiertos quedan atendidos. */
  sinFaltaEnVivo(token: string, id: string): R<DetalleEnVivo>;
  /** Lo hace una persona distinta a quien cortó. */
  levantarCorteEnVivo(token: string, id: string): R<DetalleEnVivo>;
}

// ───────────────────────────── A4 · Combos y aprobaciones ─────────────────────────────

export interface RepositorioPedidos {
  pedidosAprobacion(token: string, accion?: string): R<PedidoAprobacion[]>;
  aprobarPedido(token: string, codigo: string, nota?: string): R;
  rechazarPedido(token: string, codigo: string, motivo: Motivo): R;
  /** Dónde publica una lotería sus resultados. También pide dos personas. */
  proponerCambioLoteria(token: string, loteria: string, cambio: CambioLoteria, motivo: Motivo, desde?: Fecha): R;
  /** Un parámetro por su clave del servidor (los mínimos `rev_…`, por ejemplo). */
  proponerParametro(token: string, clave: string, valor: number | boolean | string | number[], motivo: Motivo): R;
  actaAprobacion(token: string, codigo: string): R<ArchivoExportado>;
  /** Una de las listas de motivos del servidor. */
  motivos(token: string, lista: string): R<OpcionMotivo[]>;
}

// ───────────────────────────── A4 · Lo que el servidor sabe de cada rifa ─────────────────────────────

/** Una regla ya calculada por el servidor, con sus palabras. */
export interface ReglaServidor {
  clave: string;
  texto: string;
  detalle: string;
  cumple: boolean;
  /** No se alcanzó a leer: lo confirma quien revisa. */
  porConfirmar?: boolean;
}

export interface ReglaPapel extends ReglaServidor {
  /** La aceptaron dos personas aunque no cumpla. */
  aceptada: boolean;
  /** Se puede pedir que la acepten dos personas. */
  aceptable: boolean;
}

export interface FacturaLeidaPanel {
  numero?: string;
  fecha?: string;
  vendedor?: string;
  vendedorNit?: string;
  total?: Pesos;
  serial?: string;
  motor?: string;
  /** La página de la DIAN con el CUFE puesto. */
  enlaceDian?: string;
}

export interface PremioRevision {
  id: string;
  orden: number;
  nombre: string;
  valor: Pesos;
  detalle?: string;
  categoria?: string;
  /** `por_revisar`, `aprobado`, `devuelto`… */
  estado: string;
  estadoTexto: string;
  cumple: boolean;
  /** Las fotos que subió con el premio, en su orden: la primera es la portada. */
  fotos: string[];
  papeles: { nombre: string; listo: boolean; archivo?: string }[];
  /** Lo que se leyó de la factura. */
  factura?: FacturaLeidaPanel;
  reglas: ReglaPapel[];
  revision?: RevisionAutomatica;
}

/** Lo que hay que confirmar, punto por punto, para aprobar una rifa Verificada por Clover. */
export interface ComprobacionRifa {
  clave: string;
  texto: string;
  premio?: string;
  premioId?: string;
  evidencias: string[];
  exigeNota: boolean;
  notaMinima: number;
  hecha: boolean;
}

export interface DocumentoServidor {
  clave: string;
  titulo: string;
  detalle: string;
  formatos: ("pdf" | "xlsx" | "csv")[];
  disponible: boolean;
}

export interface RifaServidor {
  reglas: ReglaServidor[];
  comprobaciones: ComprobacionRifa[];
  revision?: RevisionAutomatica;
  /** Con un solo premio, `combo` es false y `premios` trae uno. */
  combo: boolean;
  premios: PremioRevision[];
  /** «3 premios por $ 10.200.000». */
  suma?: string;
  gastos?: string;
  /** «Sin compra mínima» o «Desde 5 boletos». */
  compraMinima?: { texto: string; pago?: Pesos; cumple: boolean; mensaje?: string };
  lugar?: string;
  /** El video que subió con el premio. `archivo` llega cuando ya se puede ver. */
  /** Subió un video, pero se prepara cuando envíe la rifa. */
  videoSinEnviar?: true;
  video?: { estado: "preparando" | "listo" | "no_se_pudo"; archivo?: string; duracion?: number };
  numeroAlAzar: boolean;
  /** Los aceptados con dos personas que faltan por la segunda. */
  pedidos: PedidoAprobacion[];
}

export interface RepositorioRifasServidor {
  aprobarRifaCon(token: string, id: IdRifa, e: { comprobaciones: { clave: string; nota?: string }[]; explicacion?: string }): R;
  aprobarPremio(token: string, id: IdRifa, premio: string, e: { comprobaciones: { clave: string; nota?: string }[]; explicacion?: string }): R;
  devolverPremios(token: string, id: IdRifa, premios: string[], motivos: string[], mensaje: string): R;
  pedirAceptarPapel(token: string, id: IdRifa, premio: string, regla: string, m: Motivo): R;
  aprobarPapel(token: string, id: IdRifa, premio: string): R;
  rechazarPapel(token: string, id: IdRifa, premio: string, m: Motivo): R;
  documentosRifa(token: string, id: IdRifa): R<DocumentoServidor[]>;
  /** Un video de Descubrir (`VD-…`) o el del premio (`ARC-…`), para verlo en la página por pedazos. */
  abrirVideo(token: string, de: { video?: string; archivo?: string }, cabeceras: Record<string, string>): R<Response>;
  /** La foto de perfil de una persona (`US-…`), para pasarla al navegador. */
  abrirPortada(token: string, codigo: string, ancho: string, cabeceras: Record<string, string>): R<Response>;
  abrirFotoPersona(token: string, codigo: string, ancho: string, cabeceras: Record<string, string>): R<Response>;
  /** Un archivo que alguien subió, por su referencia. */
  bajarArchivo(token: string, ref: string): R<ArchivoExportado>;
  bajarDocumentoRifa(token: string, id: IdRifa, clave: string, formato: string, premio?: string): R<ArchivoExportado>;
}

// ───────────────────────────── A8 · La entrega de cada premio ─────────────────────────────

export interface RepositorioEntregasServidor {
  prorrogarEntrega(token: string, rifa: IdRifa, m: Motivo, premio?: string): R;
  pausarEntrega(token: string, rifa: IdRifa, motivo: string): R;
  reanudarEntrega(token: string, rifa: IdRifa, motivo: string): R;
  decidirGanador(token: string, rifa: IdRifa, aprobar: boolean, m?: Motivo, nota?: string): R;
}

// ───────────────────────────── Lo que completa pantallas ya aprobadas ─────────────────────────────

export type EstadoPremioVideo = "reconocido" | "por_confirmar" | "confirmado" | "no_aparece" | "sin_analizar";

export interface OpcionContenido {
  codigo: string;
  nombre: string;
}
/** El producto, la marca o el tipo de video. Sin `origen`, nadie lo ha dicho; con `persona` y sin `codigo`, «no se sabe». */
export interface DatoContenido {
  codigo?: string;
  nombre?: string;
  origen?: "declarado" | "reconocido" | "persona";
  /** Solo cuando se vio en el video. */
  seguridadPb?: number;
}
/** Lo que se ve en el video y falta que alguien confirme. */
export interface SugeridoPremio extends OpcionContenido {
  seguridadPb: number;
  /** Se ve algo distinto de lo que ya se sabía. */
  contradice: boolean;
}
export interface PremioVideo {
  id: string;
  nombre: string;
  desde?: number;
  hasta?: number;
  seguridadPb?: number;
  estado: EstadoPremioVideo;
  /** Lo que marcó quien rifa al enviarlo. Falta si no lo dijo. */
  diceElRifador?: boolean;
  producto: DatoContenido;
  marca: DatoContenido;
  sugerido?: SugeridoPremio;
  /** Entre qué se puede escoger, según la categoría del premio. */
  productos: OpcionContenido[];
  marcas: OpcionContenido[];
}
export interface ContenidoVideo {
  estado: "listo" | "fallo" | "sin_analizar";
  formato: DatoContenido;
  parece?: OpcionContenido & { seguridadPb?: number };
  /** Otras cosas que se ven y no son de la rifa. */
  tambien: (OpcionContenido & { segundos: number[] })[];
  formatos: OpcionContenido[];
}
/** Lo que dice una persona. `producto` y `marca` solo viajan si los cambió o los confirmó; `null` es «no se sabe». */
export interface CorreccionPremioVideo {
  aparece: boolean;
  desde?: number;
  hasta?: number;
  producto?: string | null;
  marca?: string | null;
}

/** El aviso al guardar. */
export const AVISO_TIPO_VIDEO = "Guardaste el tipo de video.";
export const avisoCorreccion = (e: CorreccionPremioVideo): string =>
  e.producto !== undefined || e.marca !== undefined
    ? "Guardaste lo que revisaste de este premio."
    : e.aparece
      ? "Guardaste en qué segundos sale el premio."
      : "Marcaste que el premio no sale en el video.";

/** Qué premios salen en un video y en qué segundos. Con eso Descubrir enseña el premio que toca. */
export interface PremiosVideo {
  duracion: number;
  faltan: number;
  texto: string;
  puede: boolean;
  premios: PremioVideo[];
  contenido: ContenidoVideo;
}

/** La señal del asistente sobre una rifa o un texto. Nunca decide. */
export interface RiesgoAsistente {
  nivel: Riesgo;
  puntaje: number;
  senales: { texto: string; peso: number }[];
  sugerencia?: Sugerencia;
}
export type RiesgoRifa = RiesgoAsistente & { rifa: { id: IdRifa; nombre: string; rifador: string; estado: EstadoRifa } };

export interface BloqueoCuenta {
  id: string;
  usuario: { id: IdUsuario; nombre: string };
  vigente: boolean;
  motivo: string;
  detalle: string;
  bloqueo: Aprobacion;
  levantamiento?: Aprobacion & { motivo: string; detalle: string };
}

interface CuantosYCuanto {
  cantidad: number;
  valor: Pesos;
}
export interface CorteLeido {
  /** Día del corte. */
  fecha: Fecha;
  /** Hasta qué hora trae movimientos. */
  hasta?: FechaHora;
  leido: FechaHora;
  /** Sin persona, lo leyó el sistema. */
  quien?: string;
  rifas: number;
  cobros: CuantosYCuanto;
  devoluciones: CuantosYCuanto;
  contracargos: CuantosYCuanto;
  neto: Pesos;
}
/** Un pago que la pasarela no confirmó: lo mira una persona. */
export interface PagoPorRevisar {
  referencia: string;
  referenciaPasarela?: string;
  valor: Pesos;
  rifa?: IdRifa;
  usuario: string;
  desde: FechaHora;
  motivo: string;
}
/** Lo que un rifador debe por devoluciones hechas después de pagarle. */
export interface DeudaRifador {
  id: string;
  rifador: string;
  rifa: IdRifa;
  concepto: string;
  valor: Pesos;
  saldo: Pesos;
  desde: FechaHora;
}
export interface PorRevisarFinanzas {
  pagos: Pagina<PagoPorRevisar>;
  deudas: Pagina<DeudaRifador>;
  saldoDeudas: Pesos;
  /** Pagos y devoluciones que el banco o la pasarela no han recibido tras varios intentos. */
  ordenesSinSalir: number;
}
export interface FiltroCortes {
  desde?: Fecha;
  hasta?: Fecha;
  pagina?: number;
}

export type AlcanceTerritorio = "nacional" | "departamental" | "municipal";
export interface LugarElegible {
  codigo: string;
  nombre: string;
}
/** Dónde dejó vender la autoridad una rifa autorizada. */
export interface Territorio {
  alcance: AlcanceTerritorio;
  /** «Todo el país», «Antioquia y Caldas»… */
  lugar: string;
  codigos: string[];
  lugares: string[];
  fuente?: string;
  puede: boolean;
  /** Ya se publicó: no se cambia. */
  congelado: boolean;
}

/** Una fila del reporte de premios que pide la autoridad. */
export interface PremioReportado {
  rifa: IdRifa;
  intento: number;
  loteria: string;
  sorteo?: FechaHora;
  numeroSorteo?: string;
  venta?: FechaHora;
  huellaVenta?: string;
  ganador: string;
  premio: string;
  valor: Pesos;
  estado: string;
  pagado?: FechaHora;
  plazo?: FechaHora;
}

/** Los seis pesos de Descubrir, en el orden en que se muestran. */
export const CLAVES_PESO = ["gusto", "cierra_pronto", "interesa", "nueva", "siguiendo", "variedad"] as const;
export type ClavePeso = (typeof CLAVES_PESO)[number];
export const NOMBRE_PESO: Record<ClavePeso, string> = {
  gusto: "Le gusta", cierra_pronto: "Cierra pronto", interesa: "Interesa a mucha gente", nueva: "Nueva", siguiendo: "De quien sigue", variedad: "Variedad",
};
export interface OrdenDescubrir {
  pesos: { clave: ClavePeso; nombre: string; valor: number }[];
  semana: { vistas: number; hastaElFinalPb?: number; /** Los que se pasaron en menos de 3 segundos; no cuentan como vistos. */ pasadosRapido: number; guardados: number; compartidos: number; noMeInteresa: number };
  sinAprender: number;
  porConfirmar: number;
  reglas: string[];
  puede: boolean;
  /** A qué parte de las personas les toca una prueba y cuánto dura. */
  paraProbar: { partePb: number; dias: number };
  /** La que está en curso o, si no hay, la última. */
  prueba?: PruebaOrden;
  /** Lo que se aprende cada noche de lo que le gusta a la gente. Falta si el servidor todavía no lo manda. */
  aprendido?: AprendidoDeTodos;
}
export interface AprendidoDeTodos {
  estado: "faltan_datos" | "sin_mejora" | "listo";
  personasAyer: number;
  /** Personas que hacen falta para hacer el examen. */
  minimo: number;
  /** La más reciente primero. */
  noches: { fecha: string; hoyPb: number; aprendidoPb: number; personas: number; gana: boolean }[];
}
export type LecturaMedida = "mejor" | "peor" | "igual" | "faltan_datos";
/** Otros pesos probados con una parte de las personas, frente a las demás. */
export interface PruebaOrden {
  activa: boolean;
  /** Se prueba lo aprendido de todos, con los pesos de hoy. */
  conLoAprendido?: boolean;
  /** En qué día va, desde 1. */
  dia?: number;
  pesos: Record<ClavePeso, number>;
  pesosDeHoy: Record<ClavePeso, number>;
  partePb: number;
  termina: string;
  termino?: string;
  motivoFin?: "tiempo" | "equipo" | "cambio_de_pesos";
  personas: { hoy: number; prueba: number };
  /** Personas que hacen falta en cada lado para comparar. */
  minimo: number;
  medidas: { nombre: string; hoyPb?: number; pruebaPb?: number; lectura: LecturaMedida }[];
}
export interface VideoEjemplo {
  codigo: string;
  rifa: IdRifa;
  premio: string;
  puntaje: number;
  partes: Partial<Record<ClavePeso, number>>;
  /** El que sale para mostrar algo fuera de sus gustos. */
  distinto: boolean;
}

export type LibroDescargable = "derechos" | "comisiones" | "compradores";
export interface FiltroLibro {
  segmento?: string;
  busqueda?: string;
  loteria?: string;
  rifador?: string;
  /** Fecha del sorteo. */
  desde?: Fecha;
  hasta?: Fecha;
  pagina?: number;
  porPagina?: number;
}
export interface RifaLibro {
  id: IdRifa;
  nombre: string;
  rifador: string;
  rifadorId: IdUsuario;
  loteria?: string;
  sorteo?: FechaHora;
}
/** El giro que el equipo ya hizo en el banco. Clover no mueve esa plata: deja la constancia. */
export interface GiroDerechos {
  valor: Pesos;
  fecha: Fecha;
  referencia: string;
  /** Referencia del archivo (`ARC-…`). */
  soporte?: string;
}
export interface EntradaGiro {
  valor: Pesos;
  fecha: Fecha;
  referencia: string;
  soporte: ArchivoSubido;
  nota?: string;
}
export interface FilaLibroDerechos {
  rifa: RifaLibro;
  estado: string;
  estadoTexto: string;
  totalEmitido: Pesos;
  tarifa: string;
  pagado: Pesos;
  /** Sin valor hasta que la rifa se liquida. */
  causado?: Pesos;
  porDevolver?: Pesos;
  porGirar: Pesos;
  recibido?: FechaHora;
  comprobante?: string;
  giro?: GiroDerechos;
  /** Se registró y falta que otra persona lo apruebe. */
  giroPedido?: { codigo: string; cuando: FechaHora };
}
export interface FilaLibroComisiones {
  rifa: RifaLibro;
  verificada: boolean;
  estado: string;
  estadoTexto: string;
  vendido: Pesos;
  tarifa: string;
  /** Sin valor hasta que la rifa se liquida. */
  comision?: Pesos;
  pasarela?: Pesos;
  neto?: Pesos;
  liquidada?: FechaHora;
}
export interface LibroFinanzas<F> {
  conteos: Record<string, number>;
  totales: Record<string, number>;
  filas: Pagina<F>;
}

export type TipoCuentaRegistrada = "todos" | "rifadores" | "compradores" | "sin_terminar";
/** Una cuenta desde que se crea, aunque no haya enviado nada. El correo y el celular llegan enmascarados. */
export interface CuentaRegistrada {
  id: IdUsuario;
  /** Sin valor si todavía no lo ha escrito. */
  nombre?: string;
  tipo: "comprador" | "rifador";
  estado: "comprador" | "sin_enviar" | "en_revision_manual" | "aprobada" | "rechazada";
  estadoTexto: string;
  /** Ya envió su identidad: tiene ficha en Perfiles. */
  conDocumentos: boolean;
  correo?: { texto: string; confirmado: boolean };
  celular?: { texto: string; confirmado: boolean };
  ciudad?: string;
  creada: FechaHora;
  ultimoIngreso?: FechaHora;
  boletos: number;
  rifas: number;
  borradores: number;
  bloqueada: boolean;
}

/** Alguien que puede entrar mientras Clover solo abre con invitación. */
export interface Invitado {
  /** Sale del contacto, pero no lo deja ver: es lo que va en la URL. */
  id: string;
  /** Correo, o celular como se lee: 300 123 4567. */
  contacto: string;
  medio: "correo" | "celular";
  nota?: string;
  invitado: FechaHora;
  retirado?: FechaHora;
  tieneCuenta: boolean;
  aceptoDatos: boolean;
}

export interface RepositorioComplementos {
  /** Todas las cuentas de la gente, la más nueva primero. */
  cuentasRegistradas(token: string, f: { tipo: TipoCuentaRegistrada; busqueda?: string; pagina?: number }): R<Pagina<CuentaRegistrada>>;
  premiosVideo(token: string, id: IdVideo): R<PremiosVideo>;
  corregirPremioVideo(token: string, id: IdVideo, premio: string, e: CorreccionPremioVideo): R;
  /** Uno por video. No toca los premios. */
  corregirTipoVideo(token: string, id: IdVideo, formato: string): R;
  retirarVideo(token: string, id: IdVideo, m: Motivo): R;
  riesgoContenido(token: string, e: { texto: string; subtitulos: string[]; rifa?: IdRifa }): R<RiesgoAsistente>;
  /** Los mensajes de alrededor de lo reportado. Leerlos queda en la bitácora. */
  conversacionReportada(token: string, id: IdReporte, antes?: string): R<{ nombre: string; hilo?: Hilo; anteriores?: string }>;
  ocultarPregunta(token: string, codigo: string, m: Motivo): R;
  mostrarPregunta(token: string, codigo: string): R;
  escribirEnCaso(token: string, caso: IdCaso, e: { texto: string; interno: boolean; esperar: boolean }): R;
  /** Pasa todas las reglas de fraude ahora. Solo crea alertas; no bloquea a nadie. */
  evaluarFraude(token: string): R;
  liberarCorreo(token: string, correo: string): R;
  /** Quién puede entrar con invitación, el más nuevo primero. */
  invitados(token: string, estado: "vigente" | "retirado", pagina?: number): R<Pagina<Invitado> & { puede: boolean }>;
  /** No le escribe a la persona: solo la deja entrar. */
  invitar(token: string, e: { contacto: string; nota?: string }): R;
  /** Deja de recibir códigos y se cierran sus sesiones. */
  retirarInvitado(token: string, contacto: string): R;
  bloqueosCuentas(token: string, estado: "vigente" | "levantado" | "todos", pagina?: number): R<Pagina<BloqueoCuenta> & { puede: boolean }>;
  /** Sin bloqueo, `null`. */
  bloqueoVigente(token: string, usuario: IdUsuario): R<BloqueoCuenta | null>;
  bloquearCuenta(token: string, usuario: IdUsuario, m: Motivo): R;
  territorio(token: string, id: IdRifa): R<Territorio>;
  registrarTerritorio(token: string, id: IdRifa, e: { alcance: AlcanceTerritorio; codigos: string[]; fuente: string }): R;
  departamentos(token: string): R<LugarElegible[]>;
  municipios(token: string, departamento: string): R<LugarElegible[]>;
  reintentarDevolucion(token: string, id: IdMovimiento): R;
  leerCorte(token: string, fecha?: Fecha): R;
  cortesLeidos(token: string, f?: FiltroCortes): R<Pagina<CorteLeido>>;
  porRevisarFinanzas(token: string, f?: { paginaPagos?: number; paginaDeudas?: number }): R<PorRevisarFinanzas>;
  revisarContracargo(token: string, id: IdMovimiento, nota: string): R;
  /** Finanzas · «Derechos» y «Comisiones»: la tabla completa con sus sumas. */
  derechosFinanzas(token: string, f: FiltroLibro): R<LibroFinanzas<FilaLibroDerechos>>;
  /** Deja el pedido: lo aprueba otra persona con `aprobarPedido`. */
  registrarGiro(token: string, rifa: IdRifa, e: EntradaGiro): R;
  comisionesFinanzas(token: string, f: FiltroLibro): R<LibroFinanzas<FilaLibroComisiones>>;
  bajarLibro(token: string, cual: LibroDescargable, formato: "pdf" | "xlsx", f: Omit<FiltroLibro, "pagina" | "porPagina">): R<ArchivoExportado>;
  reportePremios(token: string, f: { desde?: Fecha; hasta?: Fecha; pagina?: number }): R<Pagina<PremioReportado>>;
  empezarTransmision(token: string, id: IdRifa): R;
  terminarTransmision(token: string, id: IdRifa): R;
  /** Las dos señales de video, en el proveedor. Si una ya existe y sirve, no se repite. */
  crearSenales(token: string, id: IdRifa): R;
  /** Servidor y clave de cada señal. Queda en la bitácora quién las vio. */
  clavesSenales(token: string, id: IdRifa): R<ClavesSenales>;
  bajarBoletosSellados(token: string, rifa?: IdRifa): R<ArchivoExportado>;
  descubrir(token: string): R<OrdenDescubrir>;
  ejemploDescubrir(token: string, e: { categorias: string[]; departamento?: string }): R<VideoEjemplo[]>;
  categoriasPremio(token: string): R<LugarElegible[]>;
  proponerPesos(token: string, pesos: Record<ClavePeso, number>, m: Motivo): R;
  /** Deja el pedido: al aprobarlo otra persona, empieza la prueba. */
  probarPesos(token: string, pesos: Record<ClavePeso, number>, m: Motivo): R;
  /** Deja el pedido: al aprobarlo otra persona, lo aprendido les sale a una parte de las personas. */
  probarAprendido(token: string, m: Motivo): R;
  terminarPruebaPesos(token: string): R;
  riesgoRifas(token: string): R<RiesgoRifa[]>;
  /** El correo al que salen los avisos del sorteo. Vacío hasta que se configure. */
  correoAutoridad(token: string): R<{ correo?: string; puede: boolean }>;
  /** A quién se le puede pasar un caso de cada cola. */
  personasDelCaso(token: string, tipo: "perfil" | "rifa" | "autorizacion"): R<{ clave: ClavePersona; nombre: string }[]>;
}

export type RepositorioServidor = RepositorioAutomatica &
  RepositorioReprogramacion &
  RepositorioAvisosAutoridad &
  RepositorioRespaldos &
  RepositorioRegalos &
  RepositorioEnVivo &
  RepositorioJuego &
  RepositorioPagosSolos &
  RepositorioVideollamadas &
  RepositorioCuentasFotos &
  RepositorioPaises &
  RepositorioComplementos &
  RepositorioRifasServidor &
  RepositorioEntregasServidor &
  RepositorioPedidos &
  RepositorioLectura;

export const OPERACIONES_SERVIDOR = [
  "resumenRevision", "areaRevision", "simularMinimo", "casosRevision", "casoRevision", "muestraRevision", "apagarRevision", "pedirEncenderRevision", "reintentarRevision",
  "responderMuestra", "reprogramacionAzar", "reprogramarAzar", "aprobarReprogramacionAzar", "avisosAutoridad", "colaRespaldos", "detalleRespaldo", "fondoRespaldo",
  "llamarRifadorRespaldo", "cotizarRespaldo", "aprobarCompraRespaldo", "devolverCompraRespaldo", "citarRespaldo", "entregarRespaldo", "rifadorEntregoRespaldo",
  "cobrarRespaldo", "pedirTopeRespaldo", "rechazarTopeRespaldo", "revisarPolizaRespaldo", "anularRespaldo", "aportarFondoRespaldo", "reporteRespaldos", "colaRegalos",
  "metricasRegalos", "detalleRegalo", "comprobarRegalo", "detenerRegalo", "escribirRegalo", "ultimoPlazoRegalo", "resolverRegalo", "aceptarPruebaRegalo", "pedirPruebaRegalo",
  "sancionarRegalo", "levantarFrenoRegalo",
  "enVivos", "enVivo", "cortarEnVivo", "comentarEnVivo", "quitarComentarioEnVivo", "sinFaltaEnVivo", "levantarCorteEnVivo",
  "resumenJuego", "autoexclusiones", "autoexclusion", "verDatosExclusion", "pedidosExclusion", "anotarPedidoExclusion", "codigoPedidoExclusion", "aplicarPedidoExclusion",
  "descartarPedidoExclusion", "cobrosTarde", "intentosCuenta", "intentoCuenta", "verificarIntento", "decidirIntento", "constanciaExclusion", "informeJuego", "reglasJuego",
  "pagosSolos", "frenarPagoSolo", "apagarPagosSolos", "paises", "proponerPais", "textosDePais", "cargarTextoPais", "revisarTextoPais", "videollamadas", "agendarVideollamada", "resolverVideollamada",
  "certificados", "decidirCertificado", "cuentasBancarias", "decidirCuentaBancaria", "fotosPorRevisar", "decidirFoto",
  "premiosVideo", "corregirPremioVideo", "corregirTipoVideo", "retirarVideo", "riesgoContenido", "conversacionReportada", "ocultarPregunta", "mostrarPregunta", "escribirEnCaso", "evaluarFraude",
  "liberarCorreo", "invitados", "invitar", "retirarInvitado", "cuentasRegistradas", "bloqueosCuentas", "bloqueoVigente", "bloquearCuenta", "territorio", "registrarTerritorio", "departamentos", "municipios", "reintentarDevolucion", "leerCorte", "cortesLeidos", "porRevisarFinanzas", "revisarContracargo",
  "derechosFinanzas", "registrarGiro", "comisionesFinanzas", "bajarLibro", "reportePremios", "empezarTransmision", "terminarTransmision", "crearSenales", "clavesSenales", "bajarBoletosSellados", "descubrir", "ejemploDescubrir", "categoriasPremio", "proponerPesos", "riesgoRifas",
  "correoAutoridad", "personasDelCaso",
  "pedidosAprobacion", "aprobarPedido", "rechazarPedido", "proponerParametro", "proponerCambioLoteria", "actaAprobacion", "motivos",
  "aprobarRifaCon", "aprobarPremio", "devolverPremios", "pedirAceptarPapel", "aprobarPapel", "rechazarPapel", "documentosRifa", "bajarArchivo", "abrirFotoPersona", "abrirPortada", "abrirVideo", "bajarDocumentoRifa",
  "decidirSorteo", "volverALeer", "descartarLectura", "copiaGuardada", "cambiarFechaSorteo", "fechaEstaBien",
  "prorrogarEntrega", "pausarEntrega", "reanudarEntrega", "decidirGanador",
] as const satisfies readonly (keyof RepositorioServidor)[];
