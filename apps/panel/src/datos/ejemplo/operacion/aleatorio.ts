/**
 * TA1 · Sorteo con número aleatorio y TA2 · Transmisión (diseno/sorteo, PLAN-transparencia §2 y §3).
 *
 * Cuatro rifas de 100.000 boletos con sorteo por número aleatorio, hoy viernes 04/12/2026,
 * cada una en un momento del diseño a la hora de la historia (10:42):
 * - RF-00231 «Yamaha Tracer 9 GT 2027» · 20:00 · la armó Andrea, falta la persona 2 (TA1a, TA2c).
 * - RF-00232 «Moto BMW G 310 GS 2027» · 10:00 · llegó el 31508 (Ana P.); falta la segunda firma del acta (TA1d, TA2b).
 * - RF-00233 «Camioneta Kia Sonet 2027» · 10:41 · solicitud enviada, esperando el número (TA1c, TA2a).
 * - RF-00234 «Moto Royal Enfield Classic 350» · 10:20 · sin respuesta en 10 minutos (TA1e).
 *
 * Reglas: el número lo pide el SISTEMA a la hora del sorteo; ninguna persona lo pide, repite
 * ni elige. Armar y firmar el acta son doble control (dos personas distintas) y quien aprobó
 * la rifa no arma ni firma. Ganador = las últimas `cifrasDe(boletos)` cifras del número.
 */
import type { Aprobacion, ClavePersona, FechaHora, IdRifa, Rifa } from "../../tipos/comun";
import type {
  AccionOfrecida, AccionSorteoAleatorio, AccionTransmision, DecisionFalla, FilaSorteoAleatorio, GanadorAleatorio,
  MomentoSorteoAleatorio, PasoLineaTiempo, RepositorioOperacion, RespuestaAzar, RevisionArmado, SenalTransmision,
  SolicitudAzar, SorteoAleatorio, Transmision,
} from "../../tipos/operacion";
import { MOTIVOS_DETENER_SORTEO, MOTIVOS_FALLA_SORTEO, QUITAR_AVISO } from "../../tipos/operacion";
import { cifrasDe } from "../../../reglas/tamano";
import { boleto, fecha, hora } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { persona } from "../equipo";
import type { EstadoOperacion } from "./estado";
import { P, SISTEMA, conPermiso, ev, exito, falla, historial, ms, nombre, revisarMotivo, sumarHoras, type Semilla } from "./utiles";

const T = (f: string, h: string): FechaHora => `${f}T${h}-05:00`;
const HOY = "2026-12-04";
const AVISOS = [
  "Estamos esperando el número",
  "Reconectando",
  "El servicio de azar no ha respondido: seguimos esperando",
  "El sorteo se reprogramará: te avisamos la nueva fecha",
  "Gracias por acompañarnos",
];
const MAX_ESPERA = 600; // 10 minutos

/** Estado guardado de un sorteo con número aleatorio. */
export interface Aleatorio {
  id: IdRifa;
  huella: string;
  revision: RevisionArmado[];
  armo?: Aprobacion;
  aprobo?: Aprobacion;
  solicitud?: SolicitudAzar;
  /** Lo que el servicio de azar va a responder (solo datos de ejemplo); sin esto no llega respuesta. */
  respuestaPrevista?: { numero: string; transaccion: string; segundos: number };
  respuesta?: RespuestaAzar;
  /** Números vendidos conocidos con su comprador público («Ana P.»). */
  compradores: Record<string, string>;
  /** Números sin vender conocidos (el resto se toma como vendido). */
  sinVender: string[];
  ganador?: GanadorAleatorio;
  publicaciones: { donde: string; hora: FechaHora }[];
  firmas: Aprobacion[];
  falla?: { decision?: DecisionFalla; red: string };
  detencion?: SorteoAleatorio["detencion"];
}

/** Estado guardado de la transmisión de un sorteo. */
export interface TransmisionEstado {
  id: IdRifa;
  alAireDesde?: FechaHora;
  principalCaida?: FechaHora;
  conAlterna: boolean;
  aviso?: string;
  prueba?: { cuando: FechaHora; lista: { codigo: string; texto: string; ok: boolean }[]; notas?: string; guardada?: Aprobacion };
  fallas: { hora: FechaHora; que: string }[];
  audiencia: NonNullable<Transmision["audiencia"]>;
  destinos: Transmision["destinos"];
}

const MOTOS = ["US-100142", "Motos del Valle S.A.S."] as const;
const RES = "Res. 0000 de 2026";

function rifa(id: IdRifa, nombre: string, rifadorId: string, rifador: string, sorteo: FechaHora, estado: Rifa["estado"], vendidos: number, creada: FechaHora, premio: number): Rifa {
  // `loteria` es obligatoria en Rifa; `tipoSorteo: "aleatorio"` dice que estas rifas no juegan con lotería.
  return { id, nombre, rifadorId: rifadorId as Rifa["rifadorId"], rifador, boletos: 100_000, precio: 2_000, premio, loteria: "medellin", tipoSorteo: "aleatorio", sorteo, estado, vendidos, creada, autorizacion: RES };
}

