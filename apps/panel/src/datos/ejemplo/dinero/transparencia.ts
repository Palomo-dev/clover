/**
 * Transparencia del sorteo en el panel (diseno/sorteo, mesas TA3 y TA4; plan en
 * docs/coljuegos/PLAN-transparencia.md §1 y §4):
 * - TA3 · cola de sellado (`/sellado`): lotes de 5 minutos con árbol de Merkle sellados con
 *   **una sola ancla, OpenTimestamps** (decisión del usuario; el diseño dibuja dos).
 * - TA4 · autoridad, solo lectura: sorteos y pruebas, boletos sellados (§7.1.7 y §15.2.11) y
 *   transmisiones.
 *
 * Datos de ejemplo propios y coherentes con la historia (04/12/2026 10:42). Los dos sorteos con
 * número aleatorio usan RF-00154 y RF-00155 (libres en el rango del grupo; no se crean como `Rifa`
 * en `ctx.rifas`): el grupo 1 arma los suyos en A6 con otros ids (RF-00301, RF-00306, RF-00313).
 * Hay que unificarlos cuando exista el módulo del backend.
 */
import type { TablaCsv } from "../../archivos";
import type { ClavePersona, Fecha, FechaHora, IdRifa, IdUsuario, Motivo, Sesion } from "../../tipos/comun";
import type {
  ColaSellado, DetalleLote, DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision, FilaLote, FilaSelloFiscal,
  FilaSorteoFiscal, FilaTransmision, IntentoLote, PasoLote, RepositorioDinero, RifaSorteo, TablaTransparencia,
} from "../../tipos/dinero";
import { textoMotivo } from "../../tipos/dinero";
import { boleto as formatoBoleto } from "../../../locales/formato";
import { huellaDeEjemplo, type Contexto } from "../contexto";
import { COMPRADORES_RF00148, DATOS_COMPRADORES, INFO_RIFAS, RIFAS_FISCALIZACION, USUARIOS_DINERO } from "./datos";
import type { EstadoDinero } from "./estado";
import {
  bloqueoPorSesion, coincide, exigirMotivo, exito, falla, fechaDe, ms, NO_ENCONTRADO, numeroParametro, paginar, persona, registrar,
  resultadoDe, sumarHoras,
} from "./util";

type Metodos = Pick<RepositorioDinero,
  | "colaSellado" | "detalleLote" | "reintentarLote" | "marcarLoteRevision"
  | "fiscalSorteos" | "detalleSorteoFiscal" | "fiscalSellos" | "detalleSelloFiscal" | "fiscalTransmisiones" | "detalleTransmision">;

const h = (iso: string): FechaHora => `${iso.length === 16 ? iso + ":00" : iso}-05:00`;
const hex = (semilla: string) => huellaDeEjemplo(semilla);
/** Espera entre reintentos y aviso a las 24 horas (PLAN-transparencia §1.2). Pedido: volverlos parámetros. */
const ESPERA_MINUTOS = [10, 20, 30, 60];
const AVISO_HORAS = 24;
const MAX_INTENTOS = 6;
/** Rifas con número aleatorio del grupo 1 (PLAN.md §8), mientras no llenan `Rifa.tipoSorteo`. */
const ALEATORIAS_GRUPO1 = new Set<IdRifa>(["RF-00231", "RF-00232", "RF-00233", "RF-00234"]);

// ═════════════════════════════ TA3 · lotes ═════════════════════════════

interface LoteInterno {
  id: string;
  desde: FechaHora;
  hasta: FechaHora;
  boletos: number;
  rifas: number;
  estado: FilaLote["estado"];
  bloque?: number;
  sellado?: FechaHora;
  calendarios: { respondieron: number; total: number };
  enviado?: FechaHora;
  intentos: IntentoLote[];
  proximo?: FechaHora;
  error?: string;
  revision?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  boletosPorRifa?: { rifa: IdRifa; nombre: string; boletos: number; numeros: number[] }[];
}

