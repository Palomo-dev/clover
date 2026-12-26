/**
 * Estado en memoria del grupo «dinero». `crearEstado()` arma una copia nueva con
 * las filas del diseño (g2 y fuente/A07…A12): las acciones la cambian y los
 * conteos de `pendientes()` salen de aquí.
 */
import type {
  Aprobacion, ClavePersona, DobleAprobacion, Fecha, FechaHora, IdCaso, IdMovimiento, IdRifa, IdUsuario, Motivo, Riesgo,
  Rol, Sugerencia,
} from "../../tipos/comun";
import type {
  Ajuste, CambioConfiguracion, ClaseAlerta, CategoriaPremio, CodigoEvidencia, DatoEtiquetado, DecisionAlerta, DocumentoEntrega,
  EstadoCaso, EstadoContracargo, EstadoDerechos, EstadoDesembolso, EstadoDevolucion, EstadoEntrega, FilaMatrizPermisos,
  LoteriaConfigurada, MensajeChat, OrigenCaso, PasoSeguimiento, ResolucionSoporte, RevisionEntrega, TamanoConfigurado,
  TipoCaso, TipoPartida,
} from "../../tipos/dinero";
import { TAMANOS_EJEMPLO } from "../../../reglas/tamano";
import { boleto } from "../../../locales/formato";
import { COMPRADORES_RF00148 } from "./datos";
import type { ExtraPropio } from "./util";
import type { Contexto } from "../contexto";
import { EXTRAS_SEMILLA } from "./semilla";

const h = (iso: string): FechaHora => `${iso.length === 16 ? iso + ":00" : iso}-05:00`;
const ap = (quien: ClavePersona, cuando: string): Aprobacion => ({ quien, cuando: h(cuando) });

// ───────────────────────────── Tipos internos ─────────────────────────────

export interface DesembolsoInterno {
  rifa: IdRifa;
  movimiento?: IdMovimiento;
  estado: EstadoDesembolso;
  pidio?: Aprobacion;
  vence?: Fecha;
  doble?: DobleAprobacion;
  retencionManual?: { motivo: Motivo; quien: ClavePersona; cuando: FechaHora };
  /** Estado antes de una retención manual (para «Liberar»). */
  previo?: EstadoDesembolso;
  pagado?: FechaHora;
  sugerencia?: Sugerencia;
}

export interface PartidaInterna {
  id: IdMovimiento;
  movimientos: IdMovimiento[];
  usuario: IdUsuario;
  tipo: TipoPartida;
  boleto?: number;
  detalle: string;
  valor: number;
  estado: "abierta" | "explicada" | "resuelta";
  nota?: string;
  caso?: IdCaso;
  devolucion?: IdMovimiento;
  contracargo?: IdMovimiento;
}

export interface ConciliacionInterna {
  rifa: IdRifa;
  clover: { boletos: number; valor: number };
  pasarela: { pagos: number; valor: number; contracargos: { cantidad: number; valor: number } };
  partidas: PartidaInterna[];
  conciliada: boolean;
  sugerencia?: Sugerencia;
}

export interface DerechosInternos {
  rifa: IdRifa;
  estado: EstadoDerechos;
  pagos: { movimiento: IdMovimiento; valor: number; cuando: FechaHora; comprobante: { nombre: string; formato: "PDF" | "JPG"; fecha: Fecha } }[];
  girado?: Fecha;
  saldoPedido?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  verificado?: Aprobacion;
}

export interface DevolucionInterna {
  id: IdMovimiento;
  rifa: IdRifa;
  destinatarios: { usuario: IdUsuario; boleto?: number; valor: number }[];
  motivo: Motivo;
  contexto?: string;
  /** null: la pidió el sistema (suspensión de la rifa). */
  pidio: Aprobacion | null;
  pedida: FechaHora;
  vence?: Fecha;
  estado: EstadoDevolucion;
  doble?: DobleAprobacion;
  retencion?: { motivo: Motivo; quien: ClavePersona; cuando: FechaHora };
  pagada?: Fecha;
  caso?: IdCaso;
  partida?: IdMovimiento;
  comision: number;
}

export interface ContracargoInterno {
  id: IdMovimiento;
  rifa: IdRifa;
  usuario: IdUsuario;
  boleto: number;
  valor: number;
  recibido: FechaHora;
  vence: Fecha;
  estado: EstadoContracargo;
  pago: { cuando: FechaHora; nominativoA: string; verificacionBanco: "aprobada" | "sin_verificacion" };
  motivoBanco: string;
  evidencias: { codigo: CodigoEvidencia; texto: string; disponible: boolean }[];
  alerta?: IdCaso;
  respuesta?: { quien: ClavePersona; cuando: FechaHora; evidencias: CodigoEvidencia[] };
  aceptado?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
}

export interface EntregaInterna {
  rifa: IdRifa;
  estado: EstadoEntrega;
  vence?: Fecha;
  agendada?: FechaHora;
  alerta?: IdCaso;
  pausada: boolean;
  cerrada?: { cuando: FechaHora; quien: ClavePersona };
  verificado?: { cuando: FechaHora; quien: ClavePersona };
  documentos: DocumentoEntrega[];
  revision: RevisionEntrega[];
  declaracion?: string;
  sugerencia?: Sugerencia;
  seguimiento: PasoSeguimiento[];
  reclamo?: { id: IdCaso; usuario: IdUsuario; asunto: string };
  correccion?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  /** Avisos que ya quedaron en la bitácora (A-17 premio prescrito, A-19 declaración vencida). */
  avisos?: { prescrito?: FechaHora; declaracion?: FechaHora };
}

export interface CasoInterno {
  id: IdCaso;
  tipo: TipoCaso;
  asunto: string;
  estado: EstadoCaso;
  participantes: { usuario: IdUsuario; papel?: "rifador" | "ganador" | "comprador" }[];
  rifa?: IdRifa;
  recibido: FechaHora;
  vence: FechaHora;
  responsable?: ClavePersona;
  riesgo?: Riesgo;
  confianza?: number;
  origen: OrigenCaso;
  canal?: string;
  sugerencia?: Sugerencia;
  // soporte
  mensaje?: { texto: string; cuando: FechaHora };
  hallazgos?: DatoEtiquetado[];
  /** A-07: clase de la alerta y datos del ingreso bloqueado. */
  clase?: ClaseAlerta;
  ingreso?: { canal: "app" | "panel"; motivo: string; intentos?: number; cuando: FechaHora };
  boleto?: { rifa: IdRifa; numero: number; libre: boolean; alternativas: number[] };
  pago?: { movimiento: IdMovimiento; valor: number; aprobado: FechaHora };
  resolucionSugerida?: ResolucionSoporte;
  respuestaSugerida?: string;
  // alerta
  cuentas?: { usuario: IdUsuario; documento: string; creada: Fecha; identidadVerificada?: Fecha; boletos: number; contracargos: number }[];
  relacionados?: DatoEtiquetado[];
  entregaPausable?: IdRifa;
  decisionSugerida?: { decision: DecisionAlerta; cuenta?: IdUsuario; pausarEntrega?: IdRifa };
  // bloqueo
  dato?: "enlace_pago" | "telefono";
  conversacion?: MensajeChat[];
  mensajeSugerido?: string;
  bloqueoVigente?: boolean;
  cierre?: { quien: ClavePersona; cuando: FechaHora; resultado: string; motivo?: Motivo; respuesta?: string };
}

export interface ConfiguracionInterna {
  vigenteDesde: Fecha;
  loterias: Omit<LoteriaConfigurada, "pendiente">[];
  ajustes: Omit<Ajuste, "pendiente">[];
  tamanos: Omit<TamanoConfigurado, "pendiente" | "rifasAbiertas">[];
  categorias: CategoriaPremio[];
  prohibidas: string[];
  matriz: FilaMatrizPermisos[];
  roles: Partial<Record<ClavePersona, Rol>>;
  cambios: CambioConfiguracion[];
}

export interface EstadoDinero {
  desembolsos: Map<IdRifa, DesembolsoInterno>;
  conciliaciones: Map<IdRifa, ConciliacionInterna>;
  derechos: Map<IdRifa, DerechosInternos>;
  devoluciones: Map<IdMovimiento, DevolucionInterna>;
  contracargos: Map<IdMovimiento, ContracargoInterno>;
  entregas: Map<IdRifa, EntregaInterna>;
  casos: Map<IdCaso, CasoInterno>;
  /** Cuentas de la app bloqueadas desde A9 (además del estado del usuario). */
  bloqueadas: Set<IdUsuario>;
  config: ConfiguracionInterna;
  corte: FechaHora;
  extras: Map<string, ExtraPropio>;
  secuencia: { mv: number; cs: number; cf: number };
}