export const RIFAS_ALEATORIO: Rifa[] = [
  rifa("RF-00231", "Yamaha Tracer 9 GT 2027", ...MOTOS, T(HOY, "20:00:00"), "ventas_cerradas", 71_904, T("2026-10-02", "09:00:00"), 82_000_000),
  rifa("RF-00232", "Moto BMW G 310 GS 2027", ...MOTOS, T(HOY, "10:00:00"), "sorteada", 64_210, T("2026-10-01", "10:00:00"), 81_500_000),
  rifa("RF-00233", "Camioneta Kia Sonet 2027", "US-101210", "Movilidad Urbana S.A.S.", T(HOY, "10:41:00"), "ventas_cerradas", 58_400, T("2026-10-05", "11:00:00"), 84_900_000),
  rifa("RF-00234", "Moto Royal Enfield Classic 350", ...MOTOS, T(HOY, "10:20:00"), "ventas_cerradas", 80_115, T("2026-10-06", "15:00:00"), 80_900_000),
];

/** Tipo de sorteo de cada rifa del grupo (las demás juegan con lotería). */
export const SORTEO_ALEATORIO = new Set<IdRifa>(RIFAS_ALEATORIO.map((r) => r.id));

/** Quién aprobó cada una en A4 (no arma ni firma). */
export const APROBACIONES_ALEATORIO: [IdRifa, Aprobacion][] = [
  ["RF-00231", { quien: "dcardenas", cuando: T("2026-10-06", "10:00:00") }],
  ["RF-00232", { quien: "dcardenas", cuando: T("2026-10-05", "15:00:00") }],
  ["RF-00233", { quien: "dcardenas", cuando: T("2026-10-08", "09:30:00") }],
  ["RF-00234", { quien: "dcardenas", cuando: T("2026-10-09", "16:10:00") }],
];

const CONTRATO = "0x4b21…77d0";
const SERVICIO = "Chainlink VRF v2.5";

function revisionDe(sorteo: FechaHora, vendidos: number, huella: string, prueba: string): RevisionArmado[] {
  const ayer = "03/12/2026";
  return [
    { codigo: "ventas", que: "Ventas cerradas", enOrden: true, detalle: `${ayer} · 23:00 · ${vendidos.toLocaleString("es-CO")} vendidos` },
    { codigo: "boleteria", que: "Boletería reportada", enOrden: true, detalle: `a la autoridad · ${ayer} · 23:05` },
    { codigo: "lista", que: "Lista de vendidos sellada", enOrden: true, detalle: `huella ${huella} · bloque confirmado` },
    { codigo: "contrato", que: "Contrato del sorteo", enOrden: true, detalle: `${CONTRATO} · auditoría [firma] 12/2026` },
    { codigo: "saldo", que: "Saldo del servicio de azar", enOrden: true, detalle: "alcanza para 14 solicitudes" },
    { codigo: "transmision", que: "Transmisión", enOrden: true, detalle: `principal y alterna listas · prueba ${prueba}` },
    { codigo: "reloj", que: "Reloj del sistema", enOrden: true, detalle: "desfase 0,02 s con la hora legal" },
  ];
}

const solicitud = (transaccion: string, enviada: FechaHora, confirmaciones: number): SolicitudAzar => ({
  transaccion, enviada, bloque: "[n.º de bloque]", confirmaciones, contrato: CONTRATO, servicio: SERVICIO,
  explorador: `https://explorador.example/tx/${transaccion}`, tiempoMaximoSegundos: MAX_ESPERA,
});

export const ALEATORIOS_SEMILLA: Aleatorio[] = [
  {
    id: "RF-00231", huella: "c81d…44f0", revision: revisionDe(T(HOY, "20:00:00"), 71_904, "c81d…44f0", "10:30"),
    armo: { quien: "agomez", cuando: T(HOY, "09:41:00") },
    compradores: { "00427": "Laura M." }, sinVender: ["86203"], publicaciones: [], firmas: [],
  },
  {
    id: "RF-00232", huella: "9f02…b71c", revision: revisionDe(T(HOY, "10:00:00"), 64_210, "9f02…b71c", "08:30"),
    armo: { quien: "agomez", cuando: T(HOY, "09:12:00") },
    aprobo: { quien: "vortiz", cuando: T(HOY, "09:20:00") },
    solicitud: solicitud("0x19aa…c3e5", T(HOY, "10:00:00"), 3),
    respuestaPrevista: { numero: "592740183365419027746150932284176593805129467315087362201844930512731508", transaccion: "0x7f3c…a9e1", segundos: 89 },
    compradores: { "31508": "Ana P." }, sinVender: [], publicaciones: [],
    firmas: [{ quien: "agomez", cuando: T(HOY, "10:09:00") }],
  },
  {
    id: "RF-00233", huella: "3a7e…0d19", revision: revisionDe(T(HOY, "10:41:00"), 58_400, "3a7e…0d19", "08:00"),
    armo: { quien: "jtorres", cuando: T(HOY, "09:30:00") },
    aprobo: { quien: "vortiz", cuando: T(HOY, "09:44:00") },
    solicitud: solicitud("0x51c0…e8a2", T(HOY, "10:41:00"), 1),
    compradores: {}, sinVender: [], publicaciones: [], firmas: [],
  },
  {
    id: "RF-00234", huella: "be44…1290", revision: revisionDe(T(HOY, "10:20:00"), 80_115, "be44…1290", "07:30"),
    armo: { quien: "jtorres", cuando: T(HOY, "08:58:00") },
    aprobo: { quien: "vortiz", cuando: T(HOY, "09:05:00") },
    solicitud: solicitud("0x19aa…c3e5", T(HOY, "10:20:00"), 0),
    compradores: {}, sinVender: [], publicaciones: [], firmas: [],
    falla: { red: "Red con congestión · sin incidente publicado" },
  },
];

