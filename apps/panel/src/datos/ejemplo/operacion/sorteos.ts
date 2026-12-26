/**
 * A6 · Sorteos. 3 pendientes: RF-00139 por confirmar (anoche, Lotería de Bogotá),
 * RF-00163 hoy (Lotería de Medellín) y RF-00168 con una corrección en doble aprobación.
 * El resultado se captura en dos fuentes (número de 4 cifras + serie de 3) por dos
 * personas distintas y lo confirma una tercera; ninguna aprobó la rifa.
 */
import type { ClavePersona, Fecha, IdRifa, PremioMayor, Rifa, Sesion } from "../../tipos/comun";
import type {
  AccionOfrecida, AccionSorteo, Bloqueo, BoletoGanador, CalendarioSorteos, CapturaFuente, CompradorBoleto,
  DetalleSorteo, DiaCalendario, FaltaSorteo, FilaComparacion, FilaSorteo, PasoLineaTiempo, PestanaSorteos,
  RepositorioOperacion, ResultadoSorteo, SeparacionSorteo,
} from "../../tipos/operacion";
import { MOTIVOS_CORRECCION, MOTIVOS_RECHAZO_CORRECCION } from "../../tipos/operacion";
import { bloqueoSorteo, numeroGanador, puedeSegundaAprobacion, validarPremioMayor, type Participacion } from "../../../reglas";
import { boleto, fecha, fechaHora, hora, NOMBRE_LOTERIA, numero } from "../../../locales/formato";
import { actoDeSemilla, calendarioVenta, cierreVentasDe, conteoNumeros, diasMinimos, reporteBoleteria, siguienteSorteo } from "./coljuegos";
import type { Contexto } from "../contexto";
import type { EstadoOperacion, Sorteo } from "./estado";
import { reglaTamano } from "./revision";
import {
  P, SISTEMA, U, alas, coincide, conPermiso, diaAnterior, diaSiguiente, ev, exito, falla, fechaDe, historial,
  iso, listaNombres, ms, nombre, paginar, revisarMotivo, revisarNota, sumarHoras, type Semilla,
} from "./utiles";

const T = (f: string, h: string) => `${f}T${h}:00-05:00`;

/** RF-00136: 82 de 100 vendidos; estos 18 siguen libres (A-10, A-22). */
const SIN_VENDER_136 = [2, 9, 14, 21, 27, 30, 38, 44, 49, 55, 61, 66, 70, 77, 83, 89, 94, 99];

export const SORTEOS_SEMILLA: Sorteo[] = [
  {
    id: "RF-00139", numeroSorteo: "2867", recibido: T("2026-12-03", "23:16"), compradores: 63,
    ventasCerradas: T("2026-12-02", "23:00"),
    reportePrevio: {
      cuando: T("2026-12-03", "20:41"), quien: "jtorres", acuse: T("2026-12-03", "20:44"),
      archivo: { nombre: "reporte-previo-RF-00139.pdf", peso: "88 KB" },
    },
    fuentes: {
      1: {
        fuente: 1, tipo: "Publicación oficial de la Lotería de Bogotá", premio: { numero: "7341", serie: "112" },
        numeroSorteo: "2867", fechaSorteo: "2026-12-03", quien: "jtorres", cuando: T("2026-12-03", "22:58"),
        evidencia: { nombre: "loteria-bogota-2867.png", peso: "412 KB" },
      },
      2: {
        fuente: 2, tipo: "Grabación de la transmisión en vivo del sorteo", premio: { numero: "7341", serie: "112" },
        numeroSorteo: "2867", fechaSorteo: "2026-12-03", quien: "vortiz", cuando: T("2026-12-03", "23:16"),
        evidencia: { nombre: "transmision-2867.mp4", peso: "38 MB", nota: "minuto 00:14:32" },
      },
    },
    anteriores: [],
    asignados: { fuente1: "jtorres", fuente2: "vortiz", confirma: "dcardenas" },
    boletos: { "41": { usuario: "US-100318", comprado: T("2026-11-21", "14:03"), movimiento: "MV-102915", valor: 60_000 } },
  },
  {
    id: "RF-00163", recibido: T("2026-12-04", "00:00"), compradores: 412, ventasCerradas: T("2026-12-03", "23:00"), fuentes: {}, anteriores: [],
    asignados: { fuente1: "agomez", fuente2: "vortiz", confirma: "dcardenas" }, boletos: {},
  },
  {
    id: "RF-00168", numeroSorteo: "4612", recibido: T("2026-12-04", "09:48"), compradores: 71,
    ventasCerradas: T("2026-11-27", "23:00"),
    reportePrevio: {
      cuando: T("2026-11-28", "20:52"), quien: "vortiz", acuse: T("2026-11-28", "20:55"),
      archivo: { nombre: "reporte-previo-RF-00168.pdf", peso: "84 KB" },
    },
    fuentes: {
      1: {
        fuente: 1, tipo: "Publicación oficial de la Lotería de Boyacá", premio: { numero: "4958", serie: "087" },
        numeroSorteo: "4612", fechaSorteo: "2026-11-28", quien: "vortiz", cuando: T("2026-11-28", "23:05"),
        evidencia: { nombre: "loteria-boyaca-4612.png", peso: "398 KB" },
      },
      2: {
        fuente: 2, tipo: "Boletín de resultados de la Lotería de Boyacá", premio: { numero: "4958", serie: "087" },
        numeroSorteo: "4612", fechaSorteo: "2026-11-28", quien: "jtorres", cuando: T("2026-11-28", "23:20"),
        evidencia: { nombre: "boletin-4612.pdf", peso: "120 KB" },
      },
    },
    anteriores: [],
    asignados: { fuente1: "vortiz", fuente2: "jtorres", confirma: "agomez" },
    confirmacion: { quien: "agomez", cuando: T("2026-11-29", "09:10"), premio: { numero: "4958", serie: "087" }, numero: "58" },
    correccion: {
      doble: {
        accion: "corregir_resultado",
        motivo: {
          codigo: "fe_de_erratas",
          detalle: "La Lotería de Boyacá publicó el 30/11/2026 una fe de erratas: el premio mayor del sorteo N.º 4612 es 4985, no 4958. Lo reportó karen.h en el caso CS-0412 el 03/12/2026 a las 18:20.",
        },
        primera: { quien: "jtorres", cuando: T("2026-12-04", "09:48") },
      },
      fuentes: [
        {
          fuente: 1, tipo: "Fe de erratas publicada por la Lotería de Boyacá", premio: { numero: "4985", serie: "087" },
          numeroSorteo: "4612", fechaSorteo: "2026-11-28", quien: "jtorres", cuando: T("2026-12-04", "09:20"),
          evidencia: { nombre: "fe-erratas-4612.pdf", peso: "96 KB" },
        },
        {
          fuente: 2, tipo: "Grabación de la transmisión en vivo, minuto 00:11:05", premio: { numero: "4985", serie: "087" },
          numeroSorteo: "4612", fechaSorteo: "2026-11-28", quien: "vortiz", cuando: T("2026-12-04", "09:41"),
          evidencia: { nombre: "transmision-4612.mp4", peso: "41 MB" },
        },
      ],
      pausaEntregaDesde: T("2026-12-04", "09:48"),
      antes: { premio: { numero: "4958", serie: "087" }, numero: "58", confirmo: { quien: "agomez", cuando: T("2026-11-29", "09:10") } },
    },
    boletos: {
      "58": { usuario: "US-100631", comprado: T("2026-11-10", "19:22"), movimiento: "MV-101744", valor: 90_000 },
      "85": { usuario: "US-100877", comprado: T("2026-11-12", "08:51"), movimiento: "MV-101802", valor: 90_000 },
    },
  },
  { id: "RF-00136", recibido: T("2026-12-05", "00:00"), compradores: 57, fuentes: {}, anteriores: [], asignados: {}, boletos: {}, reservados: 3, noVendidos: SIN_VENDER_136 },
  { id: "RF-00138", recibido: T("2026-12-05", "00:00"), compradores: 61, fuentes: {}, anteriores: [], asignados: {}, boletos: {}, reservados: 1, noVendidos: [4, 17, 58, 73, 91] },
  // Coljuegos A-20: ganó el 07, que no se vendió. Daniel confirmó y se pidió la reprogramación al operador.
  {
    id: "RF-00314", numeroSorteo: "4977", recibido: T("2026-12-02", "23:30"), compradores: 79,
    ventasCerradas: T("2026-12-01", "23:00"),
    reportePrevio: {
      cuando: T("2026-12-02", "15:10"), quien: "jtorres", acuse: T("2026-12-02", "15:12"),
      archivo: { nombre: "reporte-previo-RF-00314.pdf", peso: "81 KB" },
    },
    fuentes: {
      1: {
        fuente: 1, tipo: "Publicación oficial de la Lotería de Manizales", premio: { numero: "6107", serie: "045" },
        numeroSorteo: "4977", fechaSorteo: "2026-12-02", quien: "agomez", cuando: T("2026-12-02", "23:12"),
        evidencia: { nombre: "loteria-manizales-4977.png", peso: "405 KB" },
      },
      2: {
        fuente: 2, tipo: "Grabación de la transmisión en vivo del sorteo", premio: { numero: "6107", serie: "045" },
        numeroSorteo: "4977", fechaSorteo: "2026-12-02", quien: "jtorres", cuando: T("2026-12-02", "23:30"),
        evidencia: { nombre: "transmision-4977.mp4", peso: "36 MB", nota: "minuto 00:12:10" },
      },
    },
    anteriores: [],
    asignados: { fuente1: "agomez", fuente2: "jtorres", confirma: "dcardenas" },
    confirmacion: { quien: "dcardenas", cuando: T("2026-12-03", "09:40"), premio: { numero: "6107", serie: "045" }, numero: "07" },
    boletos: {},
    noVendidos: [3, 7, 12, 19, 26, 33, 48, 51, 64, 72, 80, 88, 95],
    anulados: [33, 51],
    reprogramacion: {
      solicitada: { quien: "dcardenas", cuando: T("2026-12-03", "09:41") },
      nuevaFecha: T("2027-01-06", "23:00"),
      loteria: "manizales",
    },
  },
  { id: "RF-00151", recibido: T("2026-12-09", "00:00"), compradores: 54, fuentes: {}, anteriores: [], asignados: {}, boletos: {} },
  { id: "RF-00142", recibido: T("2027-01-15", "00:00"), compradores: 297, fuentes: {}, anteriores: [], asignados: {}, boletos: {} },
];