function lotesIniciales(): LoteInterno[] {
  const lotes: LoteInterno[] = [];
  const sellado = (id: string, desde: string, hasta: string, boletos: number, rifas: number, bloque: number, sellado: string): LoteInterno => ({
    id, desde: h(desde), hasta: h(hasta), boletos, rifas, estado: "sellado", bloque, sellado: h(sellado),
    calendarios: { respondieron: 4, total: 4 }, enviado: h(hasta), intentos: [{ numero: 1, cuando: h(hasta), resultado: "Enviado a 4 calendarios · 4 de 4 respondieron", ok: true }],
  });
  // L-0917 a L-0937: del 20/11 al 30/11 (un lote cuando hay compras).
  for (let i = 0; i < 21; i++) {
    const dia = 20 + Math.floor(i / 2);
    const hora = i % 2 === 0 ? "11:10" : "19:40";
    const fin = i % 2 === 0 ? "11:15" : "19:45";
    lotes.push(sellado(`L-${String(917 + i).padStart(4, "0")}`, `2026-11-${dia}T${hora}`, `2026-11-${dia}T${fin}`, 180 + ((i * 97) % 640), 1 + (i % 4), 976_980 + i * 64, `2026-11-${dia}T${i % 2 === 0 ? "15:52" : "23:31"}`));
  }
  // L-0938: el lote del boleto 0427 de Laura (TA4b).
  lotes.push(sellado("L-0938", "2026-11-30T23:53", "2026-11-30T23:58", 1285, 3, 978_416, "2026-12-01T03:41"));
  lotes.push(sellado("L-0939", "2026-12-03T22:05", "2026-12-03T22:10", 214, 2, 978_997, "2026-12-04T01:58"));
  // Hoy, 04/12/2026: once lotes ya sellados que suman 3.412 boletos.
  const hoy = [402, 288, 315, 297, 352, 268, 331, 279, 306, 274, 300];
  hoy.forEach((n, i) => {
    const min = 6 * 60 + i * 20;
    const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    lotes.push(sellado(`L-${String(940 + i).padStart(4, "0")}`, `2026-12-04T${hh(min)}`, `2026-12-04T${hh(min + 5)}`, n, 2 + (i % 3), 979_012 + i, `2026-12-04T${hh(Math.min(min + 150, 10 * 60 + 30))}`));
  });
  // Los que están en camino y el que tiene falla.
  const esperando = (id: string, desde: string, hasta: string, boletos: number, rifas: number): LoteInterno => ({
    id, desde: h(desde), hasta: h(hasta), boletos, rifas, estado: "esperando_bloque", calendarios: { respondieron: 4, total: 4 },
    enviado: sumarHoras(h(hasta), 3 / 3600), intentos: [{ numero: 1, cuando: sumarHoras(h(hasta), 3 / 3600), resultado: "Enviado a 4 calendarios · 4 de 4 respondieron", ok: true }],
  });
  lotes.push(esperando("L-0951", "2026-12-04T09:45", "2026-12-04T09:50", 412, 3));
  lotes.push(esperando("L-0952", "2026-12-04T09:50", "2026-12-04T09:55", 388, 3));
  lotes.push({
    id: "L-0953", desde: h("2026-12-04T09:55"), hasta: h("2026-12-04T10:00"), boletos: 4, rifas: 2, estado: "falla",
    calendarios: { respondieron: 1, total: 4 },
    intentos: [
      { numero: 1, cuando: h("2026-12-04T10:00"), resultado: "Sin respuesta de los calendarios (tiempo de espera de 30 s)", ok: false },
      { numero: 2, cuando: h("2026-12-04T10:10"), resultado: "Sin respuesta de los calendarios (tiempo de espera de 30 s)", ok: false },
      { numero: 3, cuando: h("2026-12-04T10:30"), resultado: "Respondió 1 de 4 calendarios; se piden al menos 2", ok: false },
    ],
    proximo: h("2026-12-04T11:00"), error: "Sin respuesta suficiente de los calendarios de OpenTimestamps (1 de 4)",
    boletosPorRifa: [
      { rifa: "RF-00142", nombre: "Moto Yamaha MT-03 2027", boletos: 1000, numeros: [611, 612] },
      { rifa: "RF-00151", nombre: "iPhone 17 Pro", boletos: 100, numeros: [7, 52] },
    ],
  });
  lotes.push({
    id: "L-0954", desde: h("2026-12-04T10:35"), hasta: h("2026-12-04T10:40"), boletos: 486, rifas: 2, estado: "en_cola",
    calendarios: { respondieron: 0, total: 4 }, intentos: [],
  });
  return lotes;
}

// ═════════════════════════════ TA4 · sorteos con número aleatorio y transmisiones ═════════════════════════════

interface SorteoAleatorio {
  rifa: RifaSorteo;
  fecha: FechaHora;
  numero: string;
  /** Número aleatorio completo (la rifa usa las últimas 5 cifras). */
  aleatorio: string;
  resultado: "ganador_vendido" | "sin_vender";
  reprogramado: boolean;
  respuesta: FechaHora;
  vendidos: number;
  listaCerrada: FechaHora;
  ganadorVendido?: Fecha;
  avisado?: FechaHora;
  nuevaFecha?: FechaHora;
  acta: ClavePersona[];
  transmision: Omit<DetalleTransmision, "rifa" | "horaAutorizada">;
}