// ───────────────────────────── A7 ─────────────────────────────

function desembolsos(): DesembolsoInterno[] {
  return [
    { rifa: "RF-00145", movimiento: "MV-004797", estado: "por_aprobar", pidio: ap("crios", "2026-12-01T11:30"), vence: "2026-12-04" },
    {
      rifa: "RF-00144", movimiento: "MV-004812", estado: "aprobacion_1", pidio: ap("jtorres", "2026-12-02T17:05"), vence: "2026-12-07",
      doble: {
        accion: "desembolso_mayor",
        motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" },
        primera: { quien: "dcardenas", cuando: "2026-12-04T09:15:22-05:00" },
      },
      sugerencia: {
        accion: "Aprobar",
        motivo: "No encuentro alertas en este desembolso: lo vendido coincide con la pasarela, el acta está firmada y la cuenta está verificada.",
        confianza: 96,
      },
    },
    { rifa: "RF-00147", movimiento: "MV-004809", estado: "por_aprobar", pidio: ap("agomez", "2026-12-03T11:05"), vence: "2026-12-09" },
    { rifa: "RF-00152", movimiento: "MV-004815", estado: "por_aprobar", pidio: ap("jtorres", "2026-12-03T14:30"), vence: "2026-12-09" },
    { rifa: "RF-00146", estado: "retenido" },
    { rifa: "RF-00149", estado: "retenido" },
    { rifa: "RF-00150", estado: "retenido" },
    { rifa: "RF-00153", estado: "retenido" },
    { rifa: "RF-00143", estado: "retenido" },
    { rifa: "RF-00139", estado: "retenido" },
  ];
}

function conciliaciones(): ConciliacionInterna[] {
  const contracargo = (mv: IdMovimiento, usuario: IdUsuario, alias: string, n: number): PartidaInterna => ({
    id: mv, movimientos: [mv], usuario, tipo: "contracargo", boleto: n, valor: -80_000, estado: "explicada",
    detalle: `Contracargo de ${alias} sobre el boleto N.º ${boleto(n, 1000)} · el titular no reconoce la compra`,
    nota: "Contracargo registrado · alerta CS-0424", contracargo: mv,
  });
  const conciliado = (rifa: IdRifa, boletos: number, valor: number): ConciliacionInterna => ({
    rifa, clover: { boletos, valor }, pasarela: { pagos: boletos, valor, contracargos: { cantidad: 0, valor: 0 } }, partidas: [], conciliada: true,
  });
  return [
    {
      rifa: "RF-00151",
      clover: { boletos: 88, valor: 13_200_000 },
      pasarela: { pagos: 89, valor: 13_350_000, contracargos: { cantidad: 0, valor: 0 } },
      conciliada: false,
      partidas: [
        {
          id: "MV-004801", movimientos: ["MV-004801"], usuario: "US-100552", tipo: "pago_sin_boleto", boleto: 93, valor: 150_000, estado: "abierta", caso: "CS-0418",
          detalle: "Pago aprobado el 03/12/2026 21:14 sin boleto: la reserva del N.º 0093 venció a las 21:13",
        },
        {
          id: "MV-004795", movimientos: ["MV-004795", "MV-004796"], usuario: "US-100631", tipo: "cobro_duplicado", boleto: 71, valor: 150_000,
          estado: "explicada", nota: "Devolución MV-004819 en trámite", devolucion: "MV-004819",
          detalle: "Cobro duplicado del boleto N.º 0071 · 02/12/2026 19:02 y 19:03",
        },
        {
          id: "MV-004803", movimientos: ["MV-004803"], usuario: "US-100745", tipo: "boleto_sin_pago", boleto: 92, valor: -150_000, estado: "abierta",
          detalle: "Boleto N.º 0092 emitido el 03/12/2026 20:29; la pasarela rechazó el pago a las 20:31",
        },
      ],
      sugerencia: {
        accion: "Anular el boleto N.º 0092 y emitir el N.º 0093",
        motivo: "Para andres.m: la pasarela rechazó el pago dos minutos después de emitir el boleto. Sugiero anular el boleto N.º 0092 y avisarle. Para juanca88: el boleto N.º 0093 sigue libre; el caso CS-0418 ya lo tiene Andrea Gómez.",
        confianza: 84,
      },
    },
    {
      rifa: "RF-00142",
      clover: { boletos: 640, valor: 51_200_000 },
      pasarela: { pagos: 641, valor: 51_280_000, contracargos: { cantidad: 5, valor: 400_000 } },
      conciliada: false,
      partidas: [
        {
          id: "MV-004804", movimientos: ["MV-004804"], usuario: "US-100318", tipo: "pago_sin_boleto", boleto: 512, valor: 80_000, estado: "abierta", caso: "CS-0417",
          detalle: "Pago aprobado el 03/12/2026 22:41 sin boleto: la reserva del N.º 0512 venció a las 22:40",
        },
        contracargo("MV-004611", "US-100877", "karen.h", 815),
        contracargo("MV-004612", "US-100877", "karen.h", 816),
        contracargo("MV-004613", "US-100877", "karen.h", 817),
        contracargo("MV-004630", "US-104512", "k.hoyos22", 818),
        contracargo("MV-004631", "US-104512", "k.hoyos22", 819),
      ],
      sugerencia: {
        accion: "Emitir el boleto N.º 0512",
        motivo: "El pago de pao.v llegó un minuto después de vencer la reserva y el boleto N.º 0512 sigue libre. Los cinco contracargos ya están explicados por la alerta CS-0424.",
        confianza: 81,
      },
    },
    conciliado("RF-00139", 100, 6_000_000),
    conciliado("RF-00144", 1000, 25_000_000),
    conciliado("RF-00145", 96, 8_640_000),
    conciliado("RF-00147", 100, 5_000_000),
    conciliado("RF-00148", 37, 1_110_000),
    conciliado("RF-00143", 100, 4_500_000),
    conciliado("RF-00146", 100, 2_000_000),
    conciliado("RF-00149", 100, 4_000_000),
    conciliado("RF-00150", 100, 5_500_000),
    conciliado("RF-00152", 100, 3_500_000),
    conciliado("RF-00153", 92, 2_300_000),
  ];
}

/** Rifas que salen en la cola de «Conciliación» (g2 A7-1); las demás solo alimentan A12. */
export const COLA_CONCILIACION: IdRifa[] = ["RF-00151", "RF-00142", "RF-00139", "RF-00144", "RF-00145", "RF-00147", "RF-00148"];

function derechos(): DerechosInternos[] {
  const comp = (rifa: IdRifa, fecha: Fecha) => ({ nombre: `Comprobante de consignación ${rifa}`, formato: "PDF" as const, fecha });
  return [
    { rifa: "RF-00158", estado: "pago_incompleto", pagos: [{ movimiento: "MV-004806", valor: 300_000, cuando: h("2026-12-02T19:30"), comprobante: comp("RF-00158", "2026-12-02") }] },
    { rifa: "RF-00157", estado: "por_verificar", pagos: [{ movimiento: "MV-004807", valor: 560_000, cuando: h("2026-12-03T09:48"), comprobante: comp("RF-00157", "2026-12-03") }] },
    { rifa: "RF-00156", estado: "por_verificar", pagos: [{ movimiento: "MV-004808", valor: 4_200_000, cuando: h("2026-12-03T15:12"), comprobante: comp("RF-00156", "2026-12-03") }] },
    { rifa: "RF-00159", estado: "por_verificar", pagos: [{ movimiento: "MV-004821", valor: 280_000, cuando: h("2026-12-04T08:10"), comprobante: comp("RF-00159", "2026-12-04") }] },
  ];
}

