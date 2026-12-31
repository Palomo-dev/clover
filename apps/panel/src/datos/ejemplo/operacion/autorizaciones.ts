/**
 * A5 · Autorizaciones. 9 trámites pendientes: 2 respuestas por registrar, 3 por
 * radicar y 4 esperando respuesta (las 7 filas del diseño + RF-00312 y RF-00313).
 * El modo sale de la lotería (Medellín Propio; Manizales, Bogotá y Boyacá Aliado);
 * en el entorno de ensayo todo es Simulado.
 */
import type { Aprobacion, ClavePersona, IdRadicado, IdRifa, ModoOperador, Rifa } from "../../tipos/comun";
import type {
  DetalleTramite, DocumentoTramite, FilaTramite, PasoLineaTiempo, PasoTramite, PestanaAutorizaciones, Radicado,
  RepositorioOperacion,
} from "../../tipos/operacion";
import {
  CONVENIO_ALIADO, DIAS_DE_RESPUESTA, DIAS_PARA_RADICAR, MODO_POR_LOTERIA, MOTIVOS_DESISTIR, MOTIVOS_NEGACION,
  MOTIVOS_OBSERVACIONES,
} from "../../tipos/operacion";
import { fecha, fechaHora, hora, pesos } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import type { EstadoOperacion, Revision, Tramite } from "./estado";
import { actoDeSemilla, calendarioVenta, diasMinimos, plazoMinimo } from "./coljuegos";
import {
  ASISTENTE, P, SISTEMA, alas, coincide, diasHabilesEntre, ev, exito, falla, fechaDe, historial, ms, nombre, paginar,
  porcentajeDe, revisarMotivo, sumarDiasHabiles, textoOpcion, type Semilla,
} from "./utiles";

const T = (f: string, h: string) => `${f}T${h}:00-05:00`;
const RES = "Res. 0000 de 2026";

const NOMBRE_DOC: Record<DocumentoTramite["codigo"], string> = {
  solicitud: "Solicitud de autorización (la genera Clover)",
  reglamento: "Reglamento y plan de premios",
  factura: "Factura del premio",
  poliza: "Póliza N.º",
  derechos: "Comprobante de derechos 14 %",
  certificado: "Certificado de existencia y representación de",
};
export { NOMBRE_DOC };

function documentos(
  rifa: Rifa,
  ref: { factura?: string; poliza?: string; movimiento?: string; derechos?: number },
): DocumentoTramite[] {
  const n = Number(rifa.id.slice(3));
  const lista: DocumentoTramite[] = [
    { codigo: "solicitud", listo: true },
    { codigo: "reglamento", listo: true },
    { codigo: "factura", referencia: ref.factura ?? `FE-${40_000 + n * 7}`, listo: true },
    { codigo: "poliza", referencia: ref.poliza ?? `21-45-10${2_000_000 + n * 113}`, listo: true },
    {
      codigo: "derechos", referencia: ref.movimiento ?? `MV-${103_500 + n}`,
      valor: ref.derechos ?? Math.round(rifa.boletos * rifa.precio * 0.14), listo: true,
    },
  ];
  if (rifa.rifador.includes("S.A.S.")) lista.push({ codigo: "certificado", referencia: rifa.rifador, listo: true });
  return lista;
}

const venceRespuesta = (fecha: string) => alas(sumarDiasHabiles(fechaDe(fecha), DIAS_DE_RESPUESTA), "18:00");

function radicado(
  numero: IdRadicado, fecha: string, quien: ClavePersona, ante: Radicado["ante"], extra: Partial<Radicado> = {},
): Radicado {
  return {
    numero, fecha, quien, ante, simulado: ante === "simulado", venceRespuesta: venceRespuesta(fecha),
    ...(ante === "operador_aliado" ? { convenio: CONVENIO_ALIADO } : {}),
    ...(ante === "autoridad" ? { comprobante: { nombre: `radicacion-${numero}.pdf`, peso: "96 KB" } } : {}),
    ...extra,
  };
}