const SORTEOS_ALEATORIOS: SorteoAleatorio[] = [
  {
    rifa: { id: "RF-00155", nombre: "Moto Honda CB 190R", rifador: "Motos del Valle S.A.S.", boletos: 100_000, autorizacion: "Res. 0000 de 2026" },
    fecha: h("2026-11-24T18:00"), numero: "04471", aleatorio: "84 213 904 471", resultado: "ganador_vendido", reprogramado: false,
    respuesta: h("2026-11-24T18:01:12"), vendidos: 68_215, listaCerrada: h("2026-11-24T17:45"), ganadorVendido: "2026-11-19", acta: ["agomez", "vortiz"],
    transmision: {
      alAire: { desde: h("2026-11-24T17:55"), hasta: h("2026-11-24T18:11") }, unicos: 2_341, fallas: { cantidad: 0 },
      grabacion: { duracion: "00:16:20", huella: hex("grabacion|RF-00155") }, destinos: ["Página pública", "app", "YouTube", "Facebook"],
      pico: 1_902, dispositivos: [{ nombre: "Android", porcentaje: 61 }, { nombre: "iPhone", porcentaje: 24 }, { nombre: "PC", porcentaje: 15 }],
      ubicaciones: [{ nombre: "Valle", porcentaje: 44 }, { nombre: "Antioquia", porcentaje: 17 }, { nombre: "Bogotá", porcentaje: 14 }],
      fallasLista: [], nota: "Las cifras de YouTube y Facebook son las que cada red entrega y no traen dispositivo ni ubicación por espectador.",
    },
  },
  {
    rifa: { id: "RF-00154", nombre: "Kia Picanto 2027", rifador: "Autos del Eje S.A.S.", boletos: 100_000, autorizacion: "Res. 0000 de 2026" },
    fecha: h("2026-11-26T19:00"), numero: "86203", aleatorio: "51 773 186 203", resultado: "sin_vender", reprogramado: true,
    respuesta: h("2026-11-26T19:01:29"), vendidos: 71_904, listaCerrada: h("2026-11-26T18:45"), avisado: h("2026-11-26T19:20"), nuevaFecha: h("2026-12-10T19:00"), acta: ["jtorres", "vortiz"],
    transmision: {
      alAire: { desde: h("2026-11-26T18:55"), hasta: h("2026-11-26T19:12") }, unicos: 9_870, fallas: { cantidad: 1, segundos: 5 },
      grabacion: { duracion: "00:17:02", huella: hex("grabacion|RF-00154") }, destinos: ["Página pública", "app", "YouTube", "Facebook"],
      pico: 4_981, dispositivos: [{ nombre: "Android", porcentaje: 58 }, { nombre: "iPhone", porcentaje: 27 }, { nombre: "PC", porcentaje: 13 }],
      ubicaciones: [{ nombre: "Valle", porcentaje: 41 }, { nombre: "Antioquia", porcentaje: 19 }, { nombre: "Bogotá", porcentaje: 16 }],
      fallasLista: [{ cuando: h("2026-11-26T19:01:02"), texto: "se cayó la señal principal · la señal de respaldo entró sola" }],
      nota: "Las cifras de YouTube y Facebook son las que cada red entrega y no traen dispositivo ni ubicación por espectador.",
    },
  },
];

// ═════════════════════════════ Implementación ═════════════════════════════