function devoluciones(): DevolucionInterna[] {
  const devuelta = (
    id: IdMovimiento, rifa: IdRifa, usuario: IdUsuario, valor: number, codigo: string, detalle: string,
    pidio: ClavePersona, pedida: string, a1: string, a2: string, pagada: Fecha,
  ): DevolucionInterna => ({
    id, rifa, destinatarios: [{ usuario, valor }], motivo: { codigo, detalle }, pidio: ap(pidio, pedida), pedida: h(pedida),
    estado: "devuelta", comision: 0, pagada,
    doble: { accion: "devolver_dinero", motivo: { codigo, detalle }, primera: ap("crios", a1), segunda: ap("dcardenas", a2) },
  });
  return [
    {
      id: "MV-004820", rifa: "RF-00148", destinatarios: COMPRADORES_RF00148.map((c) => ({ ...c, valor: 30_000 })),
      motivo: { codigo: "rifa_suspendida", detalle: "La factura del premio no está a nombre del rifador" },
      contexto: "suspendida por Valentina Ortiz el 01/12/2026 15:30",
      pidio: null, pedida: h("2026-12-01T15:31"), vence: "2026-12-04", estado: "aprobacion_1", comision: 0,
      doble: {
        accion: "devolver_dinero",
        motivo: { codigo: "rifa_suspendida", detalle: "La factura del premio no está a nombre del rifador" },
        primera: ap("vortiz", "2026-12-03T10:05"),
      },
    },
    {
      id: "MV-004819", rifa: "RF-00151", destinatarios: [{ usuario: "US-100631", boleto: 71, valor: 150_000 }],
      motivo: { codigo: "cobro_duplicado", detalle: "Cobro duplicado del boleto N.º 0071 el 02/12/2026 a las 19:02 y 19:03." },
      pidio: ap("agomez", "2026-12-03T08:31"), pedida: h("2026-12-03T08:31"), vence: "2026-12-09", estado: "por_aprobar", comision: 0,
      caso: "CS-0415", partida: "MV-004795",
    },
    devuelta("MV-004788", "RF-00147", "US-100552", 50_000, "cobro_duplicado", "Cobro duplicado del boleto N.º 0012 en la compra del 23/11/2026.", "agomez", "2026-11-24T10:10", "2026-11-25T09:00", "2026-11-25T11:20", "2026-11-28"),
    devuelta("MV-004761", "RF-00150", "US-100745", 55_000, "pago_sin_boleto", "Pago aprobado sin boleto: la reserva venció el 18/11/2026.", "jtorres", "2026-11-18T15:40", "2026-11-19T09:10", "2026-11-19T10:05", "2026-11-22"),
    devuelta("MV-004740", "RF-00145", "US-100318", 90_000, "cobro_duplicado", "Cobro duplicado del boleto N.º 0041 en la compra del 16/11/2026.", "agomez", "2026-11-17T16:00", "2026-11-18T08:45", "2026-11-18T09:30", "2026-11-20"),
  ];
}

function contracargos(): ContracargoInterno[] {
  const karen = (id: IdMovimiento, n: number, recibido: string, pago: string): ContracargoInterno => ({
    id, rifa: "RF-00142", usuario: "US-100877", boleto: n, valor: 80_000, recibido: h(recibido), vence: "2026-12-09", estado: "por_responder",
    pago: { cuando: h(pago), nominativoA: "Karen Hoyos", verificacionBanco: "aprobada" },
    motivoBanco: "El titular no reconoce la compra", alerta: "CS-0424",
    evidencias: [
      { codigo: "boleto_nominativo", texto: "Boleto nominativo a nombre del titular", disponible: true },
      { codigo: "identidad_verificada", texto: "Identidad verificada el 14/09/2026", disponible: true },
      { codigo: "segundo_paso", texto: "Ingreso con segundo paso en la compra", disponible: true },
      { codigo: "boleto_visto", texto: "Boleto visto en la app el 21/11/2026", disponible: true },
    ],
  });
  const hoyos = (id: IdMovimiento, n: number, recibido: string, pago: string): ContracargoInterno => ({
    id, rifa: "RF-00142", usuario: "US-104512", boleto: n, valor: 80_000, recibido: h(recibido), vence: "2026-12-10", estado: "por_responder",
    pago: { cuando: h(pago), nominativoA: "Karen Hoyos", verificacionBanco: "aprobada" },
    motivoBanco: "El titular no reconoce la compra", alerta: "CS-0424",
    evidencias: [
      { codigo: "boleto_nominativo", texto: "Boleto nominativo a nombre del titular", disponible: true },
      { codigo: "identidad_verificada", texto: "Identidad verificada el 01/12/2026", disponible: true },
      { codigo: "segundo_paso", texto: "Ingreso con segundo paso en la compra", disponible: true },
      { codigo: "boleto_visto", texto: "Boleto visto en la app el 02/12/2026", disponible: true },
    ],
  });
  return [
    karen("MV-004611", 815, "2026-12-02T09:12", "2026-11-20T20:14"),
    karen("MV-004612", 816, "2026-12-02T09:13", "2026-11-20T20:15"),
    karen("MV-004613", 817, "2026-12-02T09:15", "2026-11-20T20:16"),
    hoyos("MV-004630", 818, "2026-12-03T08:40", "2026-12-01T21:02"),
    hoyos("MV-004631", 819, "2026-12-03T08:41", "2026-12-01T21:03"),
  ];
}

// ───────────────────────────── A8 ─────────────────────────────

const REVISION_143: RevisionEntrega[] = [
  { codigo: "acta_nombre_boleto", texto: "El acta tiene el nombre de quien ganó y el número de boleto", marcado: true },
  { codigo: "acta_firmas", texto: "El acta tiene las firmas de quien rifa y de quien ganó", marcado: true },
  { codigo: "declaracion_firmada", texto: "La declaración juramentada está completa y firmada", marcado: true },
  { codigo: "fecha_entrega", texto: "La fecha de entrega es 03/12/2026", marcado: true },
  { codigo: "serial_factura", texto: "El serial del premio coincide con la factura", marcado: false },
];

function revisionVacia(fechaEntrega?: string): RevisionEntrega[] {
  return REVISION_143.map((r) => ({
    ...r, marcado: false,
    texto: r.codigo === "fecha_entrega" ? (fechaEntrega ? `La fecha de entrega es ${fechaEntrega}` : "La fecha de entrega coincide con el acta") : r.texto,
  }));
}

const docs = (acta?: string, declaracion?: string, foto?: string): DocumentoEntrega[] => {
  const d = (tipo: DocumentoEntrega["tipo"], formato: "PDF" | "JPG", subido?: string, paginas?: number): DocumentoEntrega => {
    const x: DocumentoEntrega = { tipo, formato };
    if (paginas) x.paginas = paginas;
    if (subido) x.subido = h(subido);
    return x;
  };
  return [d("acta", "PDF", acta, 2), d("declaracion", "PDF", declaracion, 1), d("foto", "JPG", foto)];
};

function cerrada(rifa: IdRifa, confirmado: string, verificado: string, quienVerifico: ClavePersona, agendo: string, para: string, subidos: string, cierre: string): EntregaInterna {
  return {
    rifa, estado: "cerrada", pausada: false,
    cerrada: { cuando: h(cierre), quien: "agomez" },
    verificado: { cuando: h(verificado), quien: quienVerifico },
    documentos: docs(subidos, subidos.replace(/:(\d\d)$/, (_, m: string) => ":" + String(Number(m) + 2).padStart(2, "0")), subidos.replace(/:(\d\d)$/, (_, m: string) => ":" + String(Number(m) + 3).padStart(2, "0"))),
    revision: revisionVacia().map((r) => ({ ...r, marcado: true })),
    seguimiento: [
      { texto: "Sorteo confirmado", cuando: h(confirmado), hecho: true },
      { texto: "Ganador verificado", cuando: h(verificado), hecho: true },
      { texto: "Entrega agendada", cuando: h(agendo), detalle: `para ${para}`, hecho: true },
      { texto: "Acta y declaración subidas", cuando: h(subidos), hecho: true },
      { texto: "Entrega cerrada", cuando: h(cierre), hecho: true },
    ],
  };
}