/** Trámites sembrados (la aprobación sale de `est.aprobaciones`). */
export function tramitesSemilla(rifas: Map<IdRifa, Rifa>, aprobaciones: Map<IdRifa, Aprobacion>): Tramite[] {
  const base = (id: IdRifa, paso: PasoTramite, orden: number, ref: Parameters<typeof documentos>[1] = {}): Tramite => {
    const rifa = rifas.get(id);
    const aprobacion = aprobaciones.get(id);
    if (!rifa || !aprobacion) throw new Error(`Falta la rifa o la aprobación de ${id} para A5`);
    return { id, aprobacion, paso, orden, documentos: documentos(rifa, ref) };
  };
  return [
    {
      ...base("RF-00167", "respuesta_por_registrar", 0, { factura: "FE-41077", poliza: "21-45-101873320", movimiento: "MV-103402", derechos: 700_000 }),
      responsable: "agomez",
      radicado: radicado("RAD-2026-00429", T("2026-11-24", "09:30"), "agomez", "operador_aliado", { recibido: T("2026-11-24", "09:34") }),
      respuesta: {
        tipo: "autorizada", cuando: T("2026-12-04", "08:05"), diasHabiles: 8, numero: RES, fechaResolucion: "2026-12-03",
        vigenteHasta: "2027-01-23", documento: { nombre: "respuesta-RAD-2026-00429.pdf", peso: "180 KB" }, simulada: false,
      },
      sugerencia: {
        accion: "Leí la respuesta del operador",
        motivo: "El documento dice Autorizada, número Res. 0000 de 2026, del 03/12/2026, vigente hasta el 23/01/2027. Revisa que coincida antes de registrar.",
        confianza: 94,
      },
    },
    {
      ...base("RF-00161", "observaciones_por_registrar", 1),
      responsable: "agomez",
      radicado: radicado("RAD-2026-00436", T("2026-11-27", "10:30"), "jtorres", "autoridad"),
      respuesta: {
        tipo: "con_observaciones", cuando: T("2026-12-04", "07:40"), diasHabiles: 5,
        observacion: "La póliza debe cubrir hasta 30 días después del sorteo (21/02/2027). La actual vence el 31/01/2027.",
        documento: { nombre: "respuesta-RAD-2026-00436.pdf", peso: "164 KB" }, simulada: false,
      },
      sugerencia: {
        accion: "Leí la respuesta de la autoridad",
        motivo: "El documento trae una observación: la póliza debe cubrir hasta el 21/02/2027 y la actual vence el 31/01/2027. Corresponde a «La póliza no cubre el plazo exigido».",
        confianza: 91,
      },
    },
    {
      ...base("RF-00165", "por_radicar", 2, { factura: "FE-55120", poliza: "21-45-102004411", movimiento: "MV-103911", derechos: 280_000 }),
      responsable: "agomez",
    },
    { ...base("RF-00166", "por_radicar", 3), responsable: "jtorres" },
    { ...base("RF-00176", "por_radicar", 4), responsable: "agomez" },
    { ...base("RF-00162", "esperando", 5), responsable: "agomez", radicado: radicado("RAD-2026-00418", T("2026-11-19", "09:30"), "agomez", "autoridad") },
    {
      ...base("RF-00164", "esperando", 6), responsable: "jtorres",
      radicado: radicado("RAD-2026-00431", T("2026-11-25", "11:20"), "jtorres", "operador_aliado", { recibido: T("2026-11-25", "11:24") }),
    },
    {
      ...base("RF-00312", "esperando", 7), responsable: "agomez",
      radicado: radicado("RAD-2026-00433", T("2026-11-26", "10:10"), "agomez", "operador_aliado", { recibido: T("2026-11-26", "10:13") }),
    },
    { ...base("RF-00313", "esperando", 8), responsable: "jtorres", radicado: radicado("RAD-2026-00440", T("2026-11-30", "11:45"), "jtorres", "autoridad") },
  ];
}