/**
 * Sorteos de diciembre de rifas en venta que no tienen pendientes en A6 ni fila en otra
 * pantalla (decisión propia): solo suman en el calendario, como en el diseño.
 */
export const OTROS_SORTEOS_DEL_MES: Record<Fecha, number> = {
  "2026-12-10": 1, "2026-12-11": 2, "2026-12-12": 1, "2026-12-16": 1, "2026-12-17": 1, "2026-12-18": 3,
  "2026-12-19": 1, "2026-12-23": 2, "2026-12-26": 1, "2026-12-30": 1,
};

export const BITACORA_SORTEOS: Semilla[] = [
  ev(T("2026-12-03", "09:41"), P("dcardenas"), "Pidió la reprogramación al operador: el 07 no se vendió", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-03", "09:40"), P("dcardenas"), "Confirmó el resultado 6107: gana el 07, no vendido", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-02", "23:30"), P("jtorres"), "Capturó la fuente 2: 6107, serie 045", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-02", "23:12"), P("agomez"), "Capturó la fuente 1: 6107, serie 045", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-02", "15:10"), P("jtorres"), "Envió el reporte previo al operador", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-01", "23:00"), SISTEMA, "Cerró las ventas: 87 de 100 boletos (día hábil anterior al sorteo)", { pantalla: "A6", rifa: "RF-00314" }),
  ev(T("2026-12-03", "23:00"), SISTEMA, "Cerró las ventas: 1.000 de 1.000 boletos (día hábil anterior al sorteo)", { pantalla: "A6", rifa: "RF-00163" }),
  ev(T("2026-12-03", "23:16"), P("vortiz"), "Capturó la fuente 2: 7341, serie 112", { pantalla: "A6", rifa: "RF-00139" }),
  ev(T("2026-12-03", "22:58"), P("jtorres"), "Capturó la fuente 1: 7341, serie 112", { pantalla: "A6", rifa: "RF-00139" }),
  ev(T("2026-12-03", "20:41"), P("jtorres"), "Envió el reporte previo al operador", { pantalla: "A6", rifa: "RF-00139" }),
  ev(T("2026-12-02", "23:00"), SISTEMA, "Cerró las ventas: 100 de 100 boletos", { pantalla: "A6", rifa: "RF-00139" }),
  ev(T("2026-12-04", "09:48"), P("jtorres"), "Pidió la corrección (aprobación 1 de 2)", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-12-04", "09:41"), P("vortiz"), "Capturó la nueva fuente 2", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-12-04", "09:20"), P("jtorres"), "Capturó la nueva fuente 1", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-12-03", "18:20"), U("US-100877"), "Abrió el caso CS-0412", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-11-29", "09:10"), P("agomez"), "Confirmó el resultado 4958", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-11-28", "23:20"), P("jtorres"), "Capturó la fuente 2: 4958, serie 087", { pantalla: "A6", rifa: "RF-00168" }),
  ev(T("2026-11-28", "23:05"), P("vortiz"), "Capturó la fuente 1: 4958, serie 087", { pantalla: "A6", rifa: "RF-00168" }),
];

// ───────────────────────────── Reglas de tiempo y estado ─────────────────────────────

/** A-01: el día hábil anterior al sorteo, a las 23:00 (antes eran 3 horas). */
const cierreVentas = (rifa: Rifa) => cierreVentasDe(rifa);

/** Números sin vender (A-10, A-22). Sin lista en la semilla se reparten de forma fija. */
function sinVender(s: Sorteo, rifa: Rifa): number[] {
  if (s.noVendidos) return s.noVendidos;
  const libres = Math.max(0, rifa.boletos - rifa.vendidos);
  if (libres === 0) return [];
  const paso = Math.max(1, Math.floor(rifa.boletos / libres));
  return Array.from({ length: libres }, (_, i) => (i * paso + 3) % rifa.boletos);
}