function entregas(): EntregaInterna[] {
  return [
    {
      rifa: "RF-00146", estado: "vencida", vence: "2026-11-29", pausada: false,
      verificado: { cuando: h("2026-10-30T14:05"), quien: "jtorres" },
      documentos: docs(), revision: revisionVacia(),
      reclamo: { id: "CS-0421", usuario: "US-100745", asunto: "Ganó la freidora y no se la han entregado" },
      sugerencia: {
        accion: "Abrir un caso de incumplimiento",
        motivo: "Hogar Bogotá S.A.S. también tiene la rifa RF-00139 por sortear. Sugiero abrir un caso de incumplimiento antes de liberar cualquier pago a este rifador.",
        confianza: 87,
      },
      seguimiento: [
        { texto: "Sorteo confirmado", cuando: h("2026-10-30T09:20"), hecho: true },
        { texto: "Ganador verificado", cuando: h("2026-10-30T14:05"), hecho: true },
        { texto: "Entrega sin agendar", detalle: "Plazo vencido el 29/11/2026", hecho: false },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    {
      rifa: "RF-00149", estado: "falta_declaracion", vence: "2026-12-19", pausada: false,
      verificado: { cuando: h("2026-11-19T14:20"), quien: "agomez" },
      documentos: docs("2026-12-02T10:15", undefined, "2026-12-02T10:17"),
      revision: revisionVacia("01/12/2026"),
      sugerencia: {
        accion: "Pedir corrección",
        motivo: "Falta la declaración juramentada de diana.s. El acta y la foto coinciden con el boleto N.º 0046. Sugiero pedirle al rifador que la suba antes del 19/12/2026.",
        confianza: 83,
      },
      seguimiento: [
        { texto: "Sorteo confirmado", cuando: h("2026-11-19T09:30"), hecho: true },
        { texto: "Ganadora verificada", cuando: h("2026-11-19T14:20"), hecho: true },
        { texto: "Entrega agendada", cuando: h("2026-11-25T11:00"), detalle: "para 01/12/2026 15:00", hecho: true },
        { texto: "Premio entregado según el rifador", cuando: h("2026-12-01T15:40"), hecho: true },
        { texto: "Acta subida", cuando: h("2026-12-02T10:15"), detalle: "falta la declaración", hecho: true },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    {
      rifa: "RF-00150", estado: "agendada", vence: "2026-12-21", agendada: h("2026-12-05T10:00"), alerta: "CS-0428", pausada: false,
      verificado: { cuando: h("2026-11-21T15:30"), quien: "jtorres" },
      documentos: docs(), revision: revisionVacia("05/12/2026"),
      seguimiento: [
        { texto: "Sorteo confirmado", cuando: h("2026-11-21T09:45"), hecho: true },
        { texto: "Ganador verificado", cuando: h("2026-11-21T15:30"), hecho: true },
        { texto: "Entrega agendada", cuando: h("2026-12-03T19:30"), detalle: "para 05/12/2026 10:00", hecho: true },
        { texto: "Premio entregado según el rifador", hecho: false },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    {
      rifa: "RF-00153", estado: "por_agendar", vence: "2026-12-28", alerta: "CS-0423", pausada: false,
      verificado: { cuando: h("2026-11-28T16:05"), quien: "agomez" },
      documentos: docs(), revision: revisionVacia(),
      seguimiento: [
        { texto: "Sorteo confirmado", cuando: h("2026-11-28T09:35"), hecho: true },
        { texto: "Ganadora verificada", cuando: h("2026-11-28T16:05"), hecho: true },
        { texto: "Entrega sin agendar", hecho: false },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    {
      rifa: "RF-00143", estado: "acta_por_revisar", vence: "2026-12-29", pausada: false,
      verificado: { cuando: h("2026-11-29T11:02"), quien: "jtorres" },
      documentos: docs("2026-12-03T18:22", "2026-12-03T18:24", "2026-12-03T18:25"),
      revision: REVISION_143.map((r) => ({ ...r })),
      declaracion: "Yo, Paola Vargas, declaro bajo juramento que el 03/12/2026 recibí de Ruedas de Boyacá S.A.S. el premio de la rifa RF-00143, una Bicicleta Specialized Rockhopper nueva, sin pagar ningún valor adicional, y que soy la titular del boleto N.º 0085.",
      sugerencia: {
        accion: "Revisar el serial antes de cerrar",
        motivo: "El acta y la declaración coinciden con la ganadora y con el boleto N.º 0085. La foto no deja ver el serial del marco: revísalo antes de cerrar o pide una foto nueva.",
        confianza: 91,
      },
      seguimiento: [
        { texto: "Sorteo confirmado", cuando: h("2026-11-29T09:40"), hecho: true },
        { texto: "Ganadora verificada", cuando: h("2026-11-29T11:02"), hecho: true },
        { texto: "Entrega agendada", cuando: h("2026-12-01T15:10"), detalle: "para 03/12/2026 16:00", hecho: true },
        { texto: "Premio entregado según el rifador", cuando: h("2026-12-03T16:30"), hecho: true },
        { texto: "Acta y declaración subidas", cuando: h("2026-12-03T18:22"), hecho: true },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    {
      rifa: "RF-00139", estado: "esperando_resultado", pausada: false, documentos: docs(), revision: revisionVacia(),
      seguimiento: [
        { texto: "Sorteo por confirmar", detalle: "Lotería de Bogotá 03/12/2026 22:30", hecho: false },
        { texto: "Ganador verificado", hecho: false },
        { texto: "Entrega cerrada", hecho: false },
      ],
    },
    cerrada("RF-00144", "2026-11-28T09:30", "2026-11-28T13:10", "jtorres", "2026-11-30T10:00", "02/12/2026 10:00", "2026-12-02T11:30", "2026-12-02T16:58"),
    cerrada("RF-00145", "2026-11-26T09:20", "2026-11-26T11:40", "agomez", "2026-11-27T09:15", "29/11/2026 11:00", "2026-11-30T10:05", "2026-11-30T16:20"),
    cerrada("RF-00147", "2026-11-27T09:25", "2026-11-27T12:15", "jtorres", "2026-11-28T15:00", "02/12/2026 17:00", "2026-12-02T18:40", "2026-12-03T09:10"),
    cerrada("RF-00152", "2026-11-22T09:35", "2026-11-22T14:00", "jtorres", "2026-11-24T10:30", "01/12/2026 14:00", "2026-12-01T17:20", "2026-12-02T11:40"),
  ];
}

// ───────────────────────────── A9 ─────────────────────────────

function casos(): CasoInterno[] {
  const casosSoporte: CasoInterno[] = [
    {
      id: "CS-0415", tipo: "soporte", asunto: "Me cobraron dos veces el boleto", estado: "esperando_finanzas", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-100631", papel: "comprador" }], rifa: "RF-00151", recibido: h("2026-12-02T19:20"), vence: h("2026-12-04T19:20"), responsable: "crios",
      mensaje: { texto: "Hola, compré el boleto N.º 0071 del iPhone y el banco me descontó dos veces $ 150.000. ¿Me pueden devolver uno de los dos cobros?", cuando: h("2026-12-02T19:20") },
      hallazgos: [
        { etiqueta: "Pagos", valor: "MV-004795 y MV-004796 · 02/12/2026 19:02 y 19:03" },
        { etiqueta: "Boleto N.º 0071", valor: "A nombre de diana.s" },
        { etiqueta: "Devolución", valor: "MV-004819 · $ 150.000 · por aprobar", enlace: { texto: "Ver en Finanzas", ruta: "/finanzas?pestana=devoluciones&id=MV-004819" } },
      ],
      resolucionSugerida: "devolver",
      respuestaSugerida: "Hola, diana.s. Confirmamos el cobro duplicado del boleto N.º 0071. La devolución de $ 150.000 está en trámite y llega al mismo medio de pago.",
    },
    {
      id: "CS-0418", tipo: "soporte", asunto: "Pagué y no me llegó el boleto", estado: "abierto", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-100552", papel: "comprador" }], rifa: "RF-00151", recibido: h("2026-12-03T21:30"), vence: h("2026-12-05T21:30"), responsable: "agomez",
      mensaje: { texto: "Hola, pagué $ 150.000 por un boleto del iPhone a las 21:14 y en la app me sale que la reserva se venció. El banco ya me descontó. ¿Me dan el boleto o me devuelven la plata?", cuando: h("2026-12-03T21:30") },
      hallazgos: [
        { etiqueta: "Pago", valor: "MV-004801" },
        { etiqueta: "Valor", valor: "$ 150.000" },
        { etiqueta: "Aprobado por la pasarela", valor: "03/12/2026 21:14" },
        { etiqueta: "Reserva", valor: "N.º 0093 · de 21:03 a 21:13 (10 minutos)" },
        { etiqueta: "Boleto N.º 0093", valor: "Sigue libre" },
        { etiqueta: "Rifa", valor: "En venta · 88 de 100 vendidos · sorteo 09/12/2026 23:00" },
        { etiqueta: "Conciliación", valor: "Partida abierta de + $ 150.000 en Finanzas", enlace: { texto: "Ver en Finanzas", ruta: "/finanzas?pestana=conciliacion&id=RF-00151" } },
      ],
      boleto: { rifa: "RF-00151", numero: 93, libre: true, alternativas: [95, 97, 99] },
      pago: { movimiento: "MV-004801", valor: 150_000, aprobado: h("2026-12-03T21:14") },
      sugerencia: {
        accion: "Emitir el boleto N.º 0093",
        motivo: "Emitir el boleto N.º 0093 a nombre de juanca88. El pago está aprobado, llegó un minuto después de vencer la reserva, el boleto sigue libre y la rifa sigue en venta.",
        confianza: 88,
      },
      resolucionSugerida: "emitir_boleto",
      respuestaSugerida: "Hola, juanca88. Tu pago de $ 150.000 llegó un minuto después de vencer la reserva. Ya emitimos a tu nombre el boleto N.º 0093 de la rifa iPhone 17 Pro; lo ves en Boletos. Gracias por avisarnos.",
    },
    {
      id: "CS-0417", tipo: "soporte", asunto: "Pagué y la reserva se venció", estado: "abierto", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-100318", papel: "comprador" }], rifa: "RF-00142", recibido: h("2026-12-03T22:55"), vence: h("2026-12-05T22:55"), responsable: "jtorres",
      mensaje: { texto: "Pagué $ 80.000 por el boleto N.º 0512 de la moto y la app dice que la reserva se venció. ¿Qué pasa con mi plata?", cuando: h("2026-12-03T22:55") },
      hallazgos: [
        { etiqueta: "Pago", valor: "MV-004804" },
        { etiqueta: "Valor", valor: "$ 80.000" },
        { etiqueta: "Aprobado por la pasarela", valor: "03/12/2026 22:41" },
        { etiqueta: "Reserva", valor: "N.º 0512 · de 22:30 a 22:40 (10 minutos)" },
        { etiqueta: "Boleto N.º 0512", valor: "Sigue libre" },
        { etiqueta: "Rifa", valor: "En venta · 640 de 1.000 vendidos · sorteo 15/01/2027 23:00" },
        { etiqueta: "Conciliación", valor: "Partida abierta de + $ 80.000 en Finanzas", enlace: { texto: "Ver en Finanzas", ruta: "/finanzas?pestana=conciliacion&id=RF-00142" } },
      ],
      boleto: { rifa: "RF-00142", numero: 512, libre: true, alternativas: [513, 514, 520] },
      pago: { movimiento: "MV-004804", valor: 80_000, aprobado: h("2026-12-03T22:41") },
      sugerencia: {
        accion: "Emitir el boleto N.º 0512",
        motivo: "El pago llegó un minuto después de vencer la reserva, el boleto N.º 0512 sigue libre y la rifa sigue en venta.",
        confianza: 86,
      },
      resolucionSugerida: "emitir_boleto",
      respuestaSugerida: "Hola, pao.v. Tu pago de $ 80.000 llegó un minuto después de vencer la reserva. Ya emitimos a tu nombre el boleto N.º 0512 de la rifa Moto Yamaha MT-03 2027; lo ves en Boletos.",
    },
    {
      id: "CS-0421", tipo: "soporte", asunto: "Gané la freidora y no me la han entregado", estado: "abierto", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-100745", papel: "ganador" }], rifa: "RF-00146", recibido: h("2026-12-03T08:12"), vence: h("2026-12-06T08:12"), responsable: "agomez",
      mensaje: { texto: "Gané la freidora de aire con el boleto N.º 0030 el 29/10 y ya pasó más de un mes. El rifador no me contesta los mensajes.", cuando: h("2026-12-03T08:12") },
      hallazgos: [
        { etiqueta: "Entrega", valor: "Vencida el 29/11/2026 · sin acta ni declaración", enlace: { texto: "Ver en Entregas", ruta: "/entregas?id=RF-00146" } },
        { etiqueta: "Desembolso", valor: "Retenido · $ 1.782.000" },
        { etiqueta: "Alerta", valor: "CS-0426 · rifador con entrega vencida y otra rifa por sortear" },
      ],
      sugerencia: {
        accion: "Responder y abrir un caso de incumplimiento",
        motivo: "La entrega venció el 29/11/2026 y el desembolso sigue retenido. Sugiero responderle a andres.m con lo que sigue y abrir el caso de incumplimiento desde Entregas.",
        confianza: 80,
      },
      resolucionSugerida: "responder",
      respuestaSugerida: "Hola, andres.m. Confirmamos que la entrega de tu freidora está vencida. Ya le pedimos al rifador que la entregue y el pago al rifador sigue retenido hasta que lo haga. Te avisamos aquí.",
    },
    {
      id: "CS-0419", tipo: "soporte", asunto: "¿Cómo sé que el sorteo es real?", estado: "abierto", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-100214", papel: "comprador" }], rifa: "RF-00142", recibido: h("2026-12-04T09:05"), vence: h("2026-12-06T09:05"), responsable: "jtorres",
      mensaje: { texto: "Compré el boleto N.º 0427 de la moto. ¿Cómo sé que el sorteo es real y que no lo escogen ustedes?", cuando: h("2026-12-04T09:05") },
      hallazgos: [
        { etiqueta: "Boleto N.º 0427", valor: "A nombre de laura.r" },
        { etiqueta: "Sorteo", valor: "Lotería de Medellín · 15/01/2027 23:00 · 3 últimas cifras del premio mayor" },
        { etiqueta: "Autorización", valor: "Res. 0000 de 2026" },
      ],
      resolucionSugerida: "responder",
      respuestaSugerida: "Hola, laura.r. El ganador sale de las 3 últimas cifras del premio mayor de la Lotería de Medellín del 15/01/2027. Clover no escoge el número: lo confirma con dos fuentes y lo publica en la rifa.",
    },
  ];

  const alertas: CasoInterno[] = [
    {
      id: "CS-0424", tipo: "alerta", asunto: "Contracargos repetidos", estado: "abierto", origen: "regla", riesgo: "alto", confianza: 97,
      participantes: [{ usuario: "US-100877" }, { usuario: "US-104512" }], rifa: "RF-00142",
      recibido: h("2026-12-03T09:31"), vence: h("2026-12-06T09:31"), responsable: "vortiz",
      sugerencia: {
        accion: "Responder los contracargos con evidencia",
        motivo: "Los 5 contracargos de RF-00142 vienen de dos cuentas con el mismo documento. Sugiero responderlos con evidencia y decidir la alerta CS-0423 antes de pagar el premio de RF-00153.",
        confianza: 97,
      },
      cuentas: [
        { usuario: "US-100877", documento: "•••• 4821", creada: "2026-09-14", identidadVerificada: "2026-09-14", boletos: 4, contracargos: 3 },
        { usuario: "US-104512", documento: "•••• 4821", creada: "2026-12-01", identidadVerificada: "2026-12-01", boletos: 2, contracargos: 2 },
      ],
      relacionados: [
        { etiqueta: "CS-0423", valor: "Varias cuentas con el mismo documento", enlace: { texto: "Ver", ruta: "/reclamos?pestana=alertas&id=CS-0423" } },
        { etiqueta: "MV-004611 a MV-004631", valor: "5 contracargos en Finanzas", enlace: { texto: "Ver", ruta: "/finanzas?pestana=contracargos" } },
      ],
    },
    {
      id: "CS-0423", tipo: "alerta", asunto: "Varias cuentas con el mismo documento", estado: "abierto", origen: "asistente", riesgo: "alto", confianza: 94,
      participantes: [{ usuario: "US-100877" }, { usuario: "US-104512" }],
      recibido: h("2026-12-04T07:58"), vence: h("2026-12-07T07:58"), responsable: "agomez",
      sugerencia: {
        accion: "Bloquear k.hoyos22 y pausar la entrega de RF-00153",
        motivo: "Las cuentas karen.h y k.hoyos22 usan el mismo documento terminado en 4821 y el mismo dispositivo. Entre las dos hicieron 5 contracargos en 48 horas sobre RF-00142. Sugiero bloquear k.hoyos22 y pausar la entrega de RF-00153, que ganó karen.h.",
        confianza: 94,
      },
      cuentas: [
        { usuario: "US-100877", documento: "•••• 4821", creada: "2026-09-14", identidadVerificada: "2026-09-14", boletos: 4, contracargos: 3 },
        { usuario: "US-104512", documento: "•••• 4821", creada: "2026-12-01", identidadVerificada: "2026-12-01", boletos: 2, contracargos: 2 },
      ],
      relacionados: [
        { etiqueta: "CS-0424", valor: "Contracargos repetidos", enlace: { texto: "Ver", ruta: "/reclamos?pestana=alertas&id=CS-0424" } },
        { etiqueta: "RF-00153", valor: "karen.h ganó el boleto N.º 0081 (entrega por agendar)", enlace: { texto: "Ver", ruta: "/entregas?id=RF-00153" } },
        { etiqueta: "MV-004611 a MV-004631", valor: "5 contracargos en Finanzas", enlace: { texto: "Ver", ruta: "/finanzas?pestana=contracargos" } },
      ],
      entregaPausable: "RF-00153",
      decisionSugerida: { decision: "bloquear_una", cuenta: "US-104512", pausarEntrega: "RF-00153" },
    },
    {
      id: "CS-0425", tipo: "alerta", asunto: "Compra masiva", estado: "abierto", origen: "regla", riesgo: "medio", confianza: 76,
      participantes: [{ usuario: "US-104871" }], rifa: "RF-00142", recibido: h("2026-12-04T10:12"), vence: h("2026-12-07T10:12"),
      sugerencia: {
        accion: "Pedir verificación de identidad",
        motivo: "compras.ya compró 40 boletos en 9 minutos con la misma tarjeta, cuatro días después de crear la cuenta y sin verificar su identidad. Sugiero pedirle la verificación antes de decidir un bloqueo.",
        confianza: 76,
      },
      cuentas: [{ usuario: "US-104871", documento: "•••• 3307", creada: "2026-11-30", boletos: 40, contracargos: 0 }],
      relacionados: [{ etiqueta: "RF-00142", valor: "40 boletos de 1.000 (4 %) en 9 minutos", enlace: { texto: "Ver", ruta: "/fiscalizacion/rifas" } }],
    },
    {
      id: "CS-0426", tipo: "alerta", asunto: "Rifador con entrega vencida y otra rifa por sortear", estado: "abierto", origen: "asistente", riesgo: "medio", confianza: 71,
      participantes: [{ usuario: "US-101377", papel: "rifador" }], rifa: "RF-00146", recibido: h("2026-12-03T22:30"), vence: h("2026-12-06T22:30"), responsable: "vortiz",
      sugerencia: {
        accion: "Retener los pagos y abrir un caso de incumplimiento",
        motivo: "Hogar Bogotá S.A.S. tiene la entrega de RF-00146 vencida desde el 29/11/2026 y la rifa RF-00139 por confirmar. Sugiero retener cualquier pago a este rifador y abrir un caso de incumplimiento.",
        confianza: 71,
      },
      cuentas: [{ usuario: "US-101377", documento: "NIT •••• 000-0", creada: "2026-03-02", identidadVerificada: "2026-03-05", boletos: 0, contracargos: 0 }],
      relacionados: [
        { etiqueta: "CS-0421", valor: "andres.m · Ganó la freidora y no se la han entregado", enlace: { texto: "Ver", ruta: "/reclamos?id=CS-0421" } },
        { etiqueta: "RF-00139", valor: "Nevera Samsung 400 L · sorteo por confirmar", enlace: { texto: "Ver", ruta: "/entregas?id=RF-00139" } },
      ],
    },
  ];

  const usuario = (id: IdUsuario, alias: string, papel: "rifador" | "ganador" | "comprador", nombre?: string) => {
    const u: { id: IdUsuario; alias: string; nombre?: string } = { id, alias };
    if (nombre) u.nombre = nombre;
    return { tipo: "usuario" as const, usuario: u, papel };
  };
  const bloqueos: CasoInterno[] = [
    {
      id: "CS-0428", tipo: "bloqueo", asunto: "Enlace de pago bloqueado", estado: "abierto", origen: "regla", riesgo: "alto", confianza: 89, dato: "enlace_pago", bloqueoVigente: true,
      participantes: [{ usuario: "US-101203", papel: "rifador" }, { usuario: "US-100552", papel: "ganador" }], rifa: "RF-00150",
      recibido: h("2026-12-03T19:52"), vence: h("2026-12-05T19:52"),
      conversacion: [
        { autor: usuario("US-100552", "juanca88", "ganador", "Juan Carlos Pineda"), cuando: h("2026-12-03T19:40"), partes: [{ tipo: "texto", texto: "Hola, ¿cuándo me llevan la lavadora?" }] },
        {
          autor: usuario("US-101203", "Electro Antioquia S.A.S.", "rifador", "Electro Antioquia S.A.S."), cuando: h("2026-12-03T19:52"),
          partes: [{ tipo: "texto", texto: "Hola, juanca88. La entrega es el sábado 05/12/2026 a las 10:00. El transporte a domicilio vale $ 60.000, págalo aquí: " }, { tipo: "bloqueado", dato: "enlace_pago" }],
        },
        { autor: { tipo: "sistema" }, cuando: h("2026-12-03T19:52"), partes: [{ tipo: "texto", texto: "Clover bloqueó un enlace de pago. Los pagos solo se hacen dentro de Clover." }] },
        { autor: usuario("US-100552", "juanca88", "ganador", "Juan Carlos Pineda"), cuando: h("2026-12-03T19:55"), partes: [{ tipo: "texto", texto: "¿Tengo que pagar el transporte?" }] },
      ],
      sugerencia: {
        accion: "Advertir al rifador y escribirle al ganador",
        motivo: "El rifador le está cobrando al ganador por entregar el premio. El premio se entrega sin costo para el ganador. Sugiero advertir al rifador y escribirle a juanca88.",
        confianza: 89,
      },
      mensajeSugerido: "Hola, juanca88. La entrega del premio no tiene ningún costo para ti. No pagues por fuera de Clover. Si el rifador te vuelve a cobrar, avísanos aquí.",
    },
    {
      id: "CS-0427", tipo: "bloqueo", asunto: "Teléfono bloqueado", estado: "abierto", origen: "regla", riesgo: "medio", confianza: 68, dato: "telefono", bloqueoVigente: true,
      participantes: [{ usuario: "US-102118", papel: "rifador" }, { usuario: "US-100631", papel: "comprador" }], rifa: "RF-00151",
      recibido: h("2026-12-04T08:40"), vence: h("2026-12-06T08:40"),
      conversacion: [
        { autor: usuario("US-100631", "diana.s", "comprador", "Diana Salazar"), cuando: h("2026-12-04T08:31"), partes: [{ tipo: "texto", texto: "Hola, ¿el iPhone es nuevo y sellado?" }] },
        {
          autor: usuario("US-102118", "Tecno Pereira S.A.S.", "rifador", "Tecno Pereira S.A.S."), cuando: h("2026-12-04T08:40"),
          partes: [{ tipo: "texto", texto: "Hola, diana.s. Sí, nuevo y sellado, con factura. Si quieres más detalles escríbeme al " }, { tipo: "bloqueado", dato: "telefono" }],
        },
        { autor: { tipo: "sistema" }, cuando: h("2026-12-04T08:40"), partes: [{ tipo: "texto", texto: "Clover bloqueó un número de teléfono. Las conversaciones se quedan dentro de Clover." }] },
      ],
      sugerencia: {
        accion: "Mantener el bloqueo",
        motivo: "El rifador compartió un teléfono para seguir la conversación por fuera. No hay cobro ni enlace de pago. Sugiero mantener el bloqueo y recordarle las reglas del chat.",
        confianza: 68,
      },
      mensajeSugerido: "Hola, diana.s. Por tu seguridad, la conversación con el rifador sigue dentro de Clover. Si tienes otra pregunta sobre el premio, escríbela aquí.",
    },
  ];

  // Casos ya cerrados (segmento «Cerrados»), para que la paginación sea real.
  const asuntos = [
    "No me llega el código para ingresar", "¿Puedo cambiar el número de mi boleto?", "Quiero cambiar mi correo", "¿Cuándo juega la rifa de la moto?",
    "No veo mi boleto en la app", "¿El premio incluye el SOAT?", "Me cobraron y no aparece el pago", "¿Puedo comprar desde el exterior?",
    "Quiero borrar mi cuenta", "¿Dónde veo el resultado del sorteo?", "La app se cierra al pagar", "¿Me pueden enviar la factura?",
    "No puedo subir mi documento", "¿Cuántos boletos puedo comprar?",
  ];
  const personas: ClavePersona[] = ["agomez", "jtorres", "agomez", "jtorres", "vortiz"];
  const rifas: IdRifa[] = ["RF-00142", "RF-00151", "RF-00143", "RF-00144", "RF-00145"];
  const cerrados: CasoInterno[] = asuntos.map((asunto, i) => {
    const dia = 26 + Math.floor(i / 3);
    const fecha = dia <= 30 ? `2026-11-${dia}` : `2026-12-0${dia - 30}`;
    const recibido = h(`${fecha}T${String(8 + (i % 10)).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}`);
    const quien = personas[i % personas.length] ?? "agomez";
    return {
      id: `CS-${String(401 + i).padStart(4, "0")}` as IdCaso, tipo: "soporte", asunto, estado: "cerrado", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: `US-${105001 + i * 2}` as IdUsuario, papel: "comprador" }], rifa: rifas[i % rifas.length] ?? "RF-00142",
      recibido, vence: h(`${fecha}T23:59`), responsable: quien,
      mensaje: { texto: asunto, cuando: recibido },
      respuestaSugerida: "",
      cierre: { quien, cuando: recibido.replace(/T(\d\d)/, (_, x: string) => `T${String(Number(x) + 2).padStart(2, "0")}`), resultado: "Respondido con información" },
    };
  });
  cerrados.push(
    {
      id: "CS-0416", tipo: "soporte", asunto: "¿Puedo comprar un boleto para otra persona?", estado: "cerrado", origen: "usuario", canal: "Ayuda en la app",
      participantes: [{ usuario: "US-105012", papel: "comprador" }], rifa: "RF-00142", recibido: h("2026-12-03T17:40"), vence: h("2026-12-05T17:40"), responsable: "agomez",
      mensaje: { texto: "Hola, ¿puedo comprar un boleto de la moto a nombre de mi mamá?", cuando: h("2026-12-03T17:40") },
      respuestaSugerida: "",
      cierre: {
        quien: "agomez", cuando: h("2026-12-04T10:38"), resultado: "Resuelto con información",
        respuesta: "Hola. Cada boleto es nominativo y queda a nombre de quien lo compra con su cuenta verificada. Tu mamá puede crear su cuenta y comprarlo ella misma.",
      },
    },
    {
      id: "CS-0420", tipo: "alerta", asunto: "Compra masiva", estado: "cerrado", origen: "regla", riesgo: "medio", confianza: 72,
      participantes: [{ usuario: "US-105020" }], rifa: "RF-00142", recibido: h("2026-12-02T20:15"), vence: h("2026-12-05T20:15"), responsable: "vortiz",
      cuentas: [{ usuario: "US-105020", documento: "•••• 5512", creada: "2026-05-14", identidadVerificada: "2026-05-14", boletos: 12, contracargos: 0 }],
      cierre: {
        quien: "vortiz", cuando: h("2026-12-03T09:20"), resultado: "Alerta descartada",
        motivo: { codigo: "falso_positivo_compra", detalle: "Compra de 12 boletos para un regalo de empresa, con factura y cuenta verificada." },
      },
    },
    {
      id: "CS-0422", tipo: "bloqueo", asunto: "Teléfono bloqueado", estado: "cerrado", origen: "regla", riesgo: "bajo", confianza: 54, dato: "telefono", bloqueoVigente: false,
      participantes: [{ usuario: "US-101202", papel: "rifador" }, { usuario: "US-105030", papel: "comprador" }], rifa: "RF-00147",
      recibido: h("2026-12-02T11:05"), vence: h("2026-12-04T11:05"), responsable: "agomez",
      conversacion: [
        { autor: usuario("US-101202", "Gamer Store Bogotá S.A.S.", "rifador", "Gamer Store Bogotá S.A.S."), cuando: h("2026-12-02T11:05"), partes: [{ tipo: "texto", texto: "La consola trae garantía de 12 meses; el número de la garantía es " }, { tipo: "bloqueado", dato: "telefono" }] },
      ],
      cierre: {
        quien: "agomez", cuando: h("2026-12-02T15:40"), resultado: "Bloqueo levantado",
        motivo: { codigo: "dato_autorizado", detalle: "Era la línea de garantía del fabricante, publicada en la factura." },
      },
    },
  );
  // A-07: una alerta de ingreso bloqueado ya revisada (la crea soporte al bloquear un ingreso).
  const i = cerrados.findIndex((c) => c.id === "CS-0414");
  if (i >= 0) {
    cerrados[i] = {
      id: "CS-0414", tipo: "alerta", clase: "ingreso_bloqueado", asunto: "Ingreso bloqueado", estado: "cerrado", origen: "sistema",
      riesgo: "medio", participantes: [{ usuario: "US-104871" }], recibido: h("2026-12-02T23:47"), vence: h("2026-12-05T23:47"),
      responsable: "agomez", canal: "app",
      ingreso: { canal: "app", motivo: "Códigos de ingreso fallidos", intentos: 3, cuando: h("2026-12-02T23:47") },
      cuentas: [{ usuario: "US-104871", documento: "•••• 3307", creada: "2026-11-30", boletos: 0, contracargos: 0 }],
      cierre: {
        quien: "agomez", cuando: h("2026-12-03T08:15"), resultado: "Alerta descartada",
        motivo: { codigo: "falso_positivo_compra", detalle: "El usuario pidió un código nuevo y entró con el segundo paso." },
      },
    };
  }
  return [...casosSoporte, ...alertas.map((a) => ({ ...a, clase: "fraude" as const })), ...bloqueos, ...cerrados];
}

// ───────────────────────────── A11 ─────────────────────────────

function configuracion(): ConfiguracionInterna {
  const fila = (codigo: string, permiso: string, v: [string, string, string, string, string, string]): FilaMatrizPermisos => {
    const m = (x: string) => (x === "Sí" ? "si" : x === "Proponer" ? "proponer" : x === "Ver" ? "ver" : "no") as FilaMatrizPermisos["valores"]["operaciones"];
    return {
      codigo, permiso,
      valores: { operaciones: m(v[0]), finanzas: m(v[1]), moderacion: m(v[2]), cumplimiento: m(v[3]), superadministrador: m(v[4]), fiscalizacion: m(v[5]) },
    };
  };
  const NO = "—";
  return {
    vigenteDesde: "2026-11-01",
    loterias: [
      { loteria: "medellin", dia: "viernes", hora: "23:00", cifras: [2, 3, 4], rifasAbiertas: [{ id: "RF-00142", estado: "en_venta" }], habilitada: true },
      { loteria: "manizales", dia: "miercoles", hora: "23:00", cifras: [2, 3, 4], rifasAbiertas: [{ id: "RF-00151", estado: "en_venta" }], habilitada: true },
      { loteria: "bogota", dia: "jueves", hora: "22:30", cifras: [2, 3, 4], rifasAbiertas: [{ id: "RF-00139", estado: "sorteo_por_confirmar" }], habilitada: true },
      { loteria: "boyaca", dia: "sabado", hora: "22:40", cifras: [2, 3, 4], rifasAbiertas: [], habilitada: true },
    ],
    ajustes: [
      { clave: "derechos", nombre: "Derechos de explotación", ayuda: "Del total de boletos emitidos. Los paga el rifador por adelantado.", unidad: "porcentaje", valor: 14 },
      { clave: "premio_minimo", nombre: "Premio mínimo, autorizadas", ayuda: "Valor del premio frente al total emitido. Lo fija la norma.", unidad: "porcentaje", valor: 40 },
      { clave: "premio_minimo_verificada", nombre: "Premio mínimo, verificadas por Clover", ayuda: "Valor del premio frente al total emitido. Es una regla de Clover.", unidad: "porcentaje", valor: 30 },
      { clave: "comision", nombre: "Comisión de Clover", ayuda: "De lo vendido. Se descuenta del desembolso.", unidad: "porcentaje", valor: 8 },
      { clave: "pasarela", nombre: "Costo de la pasarela", ayuda: "De lo vendido, por transacción. Se descuenta del desembolso.", unidad: "porcentaje", valor: 2.9 },
      { clave: "rifas_mes", nombre: "Rifas al mes por rifador", ayuda: "Cuenta las creadas en el mes.", unidad: "rifas", valor: 2 },
      { clave: "dias_sorteo", nombre: "Días entre la creación y el sorteo", ayuda: "El sorteo queda a más de estos días.", unidad: "dias", valor: 30 },
      { clave: "plazo_entrega", nombre: "Plazo para entregar el premio", ayuda: "Desde que se confirma el sorteo.", unidad: "dias", valor: 30 },
      { clave: "umbral_desembolso", nombre: "Desembolso con doble aprobación", ayuda: "Por encima de este valor, dos personas aprueban.", unidad: "pesos", valor: 20_000_000 },
      { clave: "regalo_dinero", nombre: "Regalo en dinero", ayuda: "Lo pasa el rifador, directo a quien gana. Clover no recibe esa plata.", unidad: "si_no", valor: 1 },
    ],
    tamanos: TAMANOS_EJEMPLO.map((t) => ({ ...t })),
    categorias: [
      { codigo: "motos", nombre: "Motos y vehículos eléctricos nuevos", habilitada: true },
      { codigo: "bicicletas", nombre: "Bicicletas y patinetas", habilitada: true },
      { codigo: "tecnologia", nombre: "Celulares, portátiles y tabletas", habilitada: true },
      { codigo: "consolas", nombre: "Consolas y videojuegos", habilitada: true },
      { codigo: "television", nombre: "Televisores, audio y cámaras", habilitada: true },
      { codigo: "electrodomesticos", nombre: "Electrodomésticos", habilitada: true },
      { codigo: "herramientas", nombre: "Herramientas", habilitada: true },
      { codigo: "instrumentos", nombre: "Instrumentos musicales", habilitada: true },
      { codigo: "deportes", nombre: "Deportes", habilitada: false },
    ],
    prohibidas: [
      "Dinero en efectivo, transferencias, cheques o criptomonedas", "Bonos o tarjetas canjeables por dinero", "Bienes usados o reacondicionados",
      "Armas y municiones", "Bebidas alcohólicas y tabaco", "Medicamentos", "Animales",
    ],
    matriz: [
      fila("tablero", "Ver el tablero y las colas", ["Sí", "Sí", "Sí", "Sí", "Sí", NO]),
      fila("perfiles", "Aprobar o rechazar perfiles", ["Sí", NO, NO, "Sí", "Sí", NO]),
      fila("rifas", "Aprobar, devolver o rechazar rifas", ["Sí", NO, NO, "Sí", "Sí", NO]),
      fila("autorizaciones", "Radicar y registrar autorizaciones", ["Sí", NO, NO, "Sí", "Sí", NO]),
      fila("sorteos", "Confirmar resultados de sorteos", ["Sí", NO, NO, NO, "Sí", NO]),
      fila("entregas", "Cerrar entregas", ["Sí", NO, NO, NO, "Sí", NO]),
      fila("pedir_desembolsos", "Pedir desembolsos", ["Sí", "Sí", NO, NO, "Sí", NO]),
      fila("aprobar_desembolsos", "Aprobar desembolsos", [NO, "Sí", NO, NO, "Sí", NO]),
      fila("devoluciones", "Pedir y aprobar devoluciones", [NO, "Sí", NO, "Sí", "Sí", NO]),
      fila("casos", "Resolver casos y alertas de fraude", ["Sí", NO, NO, "Sí", "Sí", NO]),
      fila("moderar", "Moderar videos y reportes", [NO, NO, "Sí", NO, "Sí", NO]),
      fila("sancionar", "Sancionar usuarios", [NO, NO, "Sí", "Sí", "Sí", NO]),
      fila("bitacora", "Ver la bitácora", ["Sí", "Sí", "Sí", "Sí", "Sí", "Ver"]),
      fila("exportar", "Exportar reportes y bitácora", [NO, "Sí", NO, "Sí", "Sí", "Sí"]),
      fila("porcentajes", "Cambiar porcentajes y loterías", [NO, "Proponer", NO, "Proponer", "Sí", NO]),
      fila("roles", "Gestionar roles y permisos", [NO, NO, NO, NO, "Sí", NO]),
      fila("fiscalizacion", "Consultar la fiscalización", [NO, NO, NO, "Ver", "Sí", "Sí"]),
    ],
    roles: {},
    cambios: [
      {
        id: "CF-0007", objeto: { tipo: "ajuste", clave: "pasarela" }, nombre: "Costo de la pasarela", anterior: 2.9, nuevo: 3.1, vigenteDesde: "2027-01-01",
        doble: {
          accion: "cambiar_porcentajes",
          motivo: { codigo: "tarifa_proveedor", detalle: "La pasarela nos avisó la nueva tarifa el 01/12/2026." },
          primera: ap("crios", "2026-12-03T16:45"),
        },
        comunicado: { nombre: "Comunicado de la pasarela · nueva tarifa", fecha: "2026-12-01" },
        efecto: { vendido: 25_000_000, netoActual: 22_275_000, netoNuevo: 22_225_000 },
        estado: "pendiente",
      },
      // Los que ya rigen: salen en «Últimos cambios».
      {
        id: "CF-0006", objeto: { tipo: "ajuste", clave: "rifas_mes" }, nombre: "Rifas al mes por rifador", anterior: 1, nuevo: 2, vigenteDesde: "2026-11-01",
        doble: {
          accion: "cambiar_porcentajes", motivo: { codigo: "comite_producto", detalle: "Dos rifas al mes por rifador desde noviembre." },
          primera: ap("crios", "2026-10-28T09:20"), segunda: ap("dcardenas", "2026-10-28T15:05"),
        },
        estado: "aprobado",
      },
      {
        id: "CF-0005", objeto: { tipo: "loteria", loteria: "boyaca", campo: "habilitada" }, nombre: "Lotería de Boyacá · Habilitada", anterior: false, nuevo: true, vigenteDesde: "2026-10-15",
        doble: {
          accion: "cambiar_loterias", motivo: { codigo: "comite_producto", detalle: "Se suma la Lotería de Boyacá." },
          primera: ap("vortiz", "2026-10-13T10:12"), segunda: ap("dcardenas", "2026-10-14T08:40"),
        },
        estado: "aprobado",
      },
    ],
  };
}

/**
 * Si A6 confirmó el sorteo de una rifa que esperaba resultado (RF-00139), su entrega
 * pasa a «Por agendar» con el plazo de 30 días desde la confirmación.
 */
export function sincronizarResultados(ctx: Contexto, est: EstadoDinero): void {
  for (const e of est.entregas.values()) {
    if (e.estado !== "esperando_resultado") continue;
    const res = ctx.rifas.get(e.rifa)?.resultado;
    if (!res) continue;
    const plazo = est.config.ajustes.find((a) => a.clave === "plazo_entrega")?.valor ?? 30;
    const dia = new Date(new Date(res.confirmado).getTime() - 5 * 3600_000 + plazo * 86_400_000).toISOString().slice(0, 10);
    e.estado = "por_agendar";
    e.vence = dia;
    e.seguimiento = [
      { texto: "Sorteo confirmado", cuando: res.confirmado, hecho: true },
      { texto: "Ganador verificado", hecho: false },
      { texto: "Entrega sin agendar", hecho: false },
      { texto: "Entrega cerrada", hecho: false },
    ];
  }
}

export function crearEstado(): EstadoDinero {
  return {
    desembolsos: new Map(desembolsos().map((d) => [d.rifa, d])),
    conciliaciones: new Map(conciliaciones().map((c) => [c.rifa, c])),
    derechos: new Map(derechos().map((d) => [d.rifa, d])),
    devoluciones: new Map(devoluciones().map((d) => [d.id, d])),
    contracargos: new Map(contracargos().map((c) => [c.id, c])),
    entregas: new Map(entregas().map((e) => [e.rifa, e])),
    casos: new Map(casos().map((c) => [c.id, c])),
    bloqueadas: new Set(),
    config: configuracion(),
    corte: "2026-12-04T06:00:00-05:00",
    extras: new Map(EXTRAS_SEMILLA),
    secuencia: { mv: 4821, cs: 428, cf: 7 },
  };
}