export const BITACORA_AUTORIZACIONES: Semilla[] = [
  ev(T("2026-12-04", "08:06"), ASISTENTE, "Leyó la respuesta del operador", { pantalla: "A5", rifa: "RF-00167" }),
  ev(T("2026-12-04", "08:05"), "Operador aliado", "Respondió: Autorizada", { pantalla: "A5", rifa: "RF-00167" }),
  ev(T("2026-11-24", "09:34"), "Operador aliado", "Devolvió el radicado RAD-2026-00429", { pantalla: "A5", rifa: "RF-00167" }),
  ev(T("2026-11-24", "09:30"), P("agomez"), "Radicó el trámite", { pantalla: "A5", rifa: "RF-00167" }),
  ev(T("2026-12-02", "10:16"), SISTEMA, "Armó el paquete para radicar (6 documentos)", { pantalla: "A5", rifa: "RF-00165" }),
  ev(T("2026-12-03", "16:41"), SISTEMA, "Armó el paquete para radicar (6 documentos)", { pantalla: "A5", rifa: "RF-00166" }),
  ev(T("2026-12-03", "11:26"), SISTEMA, "Armó el paquete para radicar (6 documentos)", { pantalla: "A5", rifa: "RF-00176" }),
  ev(T("2026-12-04", "07:41"), ASISTENTE, "Leyó la respuesta de la autoridad", { pantalla: "A5", rifa: "RF-00161" }),
  ev(T("2026-12-04", "07:40"), "La autoridad", "Respondió: con observaciones", { pantalla: "A5", rifa: "RF-00161" }),
  ev(T("2026-11-27", "10:30"), P("jtorres"), "Registró el radicado RAD-2026-00436", { pantalla: "A5", rifa: "RF-00161" }),
  ev(T("2026-11-19", "09:30"), P("agomez"), "Registró el radicado RAD-2026-00418", { pantalla: "A5", rifa: "RF-00162" }),
  ev(T("2026-11-25", "11:20"), P("jtorres"), "Radicó el trámite", { pantalla: "A5", rifa: "RF-00164" }),
  ev(T("2026-11-25", "11:24"), "Operador aliado", "Devolvió el radicado RAD-2026-00431", { pantalla: "A5", rifa: "RF-00164" }),
  ev(T("2026-11-26", "10:10"), P("agomez"), "Radicó el trámite", { pantalla: "A5", rifa: "RF-00312" }),
  ev(T("2026-11-26", "10:13"), "Operador aliado", "Devolvió el radicado RAD-2026-00433", { pantalla: "A5", rifa: "RF-00312" }),
  ev(T("2026-11-30", "11:45"), P("jtorres"), "Registró el radicado RAD-2026-00440", { pantalla: "A5", rifa: "RF-00313" }),
];

// ───────────────────────────── Lógica ─────────────────────────────

const POR_REGISTRAR: PasoTramite[] = ["respuesta_por_registrar", "observaciones_por_registrar", "negacion_por_registrar"];
const ESPERANDO: PasoTramite[] = ["esperando", "respuesta_por_simular"];
const PENDIENTES: PasoTramite[] = ["por_radicar", ...ESPERANDO, ...POR_REGISTRAR];

const PESTANAS: Record<PestanaAutorizaciones, PasoTramite[]> = {
  pendientes: PENDIENTES,
  por_registrar: POR_REGISTRAR,
  por_radicar: ["por_radicar"],
  esperando: ESPERANDO,
  autorizadas: ["autorizada"],
  negadas: ["negada"],
};

const GRUPO: (p: PasoTramite) => number = (p) => (POR_REGISTRAR.includes(p) ? 0 : p === "por_radicar" ? 1 : 2);

export function modoDe(ctx: Contexto, rifa: Rifa): ModoOperador {
  return ctx.entorno === "ensayo" ? "simulado" : MODO_POR_LOTERIA[rifa.loteria];
}

function anteDe(modo: ModoOperador): Radicado["ante"] {
  return modo === "simulado" ? "simulado" : modo === "aliado" ? "operador_aliado" : "autoridad";
}

/** En el ejemplo, la entidad sale de la lotería; en la API, de dónde se vende la rifa. */
const AUTORIZA: Record<Rifa["loteria"], NonNullable<FilaTramite["autoriza"]>> = {
  medellin: { clave: "alcaldia", nombre: "Alcaldía de Medellín" },
  manizales: { clave: "alcaldia", nombre: "Alcaldía de Manizales" },
  bogota: { clave: "loteria_bogota", nombre: "Lotería de Bogotá" },
  boyaca: { clave: "sociedad_departamental", nombre: "Entidad de juegos de Boyacá" },
  tolima: { clave: "sociedad_departamental", nombre: "Lotería del Tolima" },
  huila: { clave: "sociedad_departamental", nombre: "Lotería del Huila" },
};