const AUDIENCIA = (conectados: number, unicos: number, pico: number): NonNullable<Transmision["audiencia"]> => ({
  conectados, total: conectados, unicos, pico,
  dispositivos: [{ nombre: "Android", porcentaje: 58 }, { nombre: "iPhone", porcentaje: 27 }, { nombre: "Computador", porcentaje: 13 }, { nombre: "Otros", porcentaje: 2 }],
  ubicaciones: [{ nombre: "Valle del Cauca", porcentaje: 41 }, { nombre: "Antioquia", porcentaje: 19 }, { nombre: "Bogotá D.C.", porcentaje: 16 }, { nombre: "Otros", porcentaje: 24 }],
});

const DESTINOS = (pagina: number, app: number, yt: number, fb: number): Transmision["destinos"] => [
  { destino: "Página pública del sorteo", estado: "al_aire", ahora: pagina },
  { destino: "App de compradores", estado: "al_aire", ahora: app },
  { destino: "YouTube · Clover", estado: "al_aire", ahora: yt },
  { destino: "Facebook · Clover", estado: "al_aire", ahora: fb },
];

export const TRANSMISIONES_SEMILLA: TransmisionEstado[] = [
  {
    id: "RF-00231", conAlterna: false, fallas: [], audiencia: AUDIENCIA(0, 0, 0), destinos: DESTINOS(0, 0, 0, 0).map((d) => ({ ...d, estado: "privado" })),
    prueba: {
      cuando: T(HOY, "10:30:00"),
      lista: [
        { codigo: "imagen", texto: "Imagen nítida y portada con imagen, título y descripción", ok: true },
        { codigo: "sincronia", texto: "Audio y video sincronizados (desfase 12 ms)", ok: true },
        { codigo: "fibra", texto: "Principal por fibra dedicada: 40 Mbps medidos", ok: true },
        { codigo: "alterna", texto: "Cambio a la alterna probado: 5 s", ok: true },
        { codigo: "redes", texto: "YouTube y Facebook reciben la señal (en privado)", ok: true },
        { codigo: "grafico", texto: "Gráfico del resultado en pantalla, con un número de prueba", ok: false },
      ],
    },
  },
  {
    id: "RF-00232", alAireDesde: T(HOY, "09:55:00"), principalCaida: T(HOY, "10:01:02"), conAlterna: true,
    fallas: [
      { hora: T(HOY, "10:01:02"), que: "Principal sin señal" },
      { hora: T(HOY, "10:01:07"), que: "Cambio automático a la alterna" },
      { hora: T(HOY, "10:01:07"), que: "Aviso en la página y la app: «Reconectando»" },
      { hora: T(HOY, "10:01:29"), que: "Número recibido: se mostró por la alterna" },
    ],
    audiencia: AUDIENCIA(5_204, 6_880, 5_412), destinos: DESTINOS(2_310, 1_220, 1_101, 573),
  },
  {
    id: "RF-00233", alAireDesde: T(HOY, "10:36:00"), conAlterna: false, fallas: [],
    audiencia: AUDIENCIA(4_770, 6_102, 4_981), destinos: DESTINOS(2_104, 1_114, 1_040, 512),
  },
  {
    id: "RF-00234", alAireDesde: T(HOY, "10:15:00"), conAlterna: false, fallas: [],
    audiencia: AUDIENCIA(3_980, 5_310, 4_402), destinos: DESTINOS(1_802, 960, 820, 398),
  },
];

export const BITACORA_ALEATORIO: Semilla[] = [
  ev(T(HOY, "09:41:00"), P("agomez"), "Revisó y armó el sorteo (persona 1)", { pantalla: "A6", rifa: "RF-00231" }),
  ev(T(HOY, "09:12:00"), P("agomez"), "Revisó y armó el sorteo (persona 1)", { pantalla: "A6", rifa: "RF-00232" }),
  ev(T(HOY, "09:20:00"), P("vortiz"), "Aprobó el armado (persona 2)", { pantalla: "A6", rifa: "RF-00232" }),
  ev(T(HOY, "10:00:00"), { tipo: "sistema" }, "Envió la solicitud del número al contrato", { pantalla: "A6", rifa: "RF-00232", detalle: "0x19aa…c3e5" }),
  ev(T(HOY, "10:09:00"), P("agomez"), "Firmó el acta del sorteo (1 de 2)", { pantalla: "A6", rifa: "RF-00232" }),
  ev(T(HOY, "09:30:00"), P("jtorres"), "Revisó y armó el sorteo (persona 1)", { pantalla: "A6", rifa: "RF-00233" }),
  ev(T(HOY, "09:44:00"), P("vortiz"), "Aprobó el armado (persona 2)", { pantalla: "A6", rifa: "RF-00233" }),
  ev(T(HOY, "10:41:00"), { tipo: "sistema" }, "Envió la solicitud del número al contrato", { pantalla: "A6", rifa: "RF-00233", detalle: "0x51c0…e8a2" }),
  ev(T(HOY, "08:58:00"), P("jtorres"), "Revisó y armó el sorteo (persona 1)", { pantalla: "A6", rifa: "RF-00234" }),
  ev(T(HOY, "09:05:00"), P("vortiz"), "Aprobó el armado (persona 2)", { pantalla: "A6", rifa: "RF-00234" }),
  ev(T(HOY, "10:20:00"), { tipo: "sistema" }, "Envió la solicitud del número al contrato", { pantalla: "A6", rifa: "RF-00234", detalle: "0x19aa…c3e5" }),
  ev(T(HOY, "10:30:00"), { tipo: "sistema" }, "Sin respuesta en 10 minutos: abrió el procedimiento de falla", { pantalla: "A6", rifa: "RF-00234" }),
];