const vendido = (s: Sorteo, rifa: Rifa, n: string) => !sinVender(s, rifa).includes(Number(n));

/** Cargue del acto (A-15): aprobación en A4 + 5 días hábiles (semilla). */
function ventaDe(est: EstadoOperacion, rifa: Rifa) {
  const aprobo = est.aprobaciones.get(rifa.id)?.cuando ?? rifa.creada;
  return calendarioVenta(rifa, aprobo ? actoDeSemilla(aprobo) : undefined);
}

/** A-20: trámite de reprogramación cuando el número ganador no se vendió. */
function pedirReprogramacion(ctx: Contexto, s: Sorteo, rifa: Rifa, quien: ClavePersona, cuando: string): void {
  const minimo = diasMinimos(ctx.parametros);
  const desde = fechaDe(iso(ms(cuando) + minimo * 24 * 3600_000));
  s.reprogramacion = { solicitada: { quien, cuando }, nuevaFecha: siguienteSorteo(rifa.sorteo, desde), loteria: rifa.loteria };
  ctx.registrar({
    actor: P(quien), pantalla: "A6", rifa: rifa.id,
    accion: `Pidió la reprogramación al operador: el ${boleto(s.confirmacion?.numero ?? "", rifa.boletos)} no se vendió`,
    detalle: `Nueva fecha propuesta ${fechaHora(s.reprogramacion.nuevaFecha)}`,
  });
}
const reporteAntes = (rifa: Rifa) => sumarHoras(rifa.sorteo, -1);
const confirmarAntes = (rifa: Rifa) => alas(diaSiguiente(fechaDe(rifa.sorteo)), "12:00");

const correccionAbierta = (s: Sorteo) => !!s.correccion && !s.correccion.doble.segunda && !s.correccion.doble.rechazo;

function coincidenFuentes(s: Sorteo): boolean | null {
  const f1 = s.fuentes[1];
  const f2 = s.fuentes[2];
  if (!f1 || !f2) return null;
  return f1.premio.numero === f2.premio.numero && f1.premio.serie === f2.premio.serie;
}

export function esPendiente(s: Sorteo, rifa: Rifa, ahora: string): boolean {
  if (correccionAbierta(s)) return true;
  if (s.confirmacion) return false;
  return rifa.estado === "sorteo_por_confirmar" || fechaDe(rifa.sorteo) === fechaDe(ahora) || ms(rifa.sorteo) <= ms(ahora);
}

function falta(s: Sorteo, rifa: Rifa, ahora: string): { falta: FaltaSorteo; vence?: string } {
  if (correccionAbierta(s)) return { falta: { tipo: "correccion", aprobacion: 2 } };
  if (s.confirmacion) {
    return s.reprogramacion
      ? { falta: { tipo: "reprogramar", respuesta: s.reprogramacion.respuesta?.tipo ?? "esperando" } }
      : { falta: { tipo: "nada" } };
  }
  if (ms(ahora) >= ms(rifa.sorteo)) {
    const faltan = ([1, 2] as const).filter((n) => !s.fuentes[n]);
    return faltan.length > 0
      ? { falta: { tipo: "capturar_fuentes", faltan }, vence: confirmarAntes(rifa) }
      : { falta: { tipo: "confirmar", antes: confirmarAntes(rifa) }, vence: confirmarAntes(rifa) };
  }
  if (ms(ahora) < ms(cierreVentas(rifa))) return { falta: { tipo: "cierre_ventas", a: cierreVentas(rifa) } };
  if (!s.reportePrevio) return { falta: { tipo: "reporte_previo", antes: reporteAntes(rifa) }, vence: reporteAntes(rifa) };
  return { falta: { tipo: "sorteo", a: rifa.sorteo } };
}

export function filaSorteo(s: Sorteo, rifa: Rifa, ahora: string): FilaSorteo {
  const f = falta(s, rifa, ahora);
  return {
    id: s.id, nombre: rifa.nombre, boletos: rifa.boletos, loteria: rifa.loteria, sorteo: rifa.sorteo, estado: rifa.estado,
    falta: f.falta, ...(f.vence ? { vence: f.vence } : {}), recibido: s.recibido, enCorreccion: correccionAbierta(s),
  };
}

function participacion(est: EstadoOperacion, s: Sorteo): Participacion {
  const aprobo = est.aprobaciones.get(s.id)?.quien;
  return {
    rifa: s.id,
    ...(aprobo ? { aprobo } : {}),
    ...(s.fuentes[1] ? { fuente1: s.fuentes[1].quien } : {}),
    ...(s.fuentes[2] ? { fuente2: s.fuentes[2].quien } : {}),
  };
}

function puedenConfirmar(est: EstadoOperacion, s: Sorteo): ClavePersona[] {
  const fuera = new Set<ClavePersona | undefined>([
    est.aprobaciones.get(s.id)?.quien,
    s.fuentes[1]?.quien ?? s.asignados.fuente1,
    s.fuentes[2]?.quien ?? s.asignados.fuente2,
  ]);
  return conPermiso("sorteos.confirmar").filter((c) => !fuera.has(c));
}

function comprador(ctx: Contexto, s: Sorteo, n: string): CompradorBoleto | undefined {
  const b = s.boletos[n];
  const u = b ? ctx.usuarios.get(b.usuario) : undefined;
  return u ? { id: u.id, alias: u.alias, ...(u.nombre ? { nombre: u.nombre } : {}) } : undefined;
}

function resultado(s: Sorteo, rifa: Rifa): ResultadoSorteo | null {
  const tam = reglaTamano(rifa);
  if (s.confirmacion) return { premio: s.confirmacion.premio, cifras: tam.cifras, numero: s.confirmacion.numero };
  const f1 = s.fuentes[1];
  if (!f1 || coincidenFuentes(s) !== true) return null;
  const g = numeroGanador(rifa.boletos, f1.premio);
  return g.ok ? { premio: f1.premio, cifras: tam.cifras, numero: g.numero } : null;
}

function comparacion(s: Sorteo): FilaComparacion[] {
  const f1 = s.fuentes[1];
  const f2 = s.fuentes[2];
  if (!f1 || !f2) return [];
  const fila = (campo: FilaComparacion["campo"], a: string, b: string): FilaComparacion => ({ campo, fuente1: a, fuente2: b, coinciden: a === b });
  return [
    fila("numero", f1.premio.numero, f2.premio.numero),
    fila("serie", f1.premio.serie, f2.premio.serie),
    fila("sorteo", f1.numeroSorteo, f2.numeroSorteo),
    fila("fecha", fecha(`${f1.fechaSorteo}T12:00:00-05:00`), fecha(`${f2.fechaSorteo}T12:00:00-05:00`)),
  ];
}

// ───────────────────────────── Detalle ─────────────────────────────