export function filaTramite(ctx: Contexto, t: Tramite, rifa: Rifa): FilaTramite {
  const hoy = fechaDe(ctx.ahora());
  let recibido = t.aprobacion.cuando;
  let vence = alas(sumarDiasHabiles(fechaDe(t.aprobacion.cuando), DIAS_PARA_RADICAR), "18:00");
  let diasHabiles: FilaTramite["diasHabiles"];
  if (t.radicado && ESPERANDO.includes(t.paso)) {
    recibido = t.radicado.fecha;
    vence = t.radicado.venceRespuesta;
    diasHabiles = { transcurridos: diasHabilesEntre(fechaDe(t.radicado.fecha), hoy), total: DIAS_DE_RESPUESTA };
  } else if (t.respuesta && POR_REGISTRAR.includes(t.paso)) {
    recibido = t.respuesta.cuando;
    vence = alas(fechaDe(t.respuesta.cuando), "18:00");
  } else if (t.registro) {
    recibido = t.registro.cuando;
    vence = t.registro.cuando;
  }
  return {
    id: t.id, nombre: rifa.nombre, rifadorId: rifa.rifadorId, rifador: rifa.rifador, estado: rifa.estado, paso: t.paso,
    modo: modoDe(ctx, rifa), loteria: rifa.loteria, autoriza: AUTORIZA[rifa.loteria], ...(t.radicado ? { radicado: t.radicado.numero } : {}), recibido, vence,
    ...(diasHabiles ? { diasHabiles } : {}), ...(t.responsable ? { responsable: t.responsable } : {}),
  };
}

function pasos(t: Tramite, fila: FilaTramite): PasoLineaTiempo[] {
  const r = t.radicado;
  const res = t.respuesta;
  const anteTexto = !r ? "" : r.ante === "operador_aliado" ? "ante el operador aliado" : r.ante === "autoridad" ? "ante la autoridad" : "en ensayo (simulado)";
  const lista: PasoLineaTiempo[] = [
    { titulo: "Aprobada", estado: "hecho", detalle: `${fechaHora(t.aprobacion.cuando)} · ${nombre(t.aprobacion.quien)}` },
  ];
  lista.push(
    r
      ? {
          titulo: `Radicada ${anteTexto}`, estado: "hecho",
          detalle: `${fechaHora(r.fecha)} · ${nombre(r.quien)}${r.recibido ? ` · ${r.numero} recibido a las ${hora(r.recibido)}` : ` · ${r.numero}`}`,
        }
      : { titulo: "Radicar el trámite", estado: "actual", detalle: `Antes del ${fechaHora(fila.vence)}` },
  );
  const textoRespuesta = { autorizada: "Autorizada", con_observaciones: "Con observaciones", negada: "Negada" };
  if (res) {
    lista.push({
      titulo: `Respuesta del operador: ${textoRespuesta[res.tipo]}`, estado: "hecho",
      detalle: `${fechaHora(res.cuando)} · ${res.diasHabiles} de ${DIAS_DE_RESPUESTA} días hábiles`,
    });
  } else {
    lista.push({
      titulo: "Respuesta del operador",
      estado: r ? "actual" : "pendiente",
      ...(fila.diasHabiles ? { detalle: `${fila.diasHabiles.transcurridos} de ${fila.diasHabiles.total} días hábiles` } : {}),
    });
  }
  const tituloRegistro =
    res?.tipo === "con_observaciones" ? "Registrar las observaciones" : res?.tipo === "negada" ? "Registrar la negación" : "Registrar el número de autorización";
  lista.push({
    titulo: tituloRegistro,
    estado: t.registro ? "hecho" : POR_REGISTRAR.includes(t.paso) ? "actual" : "pendiente",
    ...(t.registro ? { detalle: `${fechaHora(t.registro.cuando)} · ${nombre(t.registro.quien)}` } : {}),
  });
  lista.push({ titulo: "Autorizada y lista para la venta", estado: t.paso === "autorizada" ? "hecho" : "pendiente" });
  return lista;
}

/** Crea el trámite «por radicar» al aprobar una rifa en A4. */
export function crearTramitePorRadicar(ctx: Contexto, est: EstadoOperacion, rifa: Rifa, r: Revision, aprobacion: Aprobacion): void {
  const derechos = r.pagos.find((p) => p.concepto.startsWith("Derechos"));
  const docs = documentos(rifa, {
    factura: r.factura.numero, poliza: r.poliza.numero,
    ...(derechos ? { movimiento: derechos.movimiento, derechos: derechos.valor } : {}),
  });
  const orden = Math.max(0, ...[...est.tramites.values()].map((t) => t.orden)) + 1;
  est.tramites.set(rifa.id, { id: rifa.id, aprobacion, paso: "por_radicar", orden, documentos: docs, responsable: aprobacion.quien });
  ctx.registrar({ actor: SISTEMA, accion: `Armó el paquete para radicar (${docs.length} documentos)`, pantalla: "A5", rifa: rifa.id });
}

export function pendientesAutorizaciones(est: EstadoOperacion): Tramite[] {
  return [...est.tramites.values()].filter((t) => PENDIENTES.includes(t.paso));
}

type MetodosAutorizaciones = Pick<
  RepositorioOperacion,
  "colaAutorizaciones" | "detalleTramite" | "radicar" | "registrarRespuesta" | "simularRespuesta" | "desistirTramite"