// ───────────────────────────── Reglas ─────────────────────────────

/** Últimas `cifras` del número al azar, con ceros a la izquierda (igual que con la lotería). */
export function ganadorDelNumero(numero: string, boletos: number): string {
  const cifras = cifrasDe(boletos);
  return numero.slice(-cifras).padStart(cifras, "0");
}

const segs = (a: FechaHora, b: FechaHora) => (ms(b) - ms(a)) / 1000;
const mas = (t: FechaHora, segundos: number) => sumarHoras(t, segundos / 3600);

/** El sistema avanza solo: envía la solicitud a la hora y recibe la respuesta. Nadie lo dispara a mano. */
function avanzar(ctx: Contexto, a: Aleatorio, r: Rifa, ahora: FechaHora): void {
  if (a.detencion?.segunda) return;
  if (!a.solicitud && a.armo && a.aprobo && ms(ahora) >= ms(r.sorteo)) {
    a.solicitud = solicitud(`0x${a.huella.slice(0, 4)}…${a.huella.slice(-4)}`, r.sorteo, 0);
    ctx.registrar({ actor: SISTEMA, accion: "Envió la solicitud del número al contrato", pantalla: "A6", rifa: r.id, detalle: a.solicitud.transaccion, cuando: r.sorteo });
  }
  const sol = a.solicitud;
  const prev = a.respuestaPrevista;
  if (sol && prev && !a.respuesta && ms(ahora) >= ms(mas(sol.enviada, prev.segundos))) {
    const llego = mas(sol.enviada, prev.segundos);
    a.respuesta = { numero: prev.numero, transaccion: prev.transaccion, llego, pruebaVerificada: true };
    const n = ganadorDelNumero(prev.numero, r.boletos);
    const vendido = !a.sinVender.includes(n);
    const marcado = mas(llego, 1);
    a.ganador = { numero: n, cifras: cifrasDe(r.boletos), vendido, ...(vendido && a.compradores[n] ? { comprador: a.compradores[n] } : {}), marcado };
    a.publicaciones = [
      { donde: "Página pública del sorteo", hora: mas(llego, 2) },
      { donde: "App y web de compradores", hora: mas(llego, 2) },
      { donde: "Transmisión (gráfico en pantalla)", hora: mas(llego, 4) },
      { donde: "Registro del sorteo (§15.2.8, §15.2.12)", hora: marcado },
      { donde: "Aviso a la autoridad", hora: mas(llego, 6) },
      { donde: vendido ? "Aviso a la ganadora" : "Aviso a los compradores", hora: mas(llego, 11) },
    ];
    sol.confirmaciones = 3;
  }
}

function momentoDe(a: Aleatorio, r: Rifa, ahora: FechaHora): MomentoSorteoAleatorio {
  if (a.detencion?.segunda) return "detenido";
  if (a.falla?.decision?.segunda && a.falla.decision.opcion === "suspender_reprogramar") return "suspendido";
  if (a.respuesta) return "resultado";
  if (a.solicitud) return segs(a.solicitud.enviada, ahora) >= a.solicitud.tiempoMaximoSegundos ? "falla" : "esperando";
  if (ms(ahora) >= ms(limiteArmado(r)) && !(a.armo && a.aprobo)) return "suspendido";
  if (a.armo && a.aprobo) return "armado";
  return a.armo ? "armado_1" : "por_armar";
}

const limiteArmado = (r: Rifa) => mas(r.sorteo, -300);

function pasos(a: Aleatorio, r: Rifa, m: MomentoSorteoAleatorio): PasoLineaTiempo[] {
  const armado = !!(a.armo && a.aprobo);
  const hecho = (b: boolean): PasoLineaTiempo["estado"] => (b ? "hecho" : "pendiente");
  return [
    armado
      ? { titulo: "Sorteo armado", estado: "hecho", detalle: `${hora(a.aprobo?.cuando ?? r.sorteo)} · dos personas` }
      : { titulo: "Armar el sorteo", estado: m === "por_armar" || m === "armado_1" ? "actual" : "pendiente", detalle: `Dos personas revisan y confirman antes de las ${hora(limiteArmado(r))}.` },
    a.solicitud
      ? { titulo: "Solicitud automática", estado: "hecho", detalle: `${hora(a.solicitud.enviada)}:00` }
      : { titulo: "Solicitud automática", estado: "pendiente", detalle: `${hora(r.sorteo)}:00, sin intervención.` },
    a.respuesta
      ? { titulo: "Número con su prueba", estado: "hecho", detalle: `${hora(a.respuesta.llego)} · prueba verificada` }
      : { titulo: "Número con su prueba", estado: m === "esperando" || m === "falla" ? "actual" : "pendiente", detalle: m === "esperando" ? "Confirmando en la red." : "El contrato verifica la prueba." },
    { titulo: "Ganador y publicación", estado: hecho(!!a.ganador), detalle: a.ganador ? `N.º ${boleto(a.ganador.numero, r.boletos)}` : "Automáticos, en tiempo real." },
    { titulo: "Acta del sorteo", estado: a.firmas.length >= 2 ? "hecho" : a.respuesta ? "actual" : "pendiente", detalle: `Firmada por las dos personas${a.firmas.length ? ` (${a.firmas.length} de 2)` : ""}.` },
  ];
}

// ───────────────────────────── Repositorio ─────────────────────────────