function pasos(est: EstadoOperacion, s: Sorteo, rifa: Rifa, ahora: string): PasoLineaTiempo[] {
  const lista: PasoLineaTiempo[] = [];
  const vendidos = `${numero(rifa.vendidos)} de ${numero(rifa.boletos)}`;
  const jugado = ms(ahora) >= ms(rifa.sorteo);
  const cierre = cierreVentas(rifa);
  const cerro = s.ventasCerradas ?? (ms(ahora) >= ms(cierre) ? cierre : undefined);
  lista.push(
    cerro
      ? { titulo: "Ventas cerradas", estado: "hecho", detalle: `${fechaHora(cerro)} · automático, el día hábil anterior al sorteo · ${vendidos} boletos vendidos` }
      : { titulo: `Ventas cierran el ${fechaHora(cierre)}`, estado: fechaDe(cierre) === fechaDe(ahora) ? "actual" : "pendiente", detalle: `${vendidos} vendidos · el día del sorteo no se vende` },
  );
  const rp = s.reportePrevio;
  lista.push(
    rp
      ? {
          titulo: "Reporte previo enviado", estado: "hecho", archivo: rp.archivo,
          detalle: `${fechaHora(rp.cuando)} · ${nombre(rp.quien)} · ${numero(rifa.vendidos)} boletos de ${s.compradores} compradores · acuse del operador a las ${hora(rp.acuse)}`,
        }
      : { titulo: `Reporte previo antes de ${hora(reporteAntes(rifa))}`, estado: "pendiente" },
  );
  lista.push(
    jugado
      ? { titulo: "Sorteo jugado", estado: "hecho", detalle: `${fechaHora(rifa.sorteo)} · ${NOMBRE_LOTERIA[rifa.loteria]}${s.numeroSorteo ? ` · sorteo N.º ${s.numeroSorteo}` : ""}` }
      : { titulo: `Sorteo ${hora(rifa.sorteo)} · ${NOMBRE_LOTERIA[rifa.loteria]}`, estado: "pendiente", detalle: `Gana: ${reglaTamano(rifa).regla.toLowerCase()}` },
  );
  for (const n of [1, 2] as const) {
    const f = s.fuentes[n];
    const asignado = n === 1 ? s.asignados.fuente1 : s.asignados.fuente2;
    lista.push(
      f
        ? { titulo: `Fuente ${n} capturada`, estado: "hecho", detalle: `${fechaHora(f.cuando)} · ${nombre(f.quien)}` }
        : {
            titulo: `Captura de la fuente ${n}`, estado: jugado ? "actual" : "pendiente",
            ...(asignado ? { detalle: `Asignada a ${nombre(asignado)}` } : {}),
          },
    );
  }
  const c = s.confirmacion;
  lista.push(
    c
      ? { titulo: "Resultado confirmado", estado: "hecho", detalle: `${fechaHora(c.cuando)} · ${nombre(c.quien)} · ${c.premio.numero}` }
      : {
          titulo: "Confirmación del resultado",
          estado: s.fuentes[1] && s.fuentes[2] ? "actual" : "pendiente",
          detalle: `Puede confirmar: ${listaNombres(puedenConfirmar(est, s))}`,
        },
  );
  if (s.correccion) {
    const d = s.correccion.doble;
    lista.push({
      titulo: "Corrección del resultado",
      estado: correccionAbierta(s) ? "actual" : "hecho",
      detalle: d.segunda
        ? `Aprobación 2 de 2 · ${nombre(d.segunda.quien)} · ${fechaHora(d.segunda.cuando)}`
        : d.rechazo
          ? `Rechazada · ${nombre(d.rechazo.quien)} · ${fechaHora(d.rechazo.cuando)}`
          : `Aprobación 1 de 2 · ${nombre(d.primera.quien)} · ${fechaHora(d.primera.cuando)}`,
    });
  }
  const rp2 = s.reprogramacion;
  if (rp2) {
    lista.push({
      titulo: "Próximo a reprogramar",
      estado: rp2.respuesta ? "hecho" : "actual",
      detalle: `Solicitud al operador · ${fechaHora(rp2.solicitada.cuando)} · nueva fecha ${fechaHora(rp2.nuevaFecha)} · ${
        rp2.respuesta ? `${rp2.respuesta.tipo === "aprobada" ? "aprobada" : "negada"} el ${fechaHora(rp2.respuesta.cuando)}` : "esperando la respuesta del operador"
      }`,
    });
    lista.push({ titulo: "Aviso a los compradores", estado: c ? "hecho" : "pendiente" });
    return lista;
  }
  lista.push({ titulo: "Aviso a quien ganó y a los compradores", estado: c ? "hecho" : "pendiente" });
  lista.push({
    titulo: "Entrega del premio (en Entregas)",
    estado: "pendiente",
    ...(correccionAbierta(s) && s.correccion ? { detalle: `En pausa desde ${fechaHora(s.correccion.pausaEntregaDesde)}` } : {}),
  });
  return lista;
}

function acciones(est: EstadoOperacion, s: Sorteo, rifa: Rifa, sesion: Sesion, ahora: string): AccionOfrecida<AccionSorteo>[] {
  const quien = sesion.persona.clave;
  const permisos = sesion.permisos;
  const aprobo = est.aprobaciones.get(s.id);
  const lista: AccionOfrecida<AccionSorteo>[] = [];
  const con = (accion: AccionSorteo, bloqueo?: Bloqueo): AccionOfrecida<AccionSorteo> => ({ accion, ...(bloqueo ? { bloqueo } : {}) });

  if (s.correccion && correccionAbierta(s)) {
    if (!permisos.includes("sorteos.corregir")) return lista;
    const b = bloqueoCorreccion(est, s, quien);
    lista.push(con("rechazar_correccion", b), con("aprobar_correccion", b));
    return lista;
  }
  if (s.confirmacion) {
    if (permisos.includes("sorteos.corregir")) {
      lista.push(con("pedir_correccion", aprobo?.quien === quien ? { razon: "aprobo_la_rifa", texto: "No puedes pedir una corrección: aprobaste esta rifa." } : undefined));
    }
    return lista;
  }
  if (ms(ahora) < ms(rifa.sorteo)) {
    if (!s.reportePrevio && permisos.includes("sorteos.capturar")) {
      let b: Bloqueo | undefined;
      if (aprobo?.quien === quien) b = { razon: "aprobo_la_rifa", texto: `No puedes enviar el reporte previo: aprobaste esta rifa el ${fecha(aprobo.cuando)}.` };
      else if (ms(ahora) < ms(cierreVentas(rifa))) b = { razon: "fuera_de_horario", texto: `Disponible desde el ${fechaHora(cierreVentas(rifa))}, cuando cierren las ventas.` };
      else if (ms(ahora) > ms(reporteAntes(rifa))) b = { razon: "fuera_de_horario", texto: `El reporte previo se enviaba hasta las ${hora(reporteAntes(rifa))}.` };
      lista.push(con("enviar_reporte_previo", b));
    }
    return lista;
  }
  const p = participacion(est, s);
  if (permisos.includes("sorteos.capturar")) {
    for (const n of [1, 2] as const) {
      if (s.fuentes[n] && s.pedido?.fuente !== n) continue;
      const razon = bloqueoSorteo(p, quien, n === 1 ? "fuente1" : "fuente2");
      lista.push(
        con(
          n === 1 ? "capturar_fuente_1" : "capturar_fuente_2",
          razon === "aprobo_la_rifa" && aprobo
            ? { razon, texto: `No puedes capturar este sorteo: aprobaste esta rifa el ${fecha(aprobo.cuando)}.` }
            : razon
              ? { razon, texto: "Ya capturaste la otra fuente. Esta la captura otra persona." }
              : undefined,
        ),
      );
    }
  }
  if (permisos.includes("sorteos.confirmar")) {
    const pueden = listaNombres(puedenConfirmar(est, s));
    const razon = bloqueoSorteo(p, quien, "confirmar");
    let b: Bloqueo | undefined;
    if (razon === "aprobo_la_rifa" && aprobo) {
      b = { razon, texto: `No puedes confirmar este sorteo: aprobaste esta rifa el ${fecha(aprobo.cuando)}. Lo confirma alguien que no la aprobó ni capturó una fuente: ${pueden}.` };
    } else if (razon) {
      b = { razon, texto: `No puedes confirmar este sorteo: capturaste una de las fuentes. Lo confirma alguien que no la aprobó ni capturó una fuente: ${pueden}.` };
    } else if (!s.fuentes[1] || !s.fuentes[2]) {
      b = { razon: "faltan_fuentes", texto: "Faltan fuentes por capturar: se confirma con las dos." };
    } else if (coincidenFuentes(s) === false) {
      b = { razon: "fuentes_no_coinciden", texto: "Bloqueado: las dos fuentes no coinciden." };
    }
    lista.push(con("confirmar", b));
    if (razon) lista.push(con("pedir_confirmacion"));
  }
  // Si no coinciden, la pide quien captura; si coinciden, también quien va a confirmar y vio algo raro en la evidencia.
  const coinciden = coincidenFuentes(s);
  const vaAConfirmar = lista.some((a) => a.accion === "confirmar" && !a.bloqueo);
  if (permisos.includes("sorteos.capturar") && !s.pedido && (coinciden === false || (coinciden === true && vaAConfirmar))) lista.push(con("pedir_nueva_captura"));
  return lista;
}