>;

export function crearAutorizaciones(ctx: Contexto, est: EstadoOperacion): MetodosAutorizaciones {
  function buscar(id: IdRifa): { t: Tramite; rifa: Rifa } | null {
    const t = est.tramites.get(id);
    const rifa = ctx.rifas.get(id);
    return t && rifa ? { t, rifa } : null;
  }

  const faltante = (t: Tramite) => t.documentos.find((d) => !d.listo);

  /** A-15: el acto es el cargue de la autorización registrada (o el de la semilla si ya venía autorizada). */
  function ventaDe(t: Tramite, rifa: Rifa) {
    const acto = t.registro?.respuesta.tipo === "autorizada"
      ? t.registro.cuando
      : rifa.estado === "autorizada" || rifa.estado === "en_venta" ? actoDeSemilla(t.aprobacion.cuando) : undefined;
    return calendarioVenta(rifa, acto);
  }

  /** A-15: una rifa autorizada pasa sola a «en venta» al llegar su fecha de inicio. */
  function iniciarVentaSiToca(t: Tramite, rifa: Rifa) {
    const v = ventaDe(t, rifa);
    const ahora = ctx.ahora();
    if (rifa.estado !== "autorizada" || !v.inicio || ms(ahora) < ms(v.inicio) || ms(ahora) >= ms(v.cierre)) return v;
    rifa.estado = "en_venta";
    ctx.registrar({ actor: SISTEMA, accion: "La venta empezó sola en su fecha", pantalla: "A5", rifa: rifa.id, detalle: `Inicio ${fechaHora(v.inicio)} · cierre ${fechaHora(v.cierre)}`, cuando: v.inicio });
    return v;
  }

  /** A-16: se cuenta desde la radicación (o desde hoy, si aún no se radica). */
  function plazoDe(t: Tramite, rifa: Rifa) {
    return plazoMinimo(t.radicado?.fecha ?? ctx.ahora(), rifa.sorteo, diasMinimos(ctx.parametros), "radicacion");
  }

  const textoPlazo = (pl: ReturnType<typeof plazoDe>, rifa: Rifa) =>
    `No puedes radicar: el sorteo del ${fecha(rifa.sorteo)} queda a ${pl.dias} días de la radicación y el mínimo es ${pl.minimo}. El rifador debe elegir otra fecha.`;

  return {
    async colaAutorizaciones(token, filtro) {
      const pestana = filtro.pestana ?? "pendientes";
      const todas = [...est.tramites.values()]
        .map((t) => ({ t, rifa: ctx.rifas.get(t.id) }))
        .filter((x): x is { t: Tramite; rifa: Rifa } => !!x.rifa)
        .map((x) => ({ ...x, fila: filaTramite(ctx, x.t, x.rifa) }))
        .sort((a, b) => GRUPO(a.t.paso) - GRUPO(b.t.paso) || ms(a.fila.vence) - ms(b.fila.vence) || a.t.orden - b.t.orden);
      const cuenta = (p: PestanaAutorizaciones) => todas.filter((x) => PESTANAS[p].includes(x.t.paso)).length;
      const pestanas = {
        pendientes: cuenta("pendientes"), por_registrar: cuenta("por_registrar"), por_radicar: cuenta("por_radicar"),
        esperando: cuenta("esperando"), autorizadas: cuenta("autorizadas"), negadas: cuenta("negadas"),
      };
      const hoy = fechaDe(ctx.ahora());
      const resumen = {
        pendientes: pestanas.pendientes, porRegistrar: pestanas.por_registrar, porRadicar: pestanas.por_radicar, esperando: pestanas.esperando,
        vencenHoy: todas.filter((x) => PENDIENTES.includes(x.t.paso) && fechaDe(x.fila.vence) === hoy).length,
      };
      const s = ctx.exigir(token, "autorizaciones.ver", false);
      if (!s.ok) {
        const cero = { pendientes: 0, por_registrar: 0, por_radicar: 0, esperando: 0, autorizadas: 0, negadas: 0 };
        return { elementos: [], total: 0, pagina: 1, porPagina: 7, pestana, pestanas: cero, resumen };
      }
      const lista = todas
        .filter((x) => PESTANAS[pestana].includes(x.t.paso))
        .filter((x) => !filtro.modo || x.fila.modo === filtro.modo)
        .filter((x) => !filtro.loteria || x.rifa.loteria === filtro.loteria)
        .filter((x) => !filtro.responsable || x.t.responsable === filtro.responsable)
        .filter((x) => coincide(filtro.busqueda, x.rifa.nombre, x.rifa.id, x.rifa.rifador, x.t.radicado?.numero))
        .map((x) => x.fila);
      return { ...paginar(lista, filtro, 7), pestana, pestanas, resumen };
    },

    async detalleTramite(token, id) {
      const s = ctx.exigir(token, "autorizaciones.ver", false);
      const x = buscar(id);
      if (!s.ok || !x) return null;
      const { t, rifa } = x;
      const venta = iniciarVentaSiToca(t, rifa);
      const plazo = plazoDe(t, rifa);
      const fila = filaTramite(ctx, t, rifa);
      const total = rifa.boletos * rifa.precio;
      const ante = anteDe(fila.modo);
      const detalle: DetalleTramite = {
        ...fila,
        aprobacion: t.aprobacion,
        rifa: {
          boletos: rifa.boletos, precio: rifa.precio, total, premio: rifa.premio, porcentaje: porcentajeDe(rifa.premio, total),
          loteria: rifa.loteria, sorteo: rifa.sorteo,
        },
        radicarAnte: ante,
        ...(ante === "operador_aliado" ? { convenio: CONVENIO_ALIADO } : {}),
        ...(t.radicado ? { radicadoDatos: t.radicado } : {}),
        ...(t.respuesta ? { respuesta: t.respuesta } : {}),
        documentos: t.documentos,
        pasos: pasos(t, fila),
        ...(t.sugerencia && POR_REGISTRAR.includes(t.paso) ? { sugerencia: t.sugerencia } : {}),
        ...(t.registro ? { registro: t.registro } : {}),
        venta,
        plazoMinimo: plazo,
        historial: historial(ctx, { rifa: id }),
        acciones: [],
      };
      if (!s.sesion.permisos.includes("autorizaciones.tramitar")) return detalle;
      const a = detalle.acciones;
      if (t.paso === "por_radicar") {
        const f = faltante(t);
        a.push(
          f
            ? { accion: "radicar", bloqueo: { razon: "faltan_documentos", texto: `Falta ${NOMBRE_DOC[f.codigo].toLowerCase()}. Pídesela al rifador desde Revisión de rifas.` } }
            : !plazo.cumple
              ? { accion: "radicar", bloqueo: { razon: "plazo_minimo_sorteo", texto: textoPlazo(plazo, rifa) } }
              : { accion: "radicar" },
          { accion: "desistir" }, { accion: "asignar" },
        );
      } else if (ESPERANDO.includes(t.paso) || POR_REGISTRAR.includes(t.paso)) {
        if (t.radicado?.simulado && ctx.entorno === "ensayo" && ESPERANDO.includes(t.paso)) a.push({ accion: "simular_respuesta" });
        a.push({ accion: "ver_radicado" }, { accion: "registrar_respuesta" }, { accion: "desistir" }, { accion: "asignar" });
      }
      return detalle;
    },

    async radicar(token, id, datos) {
      const s = ctx.exigir(token, "autorizaciones.tramitar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese trámite.");
      const { t, rifa } = x;
      if (t.paso !== "por_radicar") return falla("estado_invalido", "Este trámite ya se radicó.");
      const f = faltante(t);
      if (f) return falla("estado_invalido", `Falta ${NOMBRE_DOC[f.codigo].toLowerCase()}. Pídesela al rifador desde Revisión de rifas.`);
      const pl = plazoDe(t, rifa);
      if (!pl.cumple) return falla("estado_invalido", textoPlazo(pl, rifa));
      const quien = s.sesion.persona.clave;
      const ahora = ctx.ahora();
      const modo = modoDe(ctx, rifa);
      let rad: Radicado;
      if (modo === "propio") {
        if (!datos || !/^RAD-\d{4}-\d{5}$/.test(datos.radicado) || !datos.fecha || !datos.comprobante) {
          return falla("dato_invalido", "Escribe el número de radicado (RAD-2026-00000), la fecha y hora, y sube el comprobante.");
        }
        rad = radicado(datos.radicado, datos.fecha, quien, "autoridad", { comprobante: datos.comprobante });
      } else if (modo === "aliado") {
        const numero: IdRadicado = `RAD-2026-${String(est.contadores.radicadoReal++).padStart(5, "0")}`;
        rad = radicado(numero, ahora, quien, "operador_aliado", { recibido: ahora });
      } else {
        const numero: IdRadicado = `RAD-2026-${String(est.contadores.radicadoSimulado++).padStart(5, "0")}`;
        rad = radicado(numero, ahora, quien, "simulado");
      }
      t.radicado = rad;
      t.paso = modo === "simulado" ? "respuesta_por_simular" : "esperando";
      rifa.estado = "radicada";
      ctx.registrar({
        actor: P(quien), pantalla: "A5", rifa: id,
        accion: modo === "propio" ? `Registró el radicado ${rad.numero}` : modo === "aliado" ? "Radicó el trámite" : `Radicó en ensayo: ${rad.numero}`,
        detalle: `${t.documentos.length} documentos · ${modo === "aliado" ? `convenio ${CONVENIO_ALIADO}` : modo === "propio" ? "ante la autoridad" : "nada se envía"}`,
      });
      const mensaje =
        modo === "simulado"
          ? `Trámite radicado en ensayo: ${rad.numero}. Nada se envió. Queda en la bitácora.`
          : modo === "propio"
            ? `Radicado registrado: ${rad.numero}. Queda en la bitácora.`
            : `Trámite radicado: ${rad.numero}. Queda en la bitácora.`;
      return exito(rad, mensaje);
    },

    async registrarRespuesta(token, id, respuesta) {
      const s = ctx.exigir(token, "autorizaciones.tramitar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese trámite.");
      const { t, rifa } = x;
      if (!t.radicado || !(ESPERANDO.includes(t.paso) || POR_REGISTRAR.includes(t.paso))) {
        return falla("estado_invalido", "Este trámite no tiene una respuesta por registrar.");
      }
      const quien = s.sesion.persona.clave;
      const cuando = ctx.ahora();
      /** Llegó por ventanilla o correo: el sistema no la tenía. */
      const anotar = () => {
        if (!t.respuesta && t.radicado) t.respuesta = { tipo: respuesta.tipo, cuando, diasHabiles: diasHabilesEntre(fechaDe(t.radicado.fecha), fechaDe(cuando)), simulada: t.radicado.simulado };
      };
      if (respuesta.tipo === "autorizada") {
        if (!respuesta.numero.trim() || !respuesta.fechaResolucion || !respuesta.vigenteHasta) {
          return falla("dato_invalido", "Escribe el número de autorización, la fecha de la resolución y hasta cuándo está vigente.");
        }
        anotar();
        t.paso = "autorizada";
        rifa.estado = "autorizada";
        rifa.autorizacion = respuesta.numero.trim();
        t.registro = { quien, cuando, respuesta };
        ctx.registrar({ actor: P(quien), accion: `Registró la autorización ${rifa.autorizacion}`, pantalla: "A5", rifa: id, ...(respuesta.nota ? { detalle: respuesta.nota } : {}) });
        const v = iniciarVentaSiToca(t, rifa);
        const vista = fila(t, rifa);
        const inicio = v.inicio ? fechaHora(v.inicio) : "";
        return exito(
          vista,
          (rifa as Rifa).estado === "en_venta"
            ? "Autorización registrada. La venta empezó sola. Queda en la bitácora."
            : `Autorización registrada. La venta empieza sola el ${inicio}. Queda en la bitácora.`,
        );
      }
      if (respuesta.tipo === "con_observaciones") {
        const e = revisarMotivo(respuesta.motivo, MOTIVOS_OBSERVACIONES);
        if (e) return e;
        if (respuesta.observacion.trim().length < 10) return falla("motivo_requerido", "Copia la observación del operador tal como llegó.");
        anotar();
        t.paso = "devuelta";
        rifa.estado = "devuelta";
        t.registro = { quien, cuando, respuesta };
        ctx.registrar({
          actor: P(quien), accion: `Devolvió la rifa con observaciones: ${textoOpcion(MOTIVOS_OBSERVACIONES, respuesta.motivo.codigo).toLowerCase()}`,
          pantalla: "A5", rifa: id, detalle: respuesta.observacion,
        });
        return exito(fila(t, rifa), `Rifa devuelta con las observaciones. ${rifa.rifador} las recibe. Queda en la bitácora.`);
      }
      const e = revisarMotivo(respuesta.motivo, MOTIVOS_NEGACION);
      if (e) return e;
      anotar();
      t.paso = "negada";
      rifa.estado = "rechazada";
      t.registro = { quien, cuando, respuesta };
      const derechos = t.documentos.find((d) => d.codigo === "derechos")?.valor ?? 0;
      ctx.registrar({
        actor: P(quien), accion: `Registró la negación: ${textoOpcion(MOTIVOS_NEGACION, respuesta.motivo.codigo).toLowerCase()}`,
        pantalla: "A5", rifa: id, detalle: respuesta.motivo.detalle,
      });
      return exito(fila(t, rifa), `Negación registrada. Se abre en Finanzas la devolución de los derechos (${pesos(derechos)}), con doble aprobación. Queda en la bitácora.`);
    },

    async simularRespuesta(token, id, simulada) {
      const s = ctx.exigir(token, "autorizaciones.tramitar");
      if (!s.ok) return s;
      if (ctx.entorno !== "ensayo") return falla("estado_invalido", "Simular una respuesta solo se puede en el entorno de ensayo.");
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese trámite.");
      const { t, rifa } = x;
      if (!t.radicado?.simulado || !ESPERANDO.includes(t.paso)) return falla("estado_invalido", "Este trámite no espera una respuesta simulada.");
      const quien = s.sesion.persona.clave;
      if (simulada.tipo === "sin_respuesta") {
        t.paso = "esperando";
        ctx.registrar({
          actor: P(quien), pantalla: "A5", rifa: id,
          accion: simulada.demoraDias > DIAS_DE_RESPUESTA ? "Simuló que vence el plazo sin respuesta" : "Simuló que el operador aún no responde",
        });
        return exito(fila(t, rifa), "Simulación aplicada. Queda en la bitácora.");
      }
      const cuando = ctx.ahora();
      t.respuesta = {
        tipo: simulada.tipo, cuando, diasHabiles: simulada.demoraDias, simulada: true,
        ...(simulada.tipo === "autorizada" ? { numero: RES, fechaResolucion: fechaDe(cuando), vigenteHasta: fechaDe(rifa.sorteo) } : {}),
        ...(simulada.tipo === "con_observaciones" ? { observacion: "Observación simulada: revisa la vigencia de la póliza." } : {}),
      };
      t.paso = simulada.tipo === "autorizada" ? "respuesta_por_registrar" : simulada.tipo === "con_observaciones" ? "observaciones_por_registrar" : "negacion_por_registrar";
      const texto = { autorizada: "Autorizada", con_observaciones: "Con observaciones", negada: "Negada" }[simulada.tipo];
      ctx.registrar({ actor: P(quien), accion: `Simuló la respuesta del operador: ${texto}`, pantalla: "A5", rifa: id, detalle: `Demora simulada: ${simulada.demoraDias} días hábiles` });
      return exito(fila(t, rifa), "Respuesta simulada. Regístrala para seguir el flujo. Queda en la bitácora.");
    },

    async desistirTramite(token, id, motivo) {
      const s = ctx.exigir(token, "autorizaciones.tramitar");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos ese trámite.");
      const { t, rifa } = x;
      if (!PENDIENTES.includes(t.paso)) return falla("estado_invalido", "Este trámite ya está cerrado.");
      const e = revisarMotivo(motivo, MOTIVOS_DESISTIR);
      if (e) return e;
      t.paso = "desistida";
      rifa.estado = "devuelta";
      ctx.registrar({
        actor: P(s.sesion.persona.clave), accion: `Desistió del trámite: ${textoOpcion(MOTIVOS_DESISTIR, motivo.codigo).toLowerCase()}`,
        pantalla: "A5", rifa: id, detalle: motivo.detalle,
      });
      return exito(fila(t, rifa), "Desististe del trámite. Queda en la bitácora.");
    },
  };

  function fila(t: Tramite, rifa: Rifa): FilaTramite {
    return filaTramite(ctx, t, rifa);
  }
}

export function asignarTramite(est: EstadoOperacion, id: IdRifa, a: ClavePersona): boolean {
  const t = est.tramites.get(id);
  if (!t || !PENDIENTES.includes(t.paso)) return false;
  t.responsable = a;
  return true;
}

export function resumenAutorizacionesTablero(ctx: Contexto, est: EstadoOperacion) {
  const filas = pendientesAutorizaciones(est)
    .map((t) => {
      const rifa = ctx.rifas.get(t.id);
      return rifa ? filaTramite(ctx, t, rifa) : null;
    })
    .filter((f): f is FilaTramite => !!f);
  const hoy = fechaDe(ctx.ahora());
  return {
    pendientes: filas.length,
    vencenHoy: filas.filter((f) => fechaDe(f.vence) === hoy).length,
    vences: filas.map((f) => f.vence),
    masAntiguo: filas.map((f) => f.recibido).sort((a, b) => ms(a) - ms(b))[0],
  };
}