export function crearTransparencia(ctx: Contexto, est: EstadoDinero): Metodos & {
  exportarFilas(reporte: "sorteos" | "sellos" | "transmisiones", desde: string, hasta: string): TablaCsv;
} {
  void est;
  const lotes = new Map(lotesIniciales().map((l) => [l.id, l]));
  const reg = (n: Parameters<typeof registrar>[2]) => registrar(ctx, est.extras, n);
  const hoy = () => fechaDe(ctx.ahora());
  const espera = () => {
    const v = ctx.parametros.sellado_espera_minutos?.valor;
    return Array.isArray(v) ? v.map(Number) : ESPERA_MINUTOS;
  };
  const avisoHoras = () => numeroParametro(ctx.parametros, "sellado_aviso_horas") ?? AVISO_HORAS;

  function fila(l: LoteInterno): FilaLote {
    const f: FilaLote = {
      id: l.id, desde: l.desde, hasta: l.hasta, boletos: l.boletos, rifas: l.rifas, estado: l.estado, ancla: "opentimestamps",
      intentos: l.intentos.length, maxIntentos: MAX_INTENTOS,
    };
    if (l.bloque) f.bloque = l.bloque;
    if (l.proximo) f.proximo = l.proximo;
    if (l.error) f.error = l.error;
    if (l.revision) f.enRevision = true;
    return f;
  }

  function pasos(l: LoteInterno): PasoLote[] {
    const p: PasoLote[] = [{ texto: "Huellas calculadas y agrupadas", cuando: sumarHoras(l.hasta, 2 / 3600), hecho: true }];
    if (l.estado === "en_cola") {
      p.push({ texto: "Enviando a los calendarios de OpenTimestamps", hecho: false });
      p.push({ texto: "Esperando el bloque de Bitcoin", hecho: false });
      return p;
    }
    if (l.estado === "falla") {
      p.push({ texto: "Enviado a los calendarios de OpenTimestamps", detalle: `${l.calendarios.respondieron} de ${l.calendarios.total} respondieron`, hecho: false });
      p.push({ texto: "Esperando el bloque de Bitcoin", hecho: false });
      return p;
    }
    p.push({ texto: "Enviado a los calendarios de OpenTimestamps", ...(l.enviado ? { cuando: l.enviado } : {}), detalle: `${l.calendarios.respondieron} de ${l.calendarios.total} respondieron`, hecho: true });
    if (l.estado === "sellado") {
      p.push({ texto: "Bloque de Bitcoin confirmado · prueba .ots completa", ...(l.sellado ? { cuando: l.sellado } : {}), detalle: `bloque ${l.bloque ?? ""}`, hecho: true });
    } else {
      p.push({ texto: "Esperando el bloque de Bitcoin", detalle: "Se completa la prueba (.ots) cada 30 minutos.", hecho: false });
    }
    return p;
  }

  /** Próxima revisión de la prueba .ots: cada 30 minutos en punto (y media). */
  function proximaRevision(): FechaHora {
    const t = new Date(ctx.ahora()).getTime();
    const media = 30 * 60_000;
    return new Date(Math.ceil((t + 1) / media) * media - 5 * 3600_000).toISOString().slice(0, 19) + "-05:00";
  }

  function detalle(l: LoteInterno, s: Sesion): DetalleLote {
    const sinPermiso = bloqueoPorSesion(s, "sellado.reintentar");
    const d: DetalleLote = {
      ...fila(l), raiz: hex(`raiz|${l.id}`), pasos: pasos(l), calendarios: { ...l.calendarios }, comprobados: { boletos: l.boletos, validos: l.boletos },
      listaIntentos: l.intentos.map((x) => ({ ...x })), esperaMinutos: espera(), avisoHoras: avisoHoras(),
      boletosPorRifa: (l.boletosPorRifa ?? []).map((b) => ({ rifa: { id: b.rifa, nombre: b.nombre, boletos: b.boletos }, numeros: [...b.numeros] })),
      acciones: {
        reintentar: sinPermiso ?? (l.estado === "falla" ? true : { razon: "estado" }),
        marcarRevision: sinPermiso ?? (l.estado !== "sellado" && !l.revision ? true : { razon: "estado" }),
      },
    };
    if (l.estado === "esperando_bloque") d.proximaRevision = proximaRevision();
    if (l.revision) d.revision = l.revision;
    return d;
  }

  // ── TA4 ──

  const rifaDe = (id: IdRifa): RifaSorteo | undefined => {
    const a = SORTEOS_ALEATORIOS.find((x) => x.rifa.id === id);
    if (a) return a.rifa;
    const r = ctx.rifas.get(id);
    if (!r) return undefined;
    const x: RifaSorteo = { id: r.id, nombre: r.nombre, rifador: r.rifador, boletos: r.boletos };
    if (r.autorizacion) x.autorizacion = r.autorizacion;
    return x;
  };

  function sorteos(): FilaSorteoFiscal[] {
    const aleatorios: FilaSorteoFiscal[] = SORTEOS_ALEATORIOS.map((s) => ({
      rifa: s.rifa, tipo: "aleatorio", fecha: s.fecha, numero: s.numero, transaccion: hex(`tx|${s.rifa.id}`).slice(0, 64).replace(/^/, "0x"),
      resultado: s.resultado, reprogramado: s.reprogramado, ...(s.nuevaFecha ? { nuevaFecha: s.nuevaFecha } : {}),
    }));
    const loterias: FilaSorteoFiscal[] = RIFAS_FISCALIZACION
      .map((id) => ctx.rifas.get(id))
      .filter((r): r is NonNullable<typeof r> => !!r && ms(r.sorteo) <= ms(ctx.ahora()))
      .map((r) => {
        const res = resultadoDe(ctx, r.id);
        const f: FilaSorteoFiscal = {
          rifa: rifaDe(r.id) ?? { id: r.id, nombre: r.nombre, rifador: r.rifador, boletos: r.boletos }, tipo: "loteria", fecha: r.sorteo,
          resultado: res ? (res.ganadorId ? "ganador_vendido" : "sin_vender") : "por_confirmar", reprogramado: false,
        };
        if (res) {
          f.numero = res.numero;
          f.premioMayor = res.premioMayor;
        }
        return f;
      });
    // Las rifas con número aleatorio del grupo 1 (A6/TA1: RF-00231 a RF-00234), en solo lectura y con su momento.
    const propias = new Set(SORTEOS_ALEATORIOS.map((x) => x.rifa.id));
    const delGrupo1: FilaSorteoFiscal[] = [...ctx.rifas.values()]
      .filter((r) => (r.tipoSorteo === "aleatorio" || ALEATORIAS_GRUPO1.has(r.id)) && !propias.has(r.id))
      .map((r) => {
        const res = r.resultado;
        const f: FilaSorteoFiscal = {
          rifa: rifaDe(r.id) ?? { id: r.id, nombre: r.nombre, rifador: r.rifador, boletos: r.boletos }, tipo: "aleatorio", fecha: r.sorteo,
          resultado: res ? (res.ganadorId ? "ganador_vendido" : "sin_vender") : "por_confirmar", reprogramado: false,
          momento: res ? "Resultado recibido" : ms(r.sorteo) > ms(ctx.ahora()) ? "Programado" : "En curso",
        };
        if (res) f.numero = res.numero;
        return f;
      });
    return [...aleatorios, ...delGrupo1, ...loterias].sort((a, b) => ms(b.fecha) - ms(a.fecha));
  }

  /** Números vendidos de una rifa, deterministas e incluyendo los que nombra la historia. */
  function vendidosDe(id: IdRifa): number[] {
    const r = ctx.rifas.get(id);
    if (!r) return [];
    if (r.vendidos >= r.boletos) return Array.from({ length: r.boletos }, (_, i) => i);
    const fijos: Record<string, number[]> = {
      "RF-00142": [427, 428, 512, 611, 612, 815, 816, 817, 818, 819], "RF-00151": [7, 52, 71, 92], "RF-00148": COMPRADORES_RF00148.map((c) => c.boleto),
    };
    const set = new Set((fijos[id] ?? []).filter((n) => n < r.boletos));
    let x = Number.parseInt(hex(`vendidos|${id}`).slice(0, 8), 16);
    while (set.size < r.vendidos) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      set.add(x % r.boletos);
    }
    return [...set].sort((a, b) => a - b).slice(0, r.vendidos);
  }

  const DEMORADOS: Record<string, number[]> = { "RF-00142": [611, 612], "RF-00151": [7, 52] };

  function sellos(): (FilaSelloFiscal & { titular: string })[] {
    const salida: (FilaSelloFiscal & { titular: string })[] = [];
    const antiguos = [...lotes.values()].filter((l) => l.estado === "sellado" && l.id < "L-0938");
    RIFAS_FISCALIZACION.forEach((id, i) => {
      const r = ctx.rifas.get(id);
      if (!r) return;
      const numeros = vendidosDe(id);
      // Los últimos 13 boletos de RF-00142 van en lotes que esperan el bloque.
      const pendientes = id === "RF-00142" ? new Set(numeros.filter((n) => !(DEMORADOS[id] ?? []).includes(n) && n !== 427 && n !== 428).slice(-13)) : new Set<number>();
      for (const n of numeros) {
        const demorado = (DEMORADOS[id] ?? []).includes(n);
        const pendiente = pendientes.has(n);
        const lote = demorado ? lotes.get("L-0953") : pendiente ? lotes.get(n % 2 ? "L-0951" : "L-0952") : id === "RF-00142" ? lotes.get("L-0938") : antiguos[i % Math.max(1, antiguos.length)];
        const f: FilaSelloFiscal & { titular: string } = {
          boleto: n, rifa: { id: r.id, nombre: r.nombre, boletos: r.boletos }, huella: hex(`boleto|${r.id}|${n}`),
          estado: demorado ? "demorado" : pendiente || lote?.estado !== "sellado" ? "pendiente" : "confirmado",
          lote: lote?.id ?? "", titular: titularDe(r.id, n),
        };
        if (f.estado === "confirmado" && lote?.bloque) {
          f.bloque = lote.bloque;
          if (lote.hasta) f.sellado = lote.hasta;
        }
        salida.push(f);
      }
    });
    return salida;
  }

  function titularDe(rifa: IdRifa, n: number): string {
    const conocido: Record<string, IdUsuario> = { "RF-00142|427": "US-100214", "RF-00142|815": "US-100877", "RF-00142|816": "US-100877", "RF-00142|817": "US-100877", "RF-00142|818": "US-104512", "RF-00142|819": "US-104512", "RF-00142|512": "US-100318", "RF-00151|71": "US-100631", "RF-00151|92": "US-100745" };
    const ganador = ctx.rifas.get(rifa)?.resultado;
    const id = conocido[`${rifa}|${n}`] ?? (ganador && Number(ganador.numero) === n ? ganador.ganadorId : undefined) ?? USUARIOS_DINERO[(n * 7 + rifa.length) % USUARIOS_DINERO.length]?.id;
    const d = id ? DATOS_COMPRADORES[id] : undefined;
    return d ? `${d.primerNombre} ${d.primerApellido.charAt(0)}.` : "Comprador";
  }

  function registroDe(f: FilaSelloFiscal): DetalleSelloFiscal["registro"] {
    const lote = lotes.get(f.lote);
    const reg: DetalleSelloFiscal["registro"] = {
      idBlockchain: "Bitcoin (OpenTimestamps)", registroAnchor: f.lote,
      estadoAnchor: f.estado === "confirmado" ? "confirmado" : f.estado === "demorado" ? "fallido" : "pendiente",
      hashPdf: hex(`pdf|${f.rifa.id}|${f.boleto}`), firma: f.huella, rutaPdf: `boletos/${f.rifa.id}/${formatoBoleto(f.boleto, f.rifa.boletos)}.pdf`,
    };
    if (f.sellado) reg.fechaFirmaBlockchain = f.sellado;
    if (f.bloque) reg.alturaBlock = f.bloque;
    if (lote && f.estado === "confirmado") {
      reg.idAnchor = hex(`raiz|${lote.id}`);
      reg.rutaOts = `sellos/${lote.id}.ots`;
      reg.hashOts = hex(`ots|${lote.id}`);
    }
    return reg;
  }

  const fechaEnRango = (f: FechaHora, desde: string, hasta: string) => fechaDe(f) >= desde && fechaDe(f) <= hasta;

  return {
    // ── TA3 ──

    async colaSellado(token, f) {
      const s = ctx.exigir(token, "sellado.ver", false);
      if (!s.ok) return s;
      const pestana = f.pestana ?? "lotes";
      const todos = [...lotes.values()];
      const filas = todos
        .filter((l) => (pestana === "falla" ? l.estado === "falla" : pestana === "sellados" ? l.estado === "sellado" : true))
        .filter((l) => coincide(`${l.id} ${(l.boletosPorRifa ?? []).map((b) => `${b.rifa} ${b.nombre}`).join(" ")}`, f.busqueda))
        .sort((a, b) => b.id.localeCompare(a.id))
        .map(fila);
      const deHoy = todos.filter((l) => fechaDe(l.desde) === hoy());
      const resumen: ColaSellado["resumen"] = {
        hoySellados: deHoy.filter((l) => l.estado === "sellado").reduce((t, l) => t + l.boletos, 0),
        enCamino: todos.filter((l) => l.estado !== "sellado").reduce((t, l) => t + l.boletos, 0),
        conFalla: todos.filter((l) => l.estado === "falla").reduce((t, l) => t + l.boletos, 0),
        pestanas: { lotes: todos.length, falla: todos.filter((l) => l.estado === "falla").length, sellados: null },
      };
      return exito<ColaSellado>({ resumen, ancla: "opentimestamps", filas: paginar(filas, f.pagina, f.porPagina) });
    },

    async detalleLote(token, id) {
      const s = ctx.exigir(token, "sellado.ver", false);
      if (!s.ok) return s;
      const l = lotes.get(id);
      if (!l) return NO_ENCONTRADO("el lote");
      return exito(detalle(l, s.sesion));
    },

    async reintentarLote(token, id) {
      const s = ctx.exigir(token, "sellado.reintentar");
      if (!s.ok) return s;
      const l = lotes.get(id);
      if (!l) return NO_ENCONTRADO("el lote");
      if (l.estado !== "falla") return falla("estado_invalido", "Solo se reintenta un lote con falla.");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Reintentó el sellado de un lote", pantalla: "TA3",
        detalle: `${l.id} · ${l.boletos} boletos · intento ${l.intentos.length + 1} de ${MAX_INTENTOS} · OpenTimestamps`,
        extra: { area: "Sellado", tipo: "otro", objetos: [l.id], historial: { "*": "Reintentó el sellado" } },
      });
      // Simulado en ensayo: los calendarios responden y el lote pasa a esperar el bloque de Bitcoin.
      l.intentos.push({ numero: l.intentos.length + 1, cuando: r.cuando, resultado: "Enviado a 4 calendarios · 4 de 4 respondieron", ok: true, quien: s.sesion.persona.clave });
      l.calendarios = { respondieron: 4, total: 4 };
      l.estado = "esperando_bloque";
      l.enviado = r.cuando;
      delete l.proximo;
      delete l.error;
      return exito(fila(l), "Lote reenviado a OpenTimestamps. Queda en la bitácora.");
    },

    async marcarLoteRevision(token, id, motivo) {
      const s = ctx.exigir(token, "sellado.reintentar");
      if (!s.ok) return s;
      const l = lotes.get(id);
      if (!l) return NO_ENCONTRADO("el lote");
      const m = exigirMotivo(motivo, "revision_lote");
      if (m) return m;
      if (l.estado === "sellado" || l.revision) return falla("estado_invalido", "Este lote no se puede marcar para revisión.");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Marcó un lote de sellado para revisión", pantalla: "TA3",
        detalle: `${l.id} · ${l.boletos} boletos`, extra: { area: "Sellado", tipo: "otro", motivo: `${textoMotivo(motivo.codigo)} · ${motivo.detalle.trim()}`, objetos: [l.id] },
      });
      l.revision = { quien: s.sesion.persona.clave, cuando: r.cuando, motivo: { ...motivo } };
      return exito(fila(l), "Lote marcado para revisión. Queda en la bitácora.");
    },

    // ── TA4 ──

    async fiscalSorteos(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const todos = sorteos();
      const pestana = f.pestana ?? "aleatorio";
      const filas = todos
        .filter((x) => (pestana === "reprogramados" ? x.reprogramado : x.tipo === pestana))
        .filter((x) => coincide(`${x.rifa.id} ${x.rifa.nombre} ${x.numero ?? ""}`, f.busqueda));
      return exito<TablaTransparencia<FilaSorteoFiscal>>({
        resumen: { periodo: "Noviembre de 2026", aleatorio: todos.filter((x) => x.tipo === "aleatorio").length, loteria: todos.filter((x) => x.tipo === "loteria").length, reprogramados: todos.filter((x) => x.reprogramado).length },
        filas: paginar(filas, f.pagina, f.porPagina),
      });
    },

    async detalleSorteoFiscal(token, rifa) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const f = sorteos().find((x) => x.rifa.id === rifa);
      if (!f) return NO_ENCONTRADO("el sorteo");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Comprobó un sorteo contra la cadena de bloques", pantalla: "A12", rifa,
        detalle: `${rifa} · ${f.tipo === "aleatorio" ? "número aleatorio" : "lotería"}`, extra: { tipo: "consulta", objetos: ["fiscal"] },
      });
      const a = SORTEOS_ALEATORIOS.find((x) => x.rifa.id === rifa);
      if (a) {
        const d: DetalleSorteoFiscal = {
          ...f, comprobacion: { cuando: r.cuando, coincide: true, texto: "El número, la hora y el contrato coinciden con lo publicado." },
          fechaHora: a.respuesta, numeroCompleto: `…${a.aleatorio.replace(/\s/g, "").slice(-8, -5)} ${a.numero}`, horaAutorizada: a.fecha, solicitud: a.fecha,
          vendidos: { cantidad: a.vendidos, huella: hex(`vendidos-lista|${rifa}`) }, contrato: `0x${hex(`contrato|GNA`).slice(0, 40)}`,
          auditoria: "10/2026 · sin fallas graves", acta: { firmadaPor: [...a.acta], fecha: sumarHoras(a.fecha, 0.5) }, listaCerrada: a.listaCerrada,
          ...(a.ganadorVendido ? { ganadorVendido: a.ganadorVendido } : {}), ...(a.avisado ? { avisado: a.avisado } : {}),
          enlaces: [
            { texto: "Explorador de bloques", ruta: "" },
            { texto: "Grabación", ruta: "" },
            { texto: "Acta e informe", ruta: `/fiscalizacion/exportar?reporte=sorteos&formato=pdf&desde=${fechaDe(a.fecha)}&hasta=${fechaDe(a.fecha)}` },
          ],
        };
        return exito(d, "Queda en la bitácora como consulta.");
      }
      const x = ctx.rifas.get(rifa);
      const res = resultadoDe(ctx, rifa);
      const aleatoria = x?.tipoSorteo === "aleatorio";
      const d: DetalleSorteoFiscal = {
        ...f, horaAutorizada: x?.sorteo ?? f.fecha,
        comprobacion: {
          cuando: r.cuando, coincide: !!res,
          texto: !res ? "El sorteo todavía no está confirmado." : aleatoria ? "El número coincide con el recibido del generador." : "El premio mayor coincide con la publicación oficial de la lotería y la segunda fuente.",
        },
        vendidos: { cantidad: x?.vendidos ?? 0, huella: hex(`vendidos-lista|${rifa}`) },
        acta: { firmadaPor: res ? [res.confirmadoPor] : [], ...(res ? { fecha: res.confirmado } : {}) },
        enlaces: res ? [{ texto: "Acta del resultado", ruta: `/fiscalizacion/comprobante?rifa=${rifa}&tipo=acta_resultado` }] : [],
      };
      if (res) d.fechaHora = res.confirmado;
      if (x && !aleatoria) d.loteria = x.loteria;
      const seg = INFO_RIFAS[rifa]?.segundaFuente;
      if (seg) d.segundaFuente = seg;
      if (res) d.fuentes = `Publicación oficial y segunda fuente${seg ? ` registrada el ${seg.slice(8, 10)}/${seg.slice(5, 7)}/${seg.slice(0, 4)} ${seg.slice(11, 16)}` : ""}`;
      return exito(d, "Queda en la bitácora como consulta.");
    },

    async fiscalSellos(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const todos = sellos();
      const filas = todos
        .filter((x) => coincide(`${x.rifa.id} ${x.rifa.nombre} ${formatoBoleto(x.boleto, x.rifa.boletos)} ${x.huella.slice(0, 8)} ${x.lote}`, f.busqueda))
        .map(({ titular: _t, ...x }) => {
          void _t;
          return x;
        });
      return exito<TablaTransparencia<FilaSelloFiscal>>({
        resumen: { boletos: todos.length, sellados: todos.filter((x) => x.estado === "confirmado").length, enCamino: todos.filter((x) => x.estado !== "confirmado").length },
        filas: paginar(filas, f.pagina, f.porPagina),
      });
    },

    async detalleSelloFiscal(token, rifa, n) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const f = sellos().find((x) => x.rifa.id === rifa && x.boleto === n);
      if (!f) return NO_ENCONTRADO("el boleto");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Comprobó el sello de un boleto", pantalla: "A12", rifa,
        detalle: `${rifa} · N.º ${formatoBoleto(n, f.rifa.boletos)} · ${f.estado}`, extra: { tipo: "consulta", objetos: ["fiscal"] },
      });
      const { titular, ...fila } = f;
      return exito<DetalleSelloFiscal>({ ...fila, titular, coincide: true, comprobado: r.cuando, registro: registroDe(f) }, "Queda en la bitácora como consulta.");
    },

    async fiscalTransmisiones(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const filas: FilaTransmision[] = SORTEOS_ALEATORIOS
        .filter((a) => coincide(`${a.rifa.id} ${a.rifa.nombre}`, f.busqueda))
        .sort((a, b) => ms(b.fecha) - ms(a.fecha))
        .map((a) => ({ rifa: a.rifa, horaAutorizada: a.fecha, alAire: { ...a.transmision.alAire }, unicos: a.transmision.unicos, fallas: { ...a.transmision.fallas } }));
      return exito<TablaTransparencia<FilaTransmision>>({ resumen: { periodo: "Noviembre de 2026" }, filas: paginar(filas, f.pagina, f.porPagina) });
    },

    async detalleTransmision(token, rifa) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const a = SORTEOS_ALEATORIOS.find((x) => x.rifa.id === rifa);
      if (!a) return NO_ENCONTRADO("la transmisión");
      return exito<DetalleTransmision>({ rifa: a.rifa, horaAutorizada: a.fecha, ...structuredClone(a.transmision) });
    },

    exportarFilas(reporte, desde, hasta) {
      if (reporte === "sorteos") {
        return {
          claves: ["codigo", "nombre", "tipo", "fecha_sorteo", "ganador", "premio_mayor", "transaccion", "resultado"],
          filas: sorteos().filter((x) => fechaEnRango(x.fecha, desde, hasta)).map((x) => [
            x.rifa.id, x.rifa.nombre, x.tipo, x.fecha, x.numero, x.premioMayor, x.transaccion, x.resultado,
          ]),
        };
      }
      if (reporte === "transmisiones") {
        return {
          claves: ["codigo", "nombre", "autorizada", "inicio", "fin", "personas", "cortes", "segundos_cortados"],
          filas: SORTEOS_ALEATORIOS.filter((a) => fechaEnRango(a.fecha, desde, hasta)).map((a) => [
            a.rifa.id, a.rifa.nombre, a.fecha, a.transmision.alAire.desde, a.transmision.alAire.hasta,
            a.transmision.unicos, a.transmision.fallas.cantidad, a.transmision.fallas.segundos ?? 0,
          ]),
        };
      }
      // §15.2.11: todos los campos de la tabla «boletos en blockchain».
      return {
        claves: ["rifa", "boleto", "hash_boleto", "id_blockchain", "fecha_firma_blockchain", "registro_anchor", "id_anchor", "estado_anchor", "ruta_pdf", "hash_pdf", "altura_block", "ruta_ots", "hash_ots", "firma"],
        filas: sellos().map((f) => {
          const r = registroDe(f);
          return [f.rifa.id, formatoBoleto(f.boleto, f.rifa.boletos), f.huella, r.idBlockchain, r.fechaFirmaBlockchain, r.registroAnchor, r.idAnchor, r.estadoAnchor, r.rutaPdf, r.hashPdf, r.alturaBlock, r.rutaOts, r.hashOts, r.firma];
        }),
      };
    },
  };
}