function bloqueoCorreccion(est: EstadoOperacion, s: Sorteo, quien: ClavePersona): Bloqueo | undefined {
  const c = s.correccion;
  if (!c) return undefined;
  if (!puedeSegundaAprobacion(c.doble, quien)) return { razon: "misma_persona", texto: "Ya diste la aprobación 1. La segunda la da otra persona." };
  const razon = bloqueoSorteo(
    { rifa: s.id, ...(est.aprobaciones.get(s.id) ? { aprobo: est.aprobaciones.get(s.id)?.quien } : {}), fuente1: c.fuentes[0].quien, fuente2: c.fuentes[1].quien },
    quien,
    "confirmar",
  );
  if (razon === "aprobo_la_rifa") return { razon, texto: "No puedes dar la segunda aprobación: aprobaste esta rifa." };
  if (razon) return { razon, texto: "No puedes dar la segunda aprobación: capturaste una de las nuevas fuentes." };
  return undefined;
}

// ───────────────────────────── Calendario ─────────────────────────────

function calendario(ctx: Contexto, est: EstadoOperacion, mes: string): CalendarioSorteos {
  const ahora = ctx.ahora();
  const hoy = fechaDe(ahora);
  const conteo = new Map<Fecha, { n: number; porConfirmar: boolean }>();
  for (const [f, n] of Object.entries(OTROS_SORTEOS_DEL_MES)) conteo.set(f, { n, porConfirmar: false });
  for (const s of est.sorteos.values()) {
    const rifa = ctx.rifas.get(s.id);
    if (!rifa) continue;
    const f = fechaDe(rifa.sorteo);
    const actual = conteo.get(f) ?? { n: 0, porConfirmar: false };
    actual.n += 1;
    if (!s.confirmacion && ms(rifa.sorteo) <= ms(ahora)) actual.porConfirmar = true;
    conteo.set(f, actual);
  }
  let d: Fecha = `${mes}-01`;
  while (new Date(`${d}T12:00:00-05:00`).getUTCDay() !== 1) d = diaAnterior(d);
  const semanas: DiaCalendario[][] = [];
  do {
    const semana: DiaCalendario[] = [];
    for (let i = 0; i < 7; i++) {
      const delMes = d.startsWith(mes);
      const c = conteo.get(d);
      semana.push({ fecha: d, sorteos: delMes ? (c?.n ?? 0) : 0, porConfirmar: delMes && !!c?.porConfirmar, esHoy: d === hoy, delMes });
      d = diaSiguiente(d);
    }
    semanas.push(semana);
  } while (d.startsWith(mes));
  return { mes, semanas };
}

// ───────────────────────────── Repositorio ─────────────────────────────

export function pendientesSorteos(ctx: Contexto, est: EstadoOperacion): FilaSorteo[] {
  const ahora = ctx.ahora();
  return [...est.sorteos.values()]
    .map((s) => ({ s, rifa: ctx.rifas.get(s.id) }))
    .filter((x): x is { s: Sorteo; rifa: Rifa } => !!x.rifa && esPendiente(x.s, x.rifa, ahora))
    .map((x) => filaSorteo(x.s, x.rifa, ahora));
}

type MetodosSorteos = Pick<
  RepositorioOperacion,
  | "colaSorteos" | "calendarioSorteos" | "detalleSorteo" | "capturarFuente" | "confirmarResultado" | "pedirConfirmacion"
  | "pedirNuevaCaptura" | "enviarReportePrevio" | "pedirCorreccionResultado" | "aprobarCorreccionResultado" | "rechazarCorreccionResultado"
>;

const textoPremio = (p: PremioMayor) => `${p.numero}, serie ${p.serie}`;