type Metodos = Pick<
  RepositorioOperacion,
  | "sorteosAleatorios" | "detalleSorteoAleatorio" | "armarSorteo" | "aprobarArmado" | "detenerSorteo" | "firmarActa"
  | "proponerFalla" | "aprobarFalla" | "transmision" | "pasarSenalAlterna" | "mostrarAvisoEnPantalla" | "guardarPruebaTransmision"
>;

export function crearAleatorio(ctx: Contexto, est: EstadoOperacion): Metodos {
  function buscar(id: IdRifa): { a: Aleatorio; r: Rifa } | null {
    const a = est.aleatorios.get(id);
    const r = ctx.rifas.get(id);
    if (!a || !r) return null;
    avanzar(ctx, a, r, ctx.ahora());
    return { a, r };
  }
  const aproboRifa = (id: IdRifa): Aprobacion => est.aprobaciones.get(id) ?? { quien: "dcardenas", cuando: "2026-10-01T10:00:00-05:00" };

  function acciones(a: Aleatorio, r: Rifa, m: MomentoSorteoAleatorio, quien: ClavePersona, permisos: string[]): AccionOfrecida<AccionSorteoAleatorio>[] {
    const lista: AccionOfrecida<AccionSorteoAleatorio>[] = [];
    const aprobo = aproboRifa(r.id);
    const fueraRifa = aprobo.quien === quien ? { razon: "aprobo_la_rifa" as const, texto: `No puedes: aprobaste esta rifa el ${fecha(aprobo.cuando)}.` } : undefined;
    if (permisos.includes("sorteos.armar")) {
      if (m === "por_armar") {
        const falta = a.revision.find((x) => !x.enOrden);
        lista.push({ accion: "armar", ...(fueraRifa ? { bloqueo: fueraRifa } : falta ? { bloqueo: { razon: "reglas_no_cumplen", texto: `No se puede armar: ${falta.que.toLowerCase()} no está en orden.` } } : {}) });
      }
      if (m === "armado_1") {
        lista.push({
          accion: "aprobar_armado",
          ...(fueraRifa
            ? { bloqueo: fueraRifa }
            : a.armo?.quien === quien
              ? { bloqueo: { razon: "misma_persona", texto: "Esperando a la persona 2: la aprueba otra persona desde su sesión." } }
              : {}),
        });
      }
      if ((m === "armado" || m === "armado_1") && ms(ctx.ahora()) < ms(r.sorteo)) {
        const d = a.detencion;
        lista.push({ accion: "detener", ...(d && d.primera.quien === quien ? { bloqueo: { razon: "misma_persona", texto: "Ya propusiste detenerlo: lo confirma otra persona." } } : {}) });
      }
      if (m === "falla") {
        const d = a.falla?.decision;
        if (!d) lista.push({ accion: "proponer_falla", ...(fueraRifa ? { bloqueo: fueraRifa } : {}) });
        else if (!d.segunda) {
          lista.push({
            accion: "aprobar_falla",
            ...(fueraRifa ? { bloqueo: fueraRifa } : d.primera.quien === quien ? { bloqueo: { razon: "misma_persona", texto: "Ya diste la primera firma. La segunda la da otra persona." } } : {}),
          });
        }
      }
    }
    if (permisos.includes("sorteos.firmar_acta") && m === "resultado" && a.firmas.length < 2) {
      lista.push({
        accion: "firmar_acta",
        ...(fueraRifa
          ? { bloqueo: fueraRifa }
          : a.firmas.some((f) => f.quien === quien)
            ? { bloqueo: { razon: "misma_persona", texto: "Ya firmaste. La segunda firma la da otra persona." } }
            : {}),
      });
    }
    return lista;
  }

  function vista(a: Aleatorio, r: Rifa, quien: ClavePersona, permisos: string[]): SorteoAleatorio {
    const ahora = ctx.ahora();
    const m = momentoDe(a, r, ahora);
    const aprobo = aproboRifa(r.id);
    const t = est.transmisiones.get(r.id);
    const enVivo = !!t?.alAireDesde && ms(ahora) >= ms(t.alAireDesde);
    return {
      id: r.id, nombre: r.nombre, rifador: r.rifador, autorizacion: r.autorizacion ?? "", sorteo: r.sorteo, boletos: r.boletos, vendidos: r.vendidos,
      cifras: cifrasDe(r.boletos), momento: m, limiteArmado: limiteArmado(r), revision: a.revision,
      listaSellada: { boletos: r.vendidos, huella: a.huella },
      ...(a.armo ? { armo: a.armo } : {}), ...(a.aprobo ? { aprobo: a.aprobo } : {}),
      aproboLaRifa: aprobo,
      // Primero quienes son de otra área que la persona 1 (en el diseño: Operaciones arma, Cumplimiento aprueba).
      puedenAprobar: conPermiso("sorteos.armar")
        .filter((c) => c !== a.armo?.quien && c !== aprobo.quien)
        .sort((x, y) => Number(a.armo ? persona(x).rol === persona(a.armo.quien).rol : 0) - Number(a.armo ? persona(y).rol === persona(a.armo.quien).rol : 0)),
      ...(a.solicitud ? { solicitud: a.solicitud } : {}),
      ...(a.respuesta ? { respuesta: a.respuesta } : {}),
      ...(a.ganador ? { ganador: a.ganador } : {}),
      publicaciones: a.publicaciones,
      acta: { firmas: a.firmas, requeridas: 2 },
      ...(m === "falla" || a.falla?.decision
        ? {
            falla: {
              desde: mas(a.solicitud?.enviada ?? r.sorteo, a.solicitud?.tiempoMaximoSegundos ?? MAX_ESPERA),
              yaPaso: [
                { que: "Aviso a la autoridad por correo (§2, p. 22)", hora: mas(a.solicitud?.enviada ?? r.sorteo, MAX_ESPERA + 1) },
                { que: "Aviso en la página pública y en la app", hora: mas(a.solicitud?.enviada ?? r.sorteo, MAX_ESPERA + 2) },
                { que: "Registro en la bitácora", hora: mas(a.solicitud?.enviada ?? r.sorteo, MAX_ESPERA) },
                { que: "Estado de la red · servicio de azar", texto: a.falla?.red ?? "Sin incidente publicado" },
              ],
              ...(a.falla?.decision ? { decision: a.falla.decision } : {}),
            },
          }
        : {}),
      ...(a.detencion ? { detencion: a.detencion } : {}),
      transmision: {
        alAire: enVivo,
        ...(t && enVivo ? { conectados: t.audiencia.conectados } : {}),
        senalesTexto: t?.principalCaida ? "Señal alterna al aire · YouTube y Facebook al aire" : "Señal principal al aire · YouTube y Facebook al aire",
        empieza: t?.alAireDesde ?? mas(r.sorteo, -300),
      },
      pasos: pasos(a, r, m),
      historial: historial(ctx, { rifa: r.id }, 6),
      acciones: acciones(a, r, m, quien, permisos),
    };
  }

  function detalleTx(t: TransmisionEstado, r: Rifa, permisos: string[]): Transmision {
    const ahora = ctx.ahora();
    const a = est.aleatorios.get(r.id);
    if (a) avanzar(ctx, a, r, ahora);
    const enVivo = !!t.alAireDesde && ms(ahora) >= ms(t.alAireDesde);
    const momento: Transmision["momento"] = !enVivo ? "prueba" : t.conAlterna ? "alterna" : "en_vivo";
    const senales: SenalTransmision[] = [
      t.principalCaida
        ? { tipo: "principal", nombre: "Principal · fibra dedicada", detalle: `sin señal desde ${hora(t.principalCaida)}:${t.principalCaida.slice(17, 19)} · reintentando`, estado: "caida" }
        : { tipo: "principal", nombre: "Principal · fibra dedicada", detalle: "6,0 Mbps de 40 dedicados · 1080p 30 fps", estado: enVivo ? (t.conAlterna ? "lista" : "al_aire") : "lista" },
      { tipo: "alterna", nombre: "Alterna · segundo proveedor", detalle: t.conAlterna ? "4,5 Mbps · 720p 30 fps" : "lista · cambia sola si la principal cae 5 s", estado: t.conAlterna ? "al_aire" : "en_espera" },
    ];
    const monitor: Transmision["monitor"] = !enVivo
      ? { rotulo: "Portada", texto: `Sorteo: ${r.nombre}` }
      : a?.respuesta && a.ganador
        ? { rotulo: "Número recibido", texto: "Número recibido", numero: boleto(a.ganador.numero, r.boletos) }
        : { rotulo: "Monitor", texto: a?.solicitud && segs(a.solicitud.enviada, ahora) >= MAX_ESPERA ? "Estamos esperando el número" : "Esperando el número" };
    const operar = permisos.includes("transmision.operar");
    const acciones: AccionOfrecida<AccionTransmision>[] = [];
    if (operar && momento === "en_vivo") acciones.push({ accion: "pasar_alterna" }, { accion: "mostrar_aviso" });
    if (momento === "alterna") acciones.push({ accion: "volver_principal", bloqueo: { razon: "fuera_de_horario", texto: "Volver a la principal (sin señal)" } });
    if (operar && momento === "prueba" && !t.prueba?.guardada) acciones.push({ accion: "guardar_prueba" });
    return {
      id: r.id, nombre: r.nombre, autorizacion: r.autorizacion ?? "", sorteo: r.sorteo, momento,
      ...(t.alAireDesde ? { alAireDesde: t.alAireDesde } : {}),
      senales,
      datos: { audioVideo: "sincronizados · desfase 12 ms", retraso: "≈ 8 s", portada: "Imagen, título y descripción · lista", grabacion: "Guardándose · se publica al terminar" },
      destinos: t.destinos, audiencia: t.audiencia, monitor, avisos: AVISOS, ...(t.aviso ? { avisoPuesto: t.aviso } : {}), fallas: t.fallas,
      ...(t.prueba ? { prueba: t.prueba } : {}),
      acciones,
    };
  }

  function exigirTx(token: string, id: IdRifa, escribe: boolean) {
    const s = ctx.exigir(token, escribe ? "transmision.operar" : "transmision.ver", escribe);
    if (!s.ok) return s;
    const t = est.transmisiones.get(id);
    const r = ctx.rifas.get(id);
    if (!t || !r) return falla("no_encontrado", "No encontramos esa transmisión.");
    return { ok: true as const, s: s.sesion, t, r };
  }

  return {
    async sorteosAleatorios(token) {
      const s = ctx.exigir(token, "sorteos.ver", false);
      if (!s.ok) return [];
      const ahora = ctx.ahora();
      return [...est.aleatorios.values()]
        .map((a) => buscar(a.id))
        .filter((x): x is { a: Aleatorio; r: Rifa } => !!x)
        .map(({ a, r }): FilaSorteoAleatorio => ({ id: r.id, nombre: r.nombre, sorteo: r.sorteo, momento: momentoDe(a, r, ahora) }))
        .sort((x, y) => ms(x.sorteo) - ms(y.sorteo));
    },

    async detalleSorteoAleatorio(token, id) {
      const s = ctx.exigir(token, "sorteos.ver", false);
      const x = buscar(id);
      if (!s.ok || !x) return null;
      return vista(x.a, x.r, s.sesion.persona.clave, s.sesion.permisos);
    },

    async armarSorteo(token, id) {
      const s = ctx.exigir(token, "sorteos.armar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      const m = momentoDe(a, r, ctx.ahora());
      if (m !== "por_armar") return falla("estado_invalido", "Este sorteo ya está armado o ya pasó su hora.");
      if (aproboRifa(id).quien === quien) return falla("separacion_funciones", "No puedes armar este sorteo: aprobaste la rifa.");
      const mal = a.revision.find((v) => !v.enOrden);
      if (mal) return falla("estado_invalido", `No se puede armar: ${mal.que.toLowerCase()} no está en orden. Se avisa a la autoridad.`);
      a.armo = { quien, cuando: ctx.ahora() };
      ctx.registrar({ actor: P(quien), accion: "Revisó y armó el sorteo (persona 1)", pantalla: "A6", rifa: id });
      return exito(vista(a, r, quien, s.sesion.permisos), "Armaste el sorteo. Falta la persona 2. Queda en la bitácora.");
    },

    async aprobarArmado(token, id) {
      const s = ctx.exigir(token, "sorteos.armar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      if (momentoDe(a, r, ctx.ahora()) !== "armado_1" || !a.armo) return falla("estado_invalido", "Este sorteo no espera la segunda persona.");
      if (a.armo.quien === quien) return falla("misma_persona", "Ya armaste este sorteo. Lo aprueba otra persona.");
      if (aproboRifa(id).quien === quien) return falla("separacion_funciones", "No puedes aprobar el armado: aprobaste la rifa.");
      a.aprobo = { quien, cuando: ctx.ahora() };
      ctx.registrar({ actor: P(quien), accion: "Aprobó el armado (persona 2)", pantalla: "A6", rifa: id });
      return exito(vista(a, r, quien, s.sesion.permisos), `Sorteo armado. A las ${hora(r.sorteo)}:00 el sistema envía la solicitud. Queda en la bitácora.`);
    },

    async detenerSorteo(token, id, motivo) {
      const s = ctx.exigir(token, "sorteos.armar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      const m = momentoDe(a, r, ctx.ahora());
      if (!(m === "armado" || m === "armado_1") || ms(ctx.ahora()) >= ms(r.sorteo)) return falla("estado_invalido", "Solo se detiene un sorteo armado, antes de su hora.");
      if (!a.detencion) {
        const e = revisarMotivo(motivo, MOTIVOS_DETENER_SORTEO);
        if (e) return e;
        a.detencion = { motivo, primera: { quien, cuando: ctx.ahora() } };
        ctx.registrar({ actor: P(quien), accion: "Propuso detener el sorteo (1 de 2)", pantalla: "A6", rifa: id, detalle: motivo.detalle });
        return exito(vista(a, r, quien, s.sesion.permisos), "Propusiste detener el sorteo. Lo confirma otra persona. Queda en la bitácora.");
      }
      if (a.detencion.primera.quien === quien) return falla("misma_persona", "Ya propusiste detenerlo. Lo confirma otra persona.");
      a.detencion.segunda = { quien, cuando: ctx.ahora() };
      ctx.registrar({ actor: P(quien), accion: "Confirmó detener el sorteo (2 de 2)", pantalla: "A6", rifa: id, detalle: a.detencion.motivo.detalle });
      return exito(vista(a, r, quien, s.sesion.permisos), "Sorteo detenido. Se avisa a la autoridad y se pide reprogramar. Queda en la bitácora.");
    },

    async firmarActa(token, id, opciones) {
      const s = ctx.exigir(token, "sorteos.firmar_acta");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      if (momentoDe(a, r, ctx.ahora()) !== "resultado") return falla("estado_invalido", "El acta se firma cuando llega el número.");
      if (a.firmas.length >= 2) return falla("estado_invalido", "El acta ya tiene las dos firmas.");
      if (aproboRifa(id).quien === quien) return falla("separacion_funciones", "No puedes firmar el acta: aprobaste la rifa.");
      if (a.firmas.some((f) => f.quien === quien)) return falla("misma_persona", "Ya firmaste. La segunda firma la da otra persona.");
      if (!opciones.vioElSorteo) return falla("motivo_requerido", "Marca la casilla: viste el sorteo y los datos coinciden con la prueba.");
      a.firmas.push({ quien, cuando: ctx.ahora() });
      ctx.registrar({ actor: P(quien), accion: `Firmó el acta del sorteo (${a.firmas.length} de 2)`, pantalla: "A6", rifa: id });
      return exito(vista(a, r, quien, s.sesion.permisos), a.firmas.length === 2 ? "Acta firmada por las dos personas. Queda en la bitácora." : "Firmaste el acta. Falta la segunda firma. Queda en la bitácora.");
    },

    async proponerFalla(token, id, opcion, motivo) {
      const s = ctx.exigir(token, "sorteos.armar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      if (momentoDe(a, r, ctx.ahora()) !== "falla") return falla("estado_invalido", "El procedimiento de falla se abre a los 10 minutos sin respuesta.");
      if (a.falla?.decision) return falla("estado_invalido", "Ya hay una propuesta: falta la segunda firma.");
      if (aproboRifa(id).quien === quien) return falla("separacion_funciones", "No puedes decidir la falla: aprobaste la rifa.");
      if (opcion !== "seguir_esperando" && opcion !== "suspender_reprogramar") {
        return falla("dato_invalido", "Reenviar la solicitud está por definir con Coljuegos y no se puede hacer desde el panel.");
      }
      const e = revisarMotivo(motivo, MOTIVOS_FALLA_SORTEO);
      if (e) return e;
      const base = a.solicitud?.enviada ?? r.sorteo;
      a.falla = { red: a.falla?.red ?? "Sin incidente publicado", decision: { opcion, motivo, primera: { quien, cuando: ctx.ahora() }, ...(opcion === "seguir_esperando" ? { hasta: mas(base, 1800) } : {}) } };
      ctx.registrar({ actor: P(quien), accion: `Propuso ${opcion === "seguir_esperando" ? "seguir esperando" : "suspender y pedir reprogramación"} (1 de 2)`, pantalla: "A6", rifa: id, detalle: motivo.detalle });
      return exito(vista(a, r, quien, s.sesion.permisos), "Propuesta registrada. Falta la segunda firma. Queda en la bitácora y en el acta.");
    },

    async aprobarFalla(token, id) {
      const s = ctx.exigir(token, "sorteos.armar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { a, r } = x;
      const quien = s.sesion.persona.clave;
      const d = a.falla?.decision;
      if (!d || d.segunda) return falla("estado_invalido", "No hay una propuesta esperando la segunda firma.");
      if (d.primera.quien === quien) return falla("misma_persona", "Ya diste la primera firma. La segunda la da otra persona.");
      if (aproboRifa(id).quien === quien) return falla("separacion_funciones", "No puedes decidir la falla: aprobaste la rifa.");
      d.segunda = { quien, cuando: ctx.ahora() };
      ctx.registrar({ actor: P(quien), accion: `Confirmó ${d.opcion === "seguir_esperando" ? "seguir esperando" : "suspender y pedir reprogramación"} (2 de 2)`, pantalla: "A6", rifa: id, detalle: d.motivo.detalle });
      return exito(
        vista(a, r, quien, s.sesion.permisos),
        d.opcion === "suspender_reprogramar" ? "Sorteo suspendido. Se pide la reprogramación a la autoridad. Queda en la bitácora." : `Seguimos esperando hasta las ${hora(d.hasta ?? r.sorteo)}. Queda en la bitácora.`,
      );
    },

    async transmision(token, id) {
      const x = exigirTx(token, id, false);
      if (!x.ok) return null;
      return detalleTx(x.t, x.r, x.s.permisos);
    },

    async pasarSenalAlterna(token, id) {
      const x = exigirTx(token, id, true);
      if (!x.ok) return x;
      const { t, r, s } = x;
      if (t.conAlterna || !t.alAireDesde || ms(ctx.ahora()) < ms(t.alAireDesde)) return falla("estado_invalido", "La transmisión no está al aire por la principal.");
      t.conAlterna = true;
      t.fallas.push({ hora: ctx.ahora(), que: `Cambio a la alterna a mano (${nombre(s.persona.clave)})` });
      ctx.registrar({ actor: P(s.persona.clave), accion: "Pasó la transmisión a la señal alterna", pantalla: "A6", rifa: id });
      return exito(detalleTx(t, r, s.permisos), "Pasamos a la señal alterna. Queda en la bitácora.");
    },

    async mostrarAvisoEnPantalla(token, id, texto) {
      const x = exigirTx(token, id, true);
      if (!x.ok) return x;
      const { t, r, s } = x;
      const limpio = texto.trim();
      if (limpio === QUITAR_AVISO) {
        delete t.aviso;
        return exito(detalleTx(t, r, s.permisos), "Quitaste el aviso.");
      }
      if (limpio.length < 10) return falla("motivo_requerido", "Escribe el aviso con al menos 10 caracteres.");
      if (/\d{4,}/.test(limpio)) return falla("dato_invalido", "El aviso no puede llevar números: el resultado aparece en pantalla solo.");
      t.aviso = limpio;
      t.fallas.push({ hora: ctx.ahora(), que: `Aviso en pantalla: «${limpio}»` });
      ctx.registrar({ actor: P(s.persona.clave), accion: "Mostró un aviso en la transmisión", pantalla: "A6", rifa: id, detalle: limpio });
      return exito(detalleTx(t, r, s.permisos), "Aviso en pantalla. Queda en la bitácora.");
    },

    async guardarPruebaTransmision(token, id, datos) {
      const x = exigirTx(token, id, true);
      if (!x.ok) return x;
      const { t, r, s } = x;
      if (!t.prueba || t.prueba.guardada) return falla("estado_invalido", "No hay una prueba abierta.");
      const ok = new Set(datos.ok);
      t.prueba.lista = t.prueba.lista.map((i) => ({ ...i, ok: ok.has(i.codigo) }));
      if (datos.notas.trim()) t.prueba.notas = datos.notas.trim();
      t.prueba.guardada = { quien: s.persona.clave, cuando: ctx.ahora() };
      const faltan = t.prueba.lista.filter((i) => !i.ok).length;
      ctx.registrar({ actor: P(s.persona.clave), accion: `Guardó la prueba del canal alterno (${t.prueba.lista.length - faltan} de ${t.prueba.lista.length} en orden)`, pantalla: "A6", rifa: id, ...(t.prueba.notas ? { detalle: t.prueba.notas } : {}) });
      return exito(detalleTx(t, r, s.permisos), faltan ? `Prueba guardada con ${faltan} ${faltan === 1 ? "punto pendiente" : "puntos pendientes"}. Queda en la bitácora.` : "Prueba guardada: todo en orden. Queda en la bitácora.");
    },
  };
}