export function crearSorteos(ctx: Contexto, est: EstadoOperacion): MetodosSorteos {
  function buscar(id: IdRifa): { s: Sorteo; rifa: Rifa } | null {
    const s = est.sorteos.get(id);
    const rifa = ctx.rifas.get(id);
    return s && rifa ? { s, rifa } : null;
  }

  const nombreComprador = (c?: CompradorBoleto) => c?.nombre ?? c?.alias;

  return {
    async colaSorteos(token, filtro) {
      const pestana: PestanaSorteos = filtro.pestana ?? "pendientes";
      const ahora = ctx.ahora();
      const todas = [...est.sorteos.values()]
        .map((s) => ({ s, rifa: ctx.rifas.get(s.id) }))
        .filter((x): x is { s: Sorteo; rifa: Rifa } => !!x.rifa);
      const en: Record<PestanaSorteos, (x: { s: Sorteo; rifa: Rifa }) => boolean> = {
        pendientes: (x) => esPendiente(x.s, x.rifa, ahora),
        hoy: (x) => fechaDe(x.rifa.sorteo) === fechaDe(ahora),
        proximos: (x) => ms(x.rifa.sorteo) > ms(ahora),
        confirmados: (x) => !!x.s.confirmacion,
      };
      const pend = todas.filter(en.pendientes);
      const resumen = {
        pendientes: pend.length,
        porConfirmar: pend.filter((x) => !x.s.confirmacion && ms(x.rifa.sorteo) <= ms(ahora) && !correccionAbierta(x.s)).length,
        hoy: todas.filter(en.hoy).length,
        correcciones: todas.filter((x) => correccionAbierta(x.s)).length,
      };
      const s = ctx.exigir(token, "sorteos.ver", false);
      if (!s.ok) {
        return { elementos: [], total: 0, pagina: 1, porPagina: 10, pestana, pestanas: { pendientes: 0, hoy: 0, proximos: 0, confirmados: 0 }, resumen };
      }
      const pestanas = {
        pendientes: pend.length, hoy: resumen.hoy, proximos: todas.filter(en.proximos).length,
        confirmados: todas.filter(en.confirmados).length,
      };
      const filas = todas
        .filter(en[pestana])
        .filter((x) => !filtro.loteria || x.rifa.loteria === filtro.loteria)
        .filter((x) => !filtro.mes || pestana === "pendientes" || x.rifa.sorteo.startsWith(filtro.mes))
        .filter((x) => coincide(filtro.busqueda, x.rifa.nombre, x.rifa.id))
        .map((x) => filaSorteo(x.s, x.rifa, ahora))
        .sort((a, b) =>
          pestana === "confirmados"
            ? ms(b.sorteo) - ms(a.sorteo)
            : pestana === "pendientes"
              ? (a.vence ? ms(a.vence) : Infinity) - (b.vence ? ms(b.vence) : Infinity)
              : ms(a.sorteo) - ms(b.sorteo),
        );
      return { ...paginar(filas, filtro, 10), pestana, pestanas, resumen };
    },

    async calendarioSorteos(token, mes) {
      const s = ctx.exigir(token, "sorteos.ver", false);
      if (!s.ok || !/^\d{4}-\d{2}$/.test(mes)) return null;
      return calendario(ctx, est, mes);
    },

    async detalleSorteo(token, id) {
      const sesion = ctx.exigir(token, "sorteos.ver", false);
      const x = buscar(id);
      if (!sesion.ok || !x) return null;
      const { s, rifa } = x;
      const ahora = ctx.ahora();
      const aprobo = est.aprobaciones.get(id) ?? { quien: "dcardenas" as ClavePersona, cuando: rifa.creada ?? rifa.sorteo };
      const res = resultado(s, rifa);
      const ganador: BoletoGanador | null = res
        ? (() => {
            const b = s.boletos[res.numero];
            const c = comprador(ctx, s, res.numero);
            return {
              numero: res.numero,
              ...(c ? { comprador: c } : {}),
              ...(b ? { comprado: b.comprado, movimiento: b.movimiento, valor: b.valor } : {}),
              confirmado: !!s.confirmacion && s.confirmacion.numero === res.numero,
              vendido: vendido(s, rifa, res.numero),
            };
          })()
        : null;
      const separacion: SeparacionSorteo = {
        aprobo,
        ...(s.fuentes[1] ? { fuente1: s.fuentes[1].quien } : {}),
        ...(s.fuentes[2] ? { fuente2: s.fuentes[2].quien } : {}),
        ...(s.confirmacion ? { confirmo: { quien: s.confirmacion.quien, cuando: s.confirmacion.cuando } } : {}),
        asignados: s.asignados,
        puedenConfirmar: puedenConfirmar(est, s),
      };
      const c = s.correccion;
      const venta = ventaDe(est, rifa);
      const detalle: DetalleSorteo = {
        ...filaSorteo(s, rifa, ahora),
        rifadorId: rifa.rifadorId, rifador: rifa.rifador, vendidos: rifa.vendidos, tamano: reglaTamano(rifa),
        ...(s.numeroSorteo ? { numeroSorteo: s.numeroSorteo } : {}),
        cierreVentas: cierreVentas(rifa), reportePrevioAntes: reporteAntes(rifa), confirmarAntes: confirmarAntes(rifa),
        pasos: pasos(est, s, rifa, ahora),
        fuentes: s.fuentes,
        anteriores: s.anteriores,
        comparacion: comparacion(s),
        coinciden: coincidenFuentes(s),
        resultado: res,
        ganador,
        separacion,
        ...(c
          ? {
              correccion: {
                doble: c.doble,
                antes: { premio: c.antes.premio, numero: c.antes.numero, confirmo: c.antes.confirmo, ...(comprador(ctx, s, c.antes.numero) ? { ganador: comprador(ctx, s, c.antes.numero) } : {}) },
                despues: (() => {
                  const g = numeroGanador(rifa.boletos, c.fuentes[0].premio);
                  const n = g.ok ? g.numero : "";
                  const comp = comprador(ctx, s, n);
                  return { premio: c.fuentes[0].premio, numero: n, ...(comp ? { ganador: comp } : {}) };
                })(),
                fuentes: c.fuentes,
                coinciden: c.fuentes[0].premio.numero === c.fuentes[1].premio.numero && c.fuentes[0].premio.serie === c.fuentes[1].premio.serie,
                pausaEntregaDesde: c.pausaEntregaDesde,
                excluidos: [...new Set([c.doble.primera.quien, aprobo.quien, c.fuentes[0].quien, c.fuentes[1].quien])],
              },
            }
          : {}),
        ...(s.pedido ? { pedidoNuevaCaptura: s.pedido } : {}),
        venta,
        numeros: conteoNumeros(rifa, ahora, {
          autorizada: true, venta, reservados: s.reservados ?? 0, sinVender: sinVender(s, rifa).length,
          ...(s.confirmacion ? { ganador: s.confirmacion.numero, ganadorVendido: vendido(s, rifa, s.confirmacion.numero) } : {}),
        }),
        ...(ms(ahora) >= ms(venta.cierre)
          ? { boleteria: reporteBoleteria(rifa, s.ventasCerradas ?? venta.cierre, sinVender(s, rifa), s.anulados ?? []) }
          : {}),
        ...(s.reprogramacion ? { reprogramacion: s.reprogramacion } : {}),
        historial: historial(ctx, { rifa: id }),
        acciones: acciones(est, s, rifa, sesion.sesion, ahora),
      };
      return detalle;
    },

    async capturarFuente(token, id, fuente, datos) {
      const sesion = ctx.exigir(token, "sorteos.capturar");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s, rifa } = x;
      const ahora = ctx.ahora();
      if (ms(ahora) < ms(rifa.sorteo)) return falla("estado_invalido", `Disponible después del sorteo, a las ${hora(rifa.sorteo)}.`);
      if (s.confirmacion) return falla("estado_invalido", "Este resultado ya se confirmó. Para cambiarlo, pide una corrección.");
      const previa = s.fuentes[fuente];
      if (previa && s.pedido?.fuente !== fuente) {
        return falla("estado_invalido", "Una fuente capturada no se edita: se reemplaza cuando alguien pide una nueva captura.");
      }
      if (validarPremioMayor(datos.premio)) return falla("dato_invalido", "El número del premio mayor tiene 4 cifras y la serie 3.");
      const quien = sesion.sesion.persona.clave;
      const razon = bloqueoSorteo(participacion(est, s), quien, fuente === 1 ? "fuente1" : "fuente2");
      if (razon) {
        return falla(
          "separacion_funciones",
          razon === "aprobo_la_rifa" ? "No puedes capturar este sorteo: aprobaste esta rifa." : "Ya capturaste la otra fuente. Esta la captura otra persona.",
        );
      }
      const captura: CapturaFuente = { fuente, ...datos, quien, cuando: ahora };
      if (previa) s.anteriores.push({ ...previa, reemplazada: ahora });
      s.fuentes[fuente] = captura;
      delete s.pedido;
      s.recibido = ahora;
      if (s.fuentes[1] && s.fuentes[2] && ["en_venta", "ventas_cerradas"].includes(rifa.estado)) rifa.estado = "sorteo_por_confirmar";
      ctx.registrar({
        actor: P(quien), pantalla: "A6", rifa: id,
        accion: `${previa ? "Capturó de nuevo" : "Capturó"} la fuente ${fuente}: ${textoPremio(datos.premio)}`,
      });
      const aviso = coincidenFuentes(s) === false ? " Las fuentes no coinciden: nadie puede confirmar hasta que coincidan." : "";
      return exito(captura, `Fuente ${fuente} capturada.${aviso} Queda en la bitácora.`);
    },

    async confirmarResultado(token, id, opciones) {
      const sesion = ctx.exigir(token, "sorteos.confirmar");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s, rifa } = x;
      if (s.confirmacion) return falla("estado_invalido", "Este resultado ya se confirmó.");
      const quien = sesion.sesion.persona.clave;
      const razon = bloqueoSorteo(participacion(est, s), quien, "confirmar");
      if (razon) {
        const pueden = listaNombres(puedenConfirmar(est, s));
        return falla(
          "separacion_funciones",
          razon === "aprobo_la_rifa"
            ? `No puedes confirmar este sorteo: aprobaste esta rifa. Lo confirma ${pueden}.`
            : `No puedes confirmar este sorteo: capturaste una de las fuentes. Lo confirma ${pueden}.`,
        );
      }
      const coinc = coincidenFuentes(s);
      if (coinc === null) return falla("estado_invalido", "Faltan fuentes por capturar: se confirma con las dos.");
      if (!coinc) return falla("estado_invalido", "Bloqueado: las dos fuentes no coinciden.");
      if (!opciones.revisoEvidencias) return falla("motivo_requerido", "Marca la casilla: revisaste las dos evidencias.");
      const res = resultado(s, rifa);
      if (!res) return falla("estado_invalido", "No pudimos calcular el número ganador con ese premio mayor.");
      const cuando = ctx.ahora();
      s.confirmacion = { quien, cuando, premio: res.premio, numero: res.numero };
      rifa.estado = "sorteada";
      const c = comprador(ctx, s, res.numero);
      const b = s.boletos[res.numero];
      rifa.resultado = { premioMayor: res.premio, numero: res.numero, confirmado: cuando, confirmadoPor: quien, ...(b ? { ganadorId: b.usuario } : {}) };
      ctx.registrar({ actor: P(quien), accion: `Confirmó el resultado ${res.premio.numero}`, pantalla: "A6", rifa: id, detalle: `Serie ${res.premio.serie} · sorteo N.º ${s.fuentes[1]?.numeroSorteo ?? ""}` });
      if (!vendido(s, rifa, res.numero) && ctx.parametros.regla_ganador_no_vendido?.valor === "solicitar_reprogramacion") {
        pedirReprogramacion(ctx, s, rifa, quien, cuando);
        return exito(
          { numero: res.numero, confirmado: true },
          `Resultado confirmado. El ${boleto(res.numero, rifa.boletos)} no se vendió: la rifa queda próxima a reprogramar y pedimos la nueva fecha al operador. Queda en la bitácora.`,
        );
      }
      const ganador: BoletoGanador = {
        numero: res.numero, ...(c ? { comprador: c } : {}), ...(b ? { comprado: b.comprado, movimiento: b.movimiento, valor: b.valor } : {}), confirmado: true,
      };
      const a = nombreComprador(c);
      return exito(ganador, `Resultado confirmado. Avisamos a ${a ? `${a} y a los ${s.compradores} compradores` : `los ${s.compradores} compradores`}. Queda en la bitácora.`);
    },

    async pedirConfirmacion(token, id, a) {
      const sesion = ctx.exigir(token, "sorteos.ver");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      if (x.s.confirmacion) return falla("estado_invalido", "Este resultado ya se confirmó.");
      const quien = puedenConfirmar(est, x.s).find((c) => c === a);
      if (!quien) return falla("separacion_funciones", `${nombre(a as ClavePersona)} no puede confirmar este sorteo.`);
      ctx.registrar({ actor: P(sesion.sesion.persona.clave), accion: `Le pidió a ${nombre(quien)} que confirme el resultado`, pantalla: "A6", rifa: id });
      return exito(undefined, `Le avisamos a ${nombre(quien)}. Queda en la bitácora.`);
    },

    async pedirNuevaCaptura(token, id, fuente, nota) {
      const sesion = ctx.exigir(token, "sorteos.capturar");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s } = x;
      const previa = s.fuentes[fuente];
      if (!previa || s.confirmacion) return falla("estado_invalido", "No hay una captura de esa fuente por reemplazar.");
      const e = revisarNota(nota);
      if (e) return e;
      const quien = sesion.sesion.persona.clave;
      s.pedido = { quien, cuando: ctx.ahora(), fuente, nota: nota.trim() };
      ctx.registrar({ actor: P(quien), accion: `Pidió una nueva captura de la fuente ${fuente}`, pantalla: "A6", rifa: id, detalle: nota.trim() });
      return exito(undefined, `Le avisamos a ${nombre(previa.quien)}. Queda en la bitácora.`);
    },

    async enviarReportePrevio(token, id) {
      const sesion = ctx.exigir(token, "sorteos.capturar");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s, rifa } = x;
      if (s.reportePrevio) return falla("estado_invalido", "El reporte previo ya se envió.");
      const quien = sesion.sesion.persona.clave;
      if (est.aprobaciones.get(id)?.quien === quien) return falla("separacion_funciones", "No puedes enviar el reporte previo: aprobaste esta rifa.");
      const ahora = ctx.ahora();
      if (ms(ahora) < ms(cierreVentas(rifa))) return falla("estado_invalido", `Disponible desde el ${fechaHora(cierreVentas(rifa))}, cuando cierren las ventas.`);
      if (ms(ahora) > ms(reporteAntes(rifa))) return falla("estado_invalido", `El reporte previo se enviaba hasta las ${hora(reporteAntes(rifa))}.`);
      s.reportePrevio = { cuando: ahora, quien, acuse: ahora, archivo: { nombre: `reporte-previo-${id}.pdf`, peso: "90 KB" } };
      ctx.registrar({ actor: P(quien), accion: "Envió el reporte previo al operador", pantalla: "A6", rifa: id });
      return exito(undefined, "Reporte previo enviado. Queda en la bitácora.");
    },

    async pedirCorreccionResultado(token, id, motivo, fuentes) {
      const sesion = ctx.exigir(token, "sorteos.corregir");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s, rifa } = x;
      if (!s.confirmacion) return falla("estado_invalido", "Solo se corrige un resultado confirmado.");
      if (correccionAbierta(s)) return falla("estado_invalido", "Ya hay una corrección esperando la segunda aprobación.");
      const quien = sesion.sesion.persona.clave;
      const aprobo = est.aprobaciones.get(id)?.quien;
      if (aprobo === quien) return falla("separacion_funciones", "No puedes pedir una corrección: aprobaste esta rifa.");
      const e = revisarMotivo(motivo, MOTIVOS_CORRECCION);
      if (e) return e;
      const [n1, n2] = fuentes;
      if (validarPremioMayor(n1.premio) || validarPremioMayor(n2.premio)) {
        return falla("dato_invalido", "El número del premio mayor tiene 4 cifras y la serie 3.");
      }
      if (n1.quien === n2.quien) return falla("separacion_funciones", "Las dos nuevas fuentes las capturan personas distintas.");
      if (n1.quien === aprobo || n2.quien === aprobo) return falla("separacion_funciones", "Quien aprobó la rifa no captura fuentes de su sorteo.");
      if (n1.premio.numero !== n2.premio.numero || n1.premio.serie !== n2.premio.serie) {
        return falla("estado_invalido", "Las nuevas fuentes no coinciden: no se puede pedir la corrección.");
      }
      const g = numeroGanador(rifa.boletos, n1.premio);
      if (!g.ok) return falla("estado_invalido", "No pudimos calcular el número ganador con ese premio mayor.");
      if (n1.premio.numero === s.confirmacion.premio.numero && n1.premio.serie === s.confirmacion.premio.serie) {
        return falla("estado_invalido", "Las nuevas fuentes dan el mismo resultado confirmado.");
      }
      const ahora = ctx.ahora();
      const captura = (n: typeof n1, fuente: 1 | 2): CapturaFuente => ({
        fuente, tipo: n.tipo, premio: n.premio, numeroSorteo: n.numeroSorteo, fechaSorteo: n.fechaSorteo, quien: n.quien,
        cuando: n.cuando ?? ahora, evidencia: n.evidencia,
      });
      s.correccion = {
        doble: { accion: "corregir_resultado", motivo, primera: { quien, cuando: ahora } },
        fuentes: [captura(n1, 1), captura(n2, 2)],
        pausaEntregaDesde: ahora,
        antes: { premio: s.confirmacion.premio, numero: s.confirmacion.numero, confirmo: { quien: s.confirmacion.quien, cuando: s.confirmacion.cuando } },
      };
      s.recibido = ahora;
      ctx.registrar({ actor: P(quien), accion: "Pidió la corrección (aprobación 1 de 2)", pantalla: "A6", rifa: id, detalle: motivo.detalle });
      return exito(s.correccion.doble, "Pediste la corrección. La entrega queda en pausa y falta la segunda aprobación. Queda en la bitácora.");
    },

    async aprobarCorreccionResultado(token, id, opciones) {
      const sesion = ctx.exigir(token, "sorteos.corregir");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s, rifa } = x;
      const c = s.correccion;
      if (!c || !correccionAbierta(s)) return falla("estado_invalido", "No hay una corrección esperando la segunda aprobación.");
      const quien = sesion.sesion.persona.clave;
      const b = bloqueoCorreccion(est, s, quien);
      if (b) return falla(b.razon === "misma_persona" ? "misma_persona" : "separacion_funciones", b.texto);
      const e = revisarNota(opciones.nota);
      if (e) return e;
      if (!opciones.revisoEvidencias) return falla("motivo_requerido", "Marca la casilla: revisaste las dos nuevas evidencias.");
      const g = numeroGanador(rifa.boletos, c.fuentes[0].premio);
      if (!g.ok) return falla("estado_invalido", "No pudimos calcular el número ganador con ese premio mayor.");
      const cuando = ctx.ahora();
      c.doble.segunda = { quien, cuando };
      for (const n of [1, 2] as const) {
        const previa = s.fuentes[n];
        if (previa) s.anteriores.push({ ...previa, reemplazada: cuando });
      }
      s.fuentes = { 1: c.fuentes[0], 2: c.fuentes[1] };
      s.confirmacion = { quien, cuando, premio: c.fuentes[0].premio, numero: g.numero };
      const nuevo = s.boletos[g.numero];
      rifa.resultado = { premioMayor: c.fuentes[0].premio, numero: g.numero, confirmado: cuando, confirmadoPor: quien, ...(nuevo ? { ganadorId: nuevo.usuario } : {}) };
      ctx.registrar({
        actor: P(quien), pantalla: "A6", rifa: id,
        accion: `Dio la segunda aprobación: el resultado pasa de ${c.antes.premio.numero} a ${c.fuentes[0].premio.numero}`,
        detalle: opciones.nota.trim(),
      });
      const antes = nombreComprador(comprador(ctx, s, c.antes.numero));
      const despues = nombreComprador(comprador(ctx, s, g.numero));
      const avisos = [antes, despues].filter((v): v is string => !!v).map((v) => `a ${v}`).join(", ");
      return exito(c.doble, `Resultado corregido. Avisamos ${avisos ? `${avisos} y ` : ""}a los compradores. Queda en la bitácora.`);
    },

    async rechazarCorreccionResultado(token, id, motivo) {
      const sesion = ctx.exigir(token, "sorteos.corregir");
      if (!sesion.ok) return sesion;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese sorteo.");
      const { s } = x;
      const c = s.correccion;
      if (!c || !correccionAbierta(s)) return falla("estado_invalido", "No hay una corrección esperando la segunda aprobación.");
      const quien = sesion.sesion.persona.clave;
      const b = bloqueoCorreccion(est, s, quien);
      if (b) return falla(b.razon === "misma_persona" ? "misma_persona" : "separacion_funciones", b.texto);
      const e = revisarMotivo(motivo, MOTIVOS_RECHAZO_CORRECCION);
      if (e) return e;
      c.doble.rechazo = { quien, cuando: ctx.ahora(), motivo };
      ctx.registrar({ actor: P(quien), accion: "Rechazó la corrección del resultado", pantalla: "A6", rifa: id, detalle: motivo.detalle });
      return exito(c.doble, `Corrección rechazada. El resultado confirmado se mantiene y la entrega sale de la pausa. ${nombre(c.doble.primera.quien)} recibe tu motivo. Queda en la bitácora.`);
    },
  };
}

export function resumenSorteosTablero(ctx: Contexto, est: EstadoOperacion) {
  const filas = pendientesSorteos(ctx, est);
  const hoy = fechaDe(ctx.ahora());
  const vences = filas.map((f) => f.vence).filter((v): v is string => !!v);
  return {
    pendientes: filas.length,
    vencenHoy: vences.filter((v) => fechaDe(v) === hoy).length,
    vences,
    masAntiguo: filas.map((f) => f.recibido).sort((a, b) => ms(a) - ms(b))[0],
  };
}

export { cierreVentas, reporteAntes, confirmarAntes, coincidenFuentes };
