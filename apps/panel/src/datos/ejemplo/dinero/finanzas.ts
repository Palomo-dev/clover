/**
 * A7 Finanzas: conciliación, derechos, comisiones, desembolsos, devoluciones y
 * contracargos. Reglas: pagos al rifador solo con la entrega cerrada; quien pide un
 * desembolso no lo aprueba; más de $ 20.000.000 y toda devolución piden dos
 * personas distintas; toda decisión negativa pide motivo.
 */
import type { ClavePersona, IdMovimiento, IdRifa, Sesion } from "../../tipos/comun";
import { UMBRAL_DESEMBOLSO_DOBLE } from "../../tipos/comun";
import type {
  AccionPartida, Bloqueo, ChequeoDesembolso, ColaFinanzas, DetalleConciliacion, DetalleContracargo, DetalleDerechos,
  DetalleDesembolso, DetalleDevolucion, FilaComision, FilaConciliacion, FilaContracargo, FilaDerechos,
  FilaDesembolso, FilaDevolucion, InformeComisiones, Liquidacion, Partida, PestanaFinanzas, RepositorioDinero,
  ResumenFinanzas, Retencion,
} from "../../tipos/dinero";
import { textoMotivo } from "../../tipos/dinero";
import { bloqueoDesembolso, puedeSegundaAprobacion } from "../../../reglas/aprobacion";
import { fechaHora, pesos, boleto } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { info, INFO_RIFAS } from "./datos";
import type { ConciliacionInterna, DesembolsoInterno, DevolucionInterna, EstadoDinero, PartidaInterna } from "./estado";
import { COLA_CONCILIACION } from "./estado";
import {
  archivo, bloqueoPorSesion, cargosDerechos, coincide, csv, exigirMotivo, exigirMotivoAprobacion, exito, falla, fechaDe, historialDe, ms,
  NO_ENCONTRADO, paginar, persona, registrar, resultadoDe, rifaBreve, sumarDias, sumarDiasHabiles, usuarioBreve,
} from "./util";
import { sincronizarResultados } from "./estado";

type Metodos = Pick<RepositorioDinero,
  | "colaFinanzas" | "detalleDesembolso" | "detalleConciliacion" | "detalleDerechos" | "detalleDevolucion" | "detalleContracargo"
  | "descargarCortePasarela" | "exportarPartidas" | "pedirDesembolso" | "aprobarDesembolso" | "retenerDesembolso"
  | "liberarDesembolso" | "pedirDevolucion" | "aprobarDevolucion" | "retenerDevolucion" | "anularBoleto"
  | "marcarPartidaExplicada" | "conciliarRifa" | "pedirSaldoDerechos" | "verificarPagoDerechos" | "responderContracargo"
  | "aceptarContracargo">;

// ═════════════════════════════ Cálculos compartidos (A7, A8, A12) ═════════════════════════════

export function porcentajeVigente(est: EstadoDinero, clave: "comision" | "pasarela" | "derechos"): number {
  return est.config.ajustes.find((a) => a.clave === clave)?.valor ?? ({ comision: 8, pasarela: 2.9, derechos: 14 } as const)[clave];
}

export function nuevoMovimiento(est: EstadoDinero): IdMovimiento {
  est.secuencia.mv += 1;
  return `MV-${String(est.secuencia.mv).padStart(6, "0")}`;
}

export function partidasAbiertas(c: ConciliacionInterna): number {
  return c.partidas.filter((p) => p.estado === "abierta").length;
}

export function diferencia(c: ConciliacionInterna): number {
  return c.pasarela.valor - c.pasarela.contracargos.valor - c.clover.valor;
}

export function conciliacionEstado(c: ConciliacionInterna): "conciliado" | "con_diferencia" {
  return partidasAbiertas(c) === 0 && (c.conciliada || diferencia(c) === 0) ? "conciliado" : "con_diferencia";
}

const CODIGOS_QUE_DESCUENTAN = new Set(["boleto_anulado_fraude", "comprador_menor", "orden_autoridad"]);

export function liquidacion(ctx: Contexto, est: EstadoDinero, id: IdRifa): Liquidacion {
  const r = ctx.rifas.get(id);
  if (!r) throw new Error(`Rifa desconocida: ${id}`);
  const comisionPorcentaje = porcentajeVigente(est, "comision");
  const pasarelaPorcentaje = porcentajeVigente(est, "pasarela");
  const derechosPorcentaje = porcentajeVigente(est, "derechos");
  const vendido = r.vendidos * r.precio;
  const comision = Math.round((vendido * comisionPorcentaje) / 100);
  const pasarela = Math.round((vendido * pasarelaPorcentaje) / 100);
  const c = est.conciliaciones.get(id);
  const contracargosYDevoluciones = [...est.devoluciones.values()]
    .filter((d) => d.rifa === id && d.estado === "devuelta" && CODIGOS_QUE_DESCUENTAN.has(d.motivo.codigo))
    .reduce((t, d) => t + d.destinatarios.reduce((s, x) => s + x.valor, 0), 0);
  const i = INFO_RIFAS[id];
  const totalEmitido = r.boletos * r.precio;
  const valorDerechos = Math.round((totalEmitido * derechosPorcentaje) / 100);
  // A-21: gastos de administración y timbre sobre los derechos, con los porcentajes de los parámetros.
  const derechos: Liquidacion["derechos"] = { porcentaje: derechosPorcentaje, valor: valorDerechos, cargos: cargosDerechos(ctx.parametros, valorDerechos) };
  if (i) {
    derechos.pagados = i.derechos.pagados;
    derechos.movimiento = i.derechos.movimiento;
    if (i.derechos.girados) derechos.girados = i.derechos.girados;
  } else {
    const d = est.derechos.get(id);
    const ultimo = d?.pagos.at(-1);
    if (d && ultimo && d.estado !== "pago_incompleto") {
      derechos.pagados = fechaDe(ultimo.cuando);
      derechos.movimiento = ultimo.movimiento;
    }
  }
  return {
    boletos: r.boletos, precio: r.precio, totalEmitido, vendidos: r.vendidos, vendido,
    recaudadoPasarela: c ? c.pasarela.valor - c.pasarela.contracargos.valor : vendido,
    conciliado: c ? conciliacionEstado(c) === "conciliado" : true,
    comisionPorcentaje, comision, pasarelaPorcentaje, pasarela, contracargosYDevoluciones,
    neto: vendido - comision - pasarela - contracargosYDevoluciones,
    derechos,
  };
}

/** Estado de la retención que se ve en la fila («Entrega vencida 29/11/2026», «Sorteo por confirmar»). */
function retencionDe(ctx: Contexto, est: EstadoDinero, d: DesembolsoInterno): Retencion | undefined {
  if (d.estado !== "retenido") return undefined;
  sincronizarResultados(ctx, est);
  if (d.retencionManual) return { causa: "manual", ...d.retencionManual };
  const e = est.entregas.get(d.rifa);
  if (!e || e.estado === "esperando_resultado" || !e.vence) return { causa: "sorteo" };
  return { causa: "entrega", venceEntrega: e.vence, vencida: fechaDe(ctx.ahora()) > e.vence };
}

export function filaDesembolso(ctx: Contexto, est: EstadoDinero, d: DesembolsoInterno): FilaDesembolso {
  const valor = liquidacion(ctx, est, d.rifa).neto;
  const f: FilaDesembolso = { rifa: rifaBreve(ctx, d.rifa), estado: d.estado, valor, masDelUmbral: valor > UMBRAL_DESEMBOLSO_DOBLE };
  if (d.movimiento) f.movimiento = d.movimiento;
  if (d.vence) f.vence = d.vence;
  const r = retencionDe(ctx, est, d);
  if (r) f.retencion = r;
  if (d.pagado) f.pagado = d.pagado;
  return f;
}

export function entregaCerrada(est: EstadoDinero, rifa: IdRifa): boolean {
  return est.entregas.get(rifa)?.estado === "cerrada";
}

/** Al cerrar una entrega (A8) el desembolso retenido por la entrega queda listo para pedirse. */
export function liberarPorEntrega(est: EstadoDinero, rifa: IdRifa): void {
  const d = est.desembolsos.get(rifa);
  if (d && d.estado === "retenido" && !d.retencionManual) d.estado = "por_pedir";
}

export function pendientesFinanzas(est: EstadoDinero): Record<Exclude<PestanaFinanzas, "comisiones">, number> {
  return {
    conciliacion: [...est.conciliaciones.values()].reduce((t, c) => t + partidasAbiertas(c), 0),
    derechos: [...est.derechos.values()].filter((d) => d.estado === "pago_incompleto" || d.estado === "por_verificar").length,
    desembolsos: [...est.desembolsos.values()].filter((d) => d.estado === "por_aprobar" || d.estado === "aprobacion_1").length,
    devoluciones: [...est.devoluciones.values()].filter((d) => d.estado === "por_aprobar" || d.estado === "aprobacion_1").length,
    contracargos: [...est.contracargos.values()].filter((c) => c.estado === "por_responder").length,
  };
}

/** Suelta un boleto vendido (anulación, contracargo aceptado o devolución por suspensión). */
function anularVendido(ctx: Contexto, est: EstadoDinero, rifa: IdRifa, cantidad = 1): void {
  const r = ctx.rifas.get(rifa);
  if (r) r.vendidos = Math.max(0, r.vendidos - cantidad);
  const c = est.conciliaciones.get(rifa);
  if (c && r) {
    c.clover.boletos = Math.max(0, c.clover.boletos - cantidad);
    c.clover.valor = Math.max(0, c.clover.valor - cantidad * r.precio);
  }
}

/** Emite un boleto pagado sin boleto (A9, «Emitir el boleto»): Clover suma el boleto y la partida se resuelve. */
export function emitirBoletoPagado(ctx: Contexto, est: EstadoDinero, rifa: IdRifa, partida?: IdMovimiento): void {
  const r = ctx.rifas.get(rifa);
  if (r) r.vendidos += 1;
  const c = est.conciliaciones.get(rifa);
  if (c && r) {
    c.clover.boletos += 1;
    c.clover.valor += r.precio;
    const p = c.partidas.find((x) => x.id === partida);
    if (p) p.estado = "resuelta";
  }
}

// ═════════════════════════════ Implementación ═════════════════════════════

export function crearFinanzas(ctx: Contexto, est: EstadoDinero): Metodos & {
  crearDevolucion(sesion: Sesion, entrada: Parameters<RepositorioDinero["pedirDevolucion"]>[1]): FilaDevolucion | string;
} {
  const reg = (n: Parameters<typeof registrar>[2]) => registrar(ctx, est.extras, n);
  const yo = (s: Sesion): ClavePersona => s.persona.clave;

  // ── Filas ──

  const filaConciliacion = (c: ConciliacionInterna): FilaConciliacion => ({
    rifa: rifaBreve(ctx, c.rifa), estado: conciliacionEstado(c), diferencia: diferencia(c),
    boletos: c.clover.boletos, pagos: c.pasarela.pagos, partidas: c.partidas.length, partidasAbiertas: partidasAbiertas(c),
  });

  const filaDerechos = (rifa: IdRifa): FilaDerechos => {
    const d = est.derechos.get(rifa);
    const r = ctx.rifas.get(rifa);
    const valor = Math.round(((r?.boletos ?? 0) * (r?.precio ?? 0) * porcentajeVigente(est, "derechos")) / 100);
    if (d) {
      const f: FilaDerechos = { rifa: rifaBreve(ctx, rifa), estado: d.estado, valor, consignado: d.pagos.reduce((t, p) => t + p.valor, 0) };
      const ultimo = d.pagos.at(-1);
      if (ultimo) f.recibido = ultimo.cuando;
      if (d.girado) f.girado = d.girado;
      return f;
    }
    const i = info(rifa);
    const f: FilaDerechos = { rifa: rifaBreve(ctx, rifa), estado: i.derechos.girados ? "girado" : "verificado", valor, consignado: valor };
    if (i.derechos.girados) f.girado = i.derechos.girados;
    return f;
  };

  /** La cola de «Derechos» muestra los pagos por revisar y los girados de las rifas abiertas. */
  const colaDerechos = (): IdRifa[] => {
    const pendientes = [...est.derechos.values()]
      .sort((a, b) => (a.estado === "pago_incompleto" ? -1 : 0) - (b.estado === "pago_incompleto" ? -1 : 0) || ms(a.pagos.at(-1)?.cuando ?? "") - ms(b.pagos.at(-1)?.cuando ?? ""))
      .map((d) => d.rifa);
    const abiertas = (Object.keys(INFO_RIFAS) as IdRifa[])
      .filter((id) => {
        const r = ctx.rifas.get(id);
        return r && ["en_venta", "ventas_cerradas", "sorteo_por_confirmar"].includes(r.estado);
      })
      .sort((a, b) => (info(b).derechos.girados ?? "").localeCompare(info(a).derechos.girados ?? ""));
    return [...pendientes, ...abiertas];
  };

  const filaDevolucion = (d: DevolucionInterna): FilaDevolucion => {
    const primero = d.destinatarios[0];
    const f: FilaDevolucion = {
      id: d.id, rifa: rifaBreve(ctx, d.rifa), estado: d.estado, valor: d.destinatarios.reduce((t, x) => t + x.valor, 0),
      destinatarios: d.destinatarios.length, primerDestinatario: usuarioBreve(ctx, primero?.usuario ?? "US-100214"),
    };
    if (d.vence && d.estado !== "devuelta") f.vence = d.vence;
    if (d.pagada) f.pagada = d.pagada;
    return f;
  };

  const filaContracargo = (id: IdMovimiento): FilaContracargo => {
    const c = est.contracargos.get(id);
    if (!c) throw new Error(`Contracargo desconocido ${id}`);
    return { id: c.id, rifa: rifaBreve(ctx, c.rifa), usuario: usuarioBreve(ctx, c.usuario), boleto: c.boleto, valor: c.valor, estado: c.estado, recibido: c.recibido, vence: c.vence };
  };

  const ordenDesembolso = (f: FilaDesembolso): [number, string] => {
    if (f.estado === "por_aprobar" || f.estado === "aprobacion_1") return [0, f.vence ?? ""];
    if (f.estado === "por_pedir") return [1, ""];
    if (f.estado === "retenido") return [2, f.retencion?.causa === "entrega" ? f.retencion.venceEntrega : "9999"];
    return [3, String(9e15 - ms(f.pagado ?? "2000-01-01"))];
  };

  const resumen = (): ResumenFinanzas => {
    const p = pendientesFinanzas(est);
    const filas = [...est.desembolsos.values()];
    return {
      pendientes: p.conciliacion + p.derechos + p.desembolsos + p.devoluciones + p.contracargos,
      partidasAbiertas: p.conciliacion,
      desembolsosPorAprobar: p.desembolsos,
      corte: { cuando: est.corte },
      pestanas: { ...p, comisiones: null },
      segmentos: {
        abiertos: filas.filter((d) => d.estado !== "pagado").length,
        por_aprobar: p.desembolsos,
        retenidos: filas.filter((d) => d.estado === "retenido").length,
        pagados: filas.filter((d) => d.estado === "pagado").length,
      },
    };
  };

  const informeComisiones = (periodo?: string): InformeComisiones => {
    const conSorteo = [...est.desembolsos.values()].map((d) => d.rifa);
    const periodos = [...new Set(conSorteo.map((id) => fechaDe(ctx.rifas.get(id)?.sorteo ?? "").slice(0, 7)))].sort().reverse();
    const mes = periodo ?? sumarDias(`${fechaDe(ctx.ahora()).slice(0, 7)}-01`, -1).slice(0, 7);
    const filas: FilaComision[] = conSorteo
      .filter((id) => {
        const r = ctx.rifas.get(id);
        return r && fechaDe(r.sorteo).startsWith(mes) && ms(r.sorteo) < ms(ctx.ahora());
      })
      .sort((a, b) => ms(ctx.rifas.get(a)?.sorteo ?? "") - ms(ctx.rifas.get(b)?.sorteo ?? "") || a.localeCompare(b))
      .map((id) => {
        const l = liquidacion(ctx, est, id);
        return { rifa: rifaBreve(ctx, id), vendido: l.vendido, comision: l.comision, pasarela: l.pasarela, neto: l.neto, estadoDesembolso: est.desembolsos.get(id)?.estado ?? "retenido" };
      });
    const suma = (k: "vendido" | "comision" | "pasarela" | "neto") => filas.reduce((t, f) => t + f[k], 0);
    return {
      periodo: mes, periodos, comisionPorcentaje: porcentajeVigente(est, "comision"), pasarelaPorcentaje: porcentajeVigente(est, "pasarela"), filas,
      totales: { rifas: filas.length, vendido: suma("vendido"), comision: suma("comision"), pasarela: suma("pasarela"), neto: suma("neto") },
    };
  };

  // ── Acciones permitidas para la persona de la sesión ──

  const accionesDesembolso = (s: Sesion, d: DesembolsoInterno): DetalleDesembolso["acciones"] => {
    const pedir: true | Bloqueo = bloqueoPorSesion(s, "finanzas.pedir")
      ?? (d.estado === "por_pedir" ? true : d.estado === "retenido" && !d.retencionManual ? { razon: "entrega_abierta" } : { razon: "estado" });
    let aprobar: true | Bloqueo = bloqueoPorSesion(s, "finanzas.aprobar") ?? true;
    if (aprobar === true) {
      if (d.estado !== "por_aprobar" && d.estado !== "aprobacion_1") aprobar = { razon: "estado" };
      else if (!entregaCerrada(est, d.rifa)) aprobar = { razon: "entrega_abierta" };
      else if (d.pidio && bloqueoDesembolso(d.pidio.quien, yo(s))) aprobar = { razon: "pidio_el_desembolso", quien: d.pidio.quien, cuando: d.pidio.cuando };
      else if (d.doble && !d.doble.segunda && d.doble.primera.quien === yo(s)) aprobar = { razon: "ya_aprobaste", quien: yo(s), cuando: d.doble.primera.cuando };
    }
    const retener: true | Bloqueo = bloqueoPorSesion(s, "finanzas.aprobar") ?? (["por_aprobar", "aprobacion_1", "por_pedir"].includes(d.estado) ? true : { razon: "estado" });
    const liberar: true | Bloqueo = bloqueoPorSesion(s, "finanzas.aprobar") ?? (d.retencionManual ? true : { razon: "estado" });
    return { pedir, aprobar, retener, liberar };
  };

  const chequeos = (d: DesembolsoInterno): ChequeoDesembolso[] => {
    const i = INFO_RIFAS[d.rifa];
    const e = est.entregas.get(d.rifa);
    const c = est.conciliaciones.get(d.rifa);
    const acta = e?.documentos.find((x) => x.tipo === "acta")?.subido;
    const reclamos = [...est.casos.values()].some((x) => x.rifa === d.rifa && x.estado !== "cerrado")
      || [...est.contracargos.values()].some((x) => x.rifa === d.rifa && x.estado === "por_responder");
    const lista: ChequeoDesembolso[] = [];
    const ch = (codigo: ChequeoDesembolso["codigo"], cumplido: boolean, fecha?: string, n?: number) => {
      const x: ChequeoDesembolso = { codigo, cumplido };
      if (fecha) x.fecha = fecha;
      if (n !== undefined) x.boleto = n;
      lista.push(x);
    };
    const res = resultadoDe(ctx, d.rifa);
    ch("sorteo_confirmado", !!res, res?.confirmado);
    ch("ganador_verificado", !!e?.verificado, e?.verificado?.cuando, res?.boleto);
    ch("acta_firmada", e?.estado === "cerrada" && !!acta, acta);
    ch("conciliacion", !c || conciliacionEstado(c) === "conciliado", est.corte);
    ch("sin_reclamos", !reclamos);
    ch("cuenta_verificada", !!i?.cuenta, i?.cuenta ? `${i.cuenta.verificada}T00:00:00-05:00` : undefined);
    return lista;
  };

  const buscarDesembolso = (id: string): DesembolsoInterno | undefined =>
    id.startsWith("RF-") ? est.desembolsos.get(id as IdRifa) : [...est.desembolsos.values()].find((d) => d.movimiento === id);

  // ── Devoluciones (también las pide A9) ──

  function crearDevolucion(s: Sesion, e: Parameters<RepositorioDinero["pedirDevolucion"]>[1]): FilaDevolucion | string {
    if (!ctx.rifas.has(e.rifa)) return "No encontramos la rifa.";
    if (e.destinatarios.length === 0 || e.destinatarios.some((x) => x.valor <= 0 || !ctx.usuarios.has(x.usuario))) {
      return "Revisa a quién se devuelve y el valor.";
    }
    const id = nuevoMovimiento(est);
    const total = e.destinatarios.reduce((t, x) => t + x.valor, 0);
    const r = reg({
      actor: persona(yo(s)), accion: "Pidió una devolución", pantalla: e.caso ? "A9" : "A7", rifa: e.rifa, usuario: e.destinatarios[0]?.usuario,
      detalle: `${id} · ${pesos(total)}${e.destinatarios.length > 1 ? ` a ${e.destinatarios.length} compradores` : ` · ${usuarioBreve(ctx, e.destinatarios[0]?.usuario ?? "US-100214").alias}`}`,
      extra: { tipo: "devolucion", motivo: textoMotivo(e.motivo.codigo), objetos: [id, ...(e.caso ? [e.caso] : []), `conciliacion:${e.rifa}`], historial: { "*": "Pidió la devolución" } },
    });
    const d: DevolucionInterna = {
      id, rifa: e.rifa, destinatarios: e.destinatarios.map((x) => ({ ...x })), motivo: { ...e.motivo }, pidio: { quien: yo(s), cuando: r.cuando },
      pedida: r.cuando, vence: sumarDiasHabiles(fechaDe(r.cuando), 3), estado: "por_aprobar", comision: 0,
    };
    if (e.caso) d.caso = e.caso;
    if (e.partida) {
      d.partida = e.partida;
      const p = est.conciliaciones.get(e.rifa)?.partidas.find((x) => x.id === e.partida);
      if (p) {
        p.estado = "explicada";
        p.nota = `Devolución ${id} en trámite`;
        p.devolucion = id;
      }
    }
    est.devoluciones.set(id, d);
    return filaDevolucion(d);
  }

  const partidaVisible = (p: PartidaInterna): Partida => {
    const acciones: AccionPartida[] = p.estado !== "abierta" ? [] : {
      pago_sin_boleto: ["pedir_devolucion", "abrir_caso", "marcar_explicada"] as AccionPartida[],
      boleto_sin_pago: ["anular_boleto", "abrir_caso", "marcar_explicada"] as AccionPartida[],
      cobro_duplicado: ["pedir_devolucion", "marcar_explicada"] as AccionPartida[],
      contracargo: ["marcar_explicada"] as AccionPartida[],
    }[p.tipo];
    const x: Partida = { id: p.id, movimientos: p.movimientos, usuario: usuarioBreve(ctx, p.usuario), tipo: p.tipo, detalle: p.detalle, valor: p.valor, estado: p.estado, acciones };
    if (p.boleto !== undefined) x.boleto = p.boleto;
    if (p.nota) x.nota = p.nota;
    if (p.caso) x.caso = p.caso;
    return x;
  };

  // ═════════════════════════════ Métodos ═════════════════════════════

  return {
    crearDevolucion,

    async colaFinanzas(token, f) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const pestana = f.pestana ?? "desembolsos";
      const r = resumen();
      const filtroRifa = (rifa: IdRifa, extra = "") => {
        const x = ctx.rifas.get(rifa);
        if (!x) return false;
        if (f.loteria && x.loteria !== f.loteria) return false;
        if (f.rifador && x.rifadorId !== f.rifador) return false;
        return coincide(`${x.id} ${x.nombre} ${x.rifador} ${extra}`, f.busqueda);
      };
      switch (pestana) {
        case "desembolsos": {
          const segmento = f.segmento ?? "abiertos";
          const filas = [...est.desembolsos.values()]
            .filter((d) => ({
              abiertos: d.estado !== "pagado", por_aprobar: d.estado === "por_aprobar" || d.estado === "aprobacion_1",
              retenidos: d.estado === "retenido", pagados: d.estado === "pagado",
            })[segmento])
            .filter((d) => filtroRifa(d.rifa, d.movimiento ?? ""))
            .map((d) => filaDesembolso(ctx, est, d))
            .filter((x) => !f.masDelUmbral || x.masDelUmbral)
            .sort((a, b) => {
              const [ra, va] = ordenDesembolso(a), [rb, vb] = ordenDesembolso(b);
              return ra - rb || va.localeCompare(vb);
            });
          return exito<ColaFinanzas>({ resumen: r, pestana, segmento, filas: paginar(filas, f.pagina, f.porPagina) });
        }
        case "conciliacion": {
          const filas = COLA_CONCILIACION.map((id) => est.conciliaciones.get(id)).filter((c): c is ConciliacionInterna => !!c)
            .filter((c) => filtroRifa(c.rifa)).map(filaConciliacion)
            .sort((a, b) => (a.estado === "con_diferencia" ? 0 : 1) - (b.estado === "con_diferencia" ? 0 : 1) || b.partidasAbiertas - a.partidasAbiertas);
          return exito<ColaFinanzas>({ resumen: r, pestana, filas: paginar(filas, f.pagina, f.porPagina) });
        }
        case "derechos": {
          const filas = colaDerechos().filter((id) => filtroRifa(id)).map(filaDerechos);
          return exito<ColaFinanzas>({ resumen: r, pestana, filas: paginar(filas, f.pagina, f.porPagina) });
        }
        case "comisiones":
          return exito<ColaFinanzas>({ resumen: r, pestana, informe: informeComisiones(f.periodo) });
        case "devoluciones": {
          const filas = [...est.devoluciones.values()]
            .filter((d) => filtroRifa(d.rifa, `${d.id} ${d.destinatarios.map((x) => ctx.usuarios.get(x.usuario)?.alias ?? "").join(" ")}`))
            .map(filaDevolucion)
            .sort((a, b) => {
              const ra = a.estado === "por_aprobar" || a.estado === "aprobacion_1" ? 0 : a.estado === "retenida" ? 1 : 2;
              const rb = b.estado === "por_aprobar" || b.estado === "aprobacion_1" ? 0 : b.estado === "retenida" ? 1 : 2;
              return ra - rb || (ra === 0 ? (a.vence ?? "").localeCompare(b.vence ?? "") : (b.pagada ?? "").localeCompare(a.pagada ?? ""));
            });
          return exito<ColaFinanzas>({ resumen: r, pestana, filas: paginar(filas, f.pagina, f.porPagina) });
        }
        case "contracargos": {
          const filas = [...est.contracargos.values()]
            .filter((c) => filtroRifa(c.rifa, `${c.id} ${ctx.usuarios.get(c.usuario)?.alias ?? ""}`))
            .sort((a, b) => (a.estado === "por_responder" ? 0 : 1) - (b.estado === "por_responder" ? 0 : 1) || a.vence.localeCompare(b.vence) || a.id.localeCompare(b.id))
            .map((c) => filaContracargo(c.id));
          const alerta = [...est.contracargos.values()].find((c) => c.estado === "por_responder" && c.alerta)?.alerta;
          return exito<ColaFinanzas>(alerta
            ? { resumen: r, pestana, filas: paginar(filas, f.pagina, f.porPagina), alerta }
            : { resumen: r, pestana, filas: paginar(filas, f.pagina, f.porPagina) });
        }
      }
    },

    async detalleDesembolso(token, id) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const d = buscarDesembolso(id);
      if (!d) return NO_ENCONTRADO("el desembolso");
      const i = info(d.rifa);
      const l = liquidacion(ctx, est, d.rifa);
      const r = ctx.rifas.get(d.rifa);
      const det: DetalleDesembolso = {
        ...filaDesembolso(ctx, est, d), liquidacion: l,
        cuenta: i.cuenta ?? { titular: r?.rifador ?? "", nit: i.nit, tipo: "ahorros", terminacion: "", verificada: "" },
        chequeos: chequeos(d), aprobacionesRequeridas: l.neto > UMBRAL_DESEMBOLSO_DOBLE ? 2 : 1,
        historial: historialDe(ctx, est.extras, [d.movimiento ?? "", `desembolso:${d.rifa}`, `entrega:${d.rifa}`, `sorteo:${d.rifa}`].filter(Boolean)),
        acciones: accionesDesembolso(s.sesion, d),
      };
      if (d.pidio) det.pidio = d.pidio;
      if (d.doble) det.doble = d.doble;
      if (d.sugerencia) det.sugerencia = d.sugerencia;
      return exito(det);
    },

    async detalleConciliacion(token, rifa) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const c = est.conciliaciones.get(rifa);
      if (!c) return NO_ENCONTRADO("la conciliación");
      const abiertas = partidasAbiertas(c);
      const conciliar: true | Bloqueo = bloqueoPorSesion(s.sesion, "finanzas.aprobar")
        ?? (abiertas > 0 ? { razon: "partidas_abiertas", cantidad: abiertas } : conciliacionEstado(c) === "conciliado" && c.conciliada ? { razon: "estado" } : true);
      const det: DetalleConciliacion = {
        ...filaConciliacion(c), corte: est.corte, clover: { ...c.clover },
        pasarela: { pagos: c.pasarela.pagos, valor: c.pasarela.valor, contracargos: { ...c.pasarela.contracargos }, neto: c.pasarela.valor - c.pasarela.contracargos.valor },
        lista: c.partidas.map(partidaVisible),
        historial: historialDe(ctx, est.extras, [`conciliacion:${rifa}`], 3),
        acciones: { conciliar },
      };
      if (c.sugerencia && abiertas > 0) det.sugerencia = c.sugerencia;
      return exito(det);
    },

    async detalleDerechos(token, rifa) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const x = ctx.rifas.get(rifa);
      if (!x || (!est.derechos.has(rifa) && !INFO_RIFAS[rifa])) return NO_ENCONTRADO("los derechos de la rifa");
      const f = filaDerechos(rifa);
      const d = est.derechos.get(rifa);
      const falta = Math.max(0, f.valor - f.consignado);
      const hoy = fechaDe(ctx.ahora());
      const quince = `${hoy.slice(0, 7)}-15`;
      const ultimoDia = sumarDias(`${sumarDias(`${hoy.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);
      const sinPermiso = bloqueoPorSesion(s.sesion, "finanzas.aprobar");
      const det: DetalleDerechos = {
        ...f, boletos: x.boletos, precio: x.precio, totalEmitido: x.boletos * x.precio, porcentaje: porcentajeVigente(est, "derechos"),
        pagos: d ? d.pagos.map((p) => ({ ...p })) : [], falta, proximoGiro: hoy <= quince ? quince : ultimoDia,
        historial: historialDe(ctx, est.extras, [`derechos:${rifa}`]),
        acciones: {
          pedirSaldo: sinPermiso ?? (f.estado === "pago_incompleto" ? true : { razon: "estado" }),
          verificar: sinPermiso ?? (f.estado === "por_verificar" ? true : f.estado === "pago_incompleto" ? { razon: "pago_incompleto", cantidad: falta } : { razon: "estado" }),
        },
      };
      if (d?.saldoPedido) det.saldoPedido = d.saldoPedido;
      if (d?.verificado) det.verificado = d.verificado;
      return exito(det);
    },

    async detalleDevolucion(token, id) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const d = est.devoluciones.get(id);
      if (!d) return NO_ENCONTRADO("la devolución");
      const r = ctx.rifas.get(d.rifa);
      let aprobar: true | Bloqueo = bloqueoPorSesion(s.sesion, "finanzas.devolver") ?? true;
      if (aprobar === true) {
        if (d.estado !== "por_aprobar" && d.estado !== "aprobacion_1") aprobar = { razon: "estado" };
        else if (d.pidio && d.pidio.quien === yo(s.sesion)) aprobar = { razon: "pidio_la_devolucion", quien: d.pidio.quien, cuando: d.pidio.cuando };
        else if (d.doble && !d.doble.segunda && d.doble.primera.quien === yo(s.sesion)) aprobar = { razon: "ya_aprobaste", quien: yo(s.sesion), cuando: d.doble.primera.cuando };
      }
      const det: DetalleDevolucion = {
        ...filaDevolucion(d),
        lista: d.destinatarios.map((x) => (x.boleto !== undefined ? { usuario: usuarioBreve(ctx, x.usuario), boleto: x.boleto, valor: x.valor } : { usuario: usuarioBreve(ctx, x.usuario), valor: x.valor })),
        boletos: d.destinatarios.length, precio: r?.precio ?? 0, comision: d.comision, motivo: d.motivo,
        pidio: { actor: d.pidio ? persona(d.pidio.quien) : { tipo: "sistema" }, cuando: d.pedida },
        historial: historialDe(ctx, est.extras, [d.id]),
        acciones: {
          aprobar,
          retener: bloqueoPorSesion(s.sesion, "finanzas.devolver") ?? (d.estado === "por_aprobar" || d.estado === "aprobacion_1" ? true : { razon: "estado" }),
        },
      };
      if (d.contexto) det.contexto = d.contexto;
      if (d.doble) det.doble = d.doble;
      if (d.retencion) det.retencion = d.retencion;
      if (d.caso) det.caso = d.caso;
      if (d.partida) det.partida = d.partida;
      return exito(det);
    },

    async detalleContracargo(token, id) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const c = est.contracargos.get(id);
      if (!c) return NO_ENCONTRADO("el contracargo");
      const sinPermiso = bloqueoPorSesion(s.sesion, "finanzas.aprobar");
      const det: DetalleContracargo = {
        ...filaContracargo(id), pago: { ...c.pago }, motivoBanco: c.motivoBanco, evidencias: c.evidencias.map((e) => ({ ...e })),
        historial: historialDe(ctx, est.extras, [id]),
        acciones: {
          responder: sinPermiso ?? (c.estado === "por_responder" ? true : { razon: "estado" }),
          aceptar: sinPermiso ?? (c.estado === "por_responder" ? true : { razon: "estado" }),
        },
      };
      if (c.alerta) det.alerta = c.alerta;
      if (c.respuesta) det.respuesta = c.respuesta;
      if (c.aceptado) det.aceptado = c.aceptado;
      return exito(det);
    },

    async descargarCortePasarela(token) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const filas = [...est.conciliaciones.values()].map((c) => [
        c.rifa, ctx.rifas.get(c.rifa)?.nombre ?? "", c.clover.boletos, c.clover.valor, c.pasarela.pagos, c.pasarela.valor,
        c.pasarela.contracargos.valor, diferencia(c), partidasAbiertas(c),
      ]);
      const contenido = csv([
        ["Corte de la pasarela", fechaHora(est.corte)],
        ["Generado", fechaHora(ctx.ahora()), "Pidió", s.sesion.persona.nombre],
        [],
        ["Id", "Rifa", "Boletos en Clover", "Valor en Clover", "Pagos aprobados", "Valor en la pasarela", "Contracargos", "Diferencia", "Partidas abiertas"],
        ...filas,
      ]);
      const nombre = `corte_pasarela_${fechaDe(est.corte)}.csv`;
      const r = reg({ actor: persona(yo(s.sesion)), accion: "Descargó el corte de la pasarela", pantalla: "A7", detalle: `${nombre} · ${filas.length} rifas`, extra: { tipo: "exportacion" } });
      return exito(archivo(nombre, "csv", contenido, filas.length, r.cuando, yo(s.sesion)), "Corte descargado. Queda en la bitácora.");
    },

    async exportarPartidas(token, rifa) {
      const s = ctx.exigir(token, "finanzas.ver", false);
      if (!s.ok) return s;
      const c = est.conciliaciones.get(rifa);
      if (!c) return NO_ENCONTRADO("la conciliación");
      const filas = c.partidas.map((p) => [p.movimientos.join(" y "), ctx.usuarios.get(p.usuario)?.alias ?? "", p.detalle, p.valor, p.estado, p.nota]);
      const contenido = csv([
        ["Partidas de", rifa, ctx.rifas.get(rifa)?.nombre ?? ""],
        ["Corte", fechaHora(est.corte), "Generado", fechaHora(ctx.ahora()), "Pidió", s.sesion.persona.nombre],
        [],
        ["Id", "Usuario", "Detalle", "Valor", "Estado", "Nota"],
        ...filas,
      ]);
      const nombre = `partidas_${rifa}_${fechaDe(ctx.ahora())}.csv`;
      const r = reg({ actor: persona(yo(s.sesion)), accion: "Exportó las partidas de una conciliación", pantalla: "A7", rifa, detalle: `${nombre} · ${filas.length} partidas`, extra: { tipo: "exportacion", objetos: [`conciliacion:${rifa}`] } });
      return exito(archivo(nombre, "csv", contenido, filas.length, r.cuando, yo(s.sesion)), "Partidas exportadas. Queda en la bitácora.");
    },

    // ── Desembolsos ──

    async pedirDesembolso(token, rifa) {
      const s = ctx.exigir(token, "finanzas.pedir");
      if (!s.ok) return s;
      const d = est.desembolsos.get(rifa);
      if (!d) return NO_ENCONTRADO("el desembolso de esta rifa");
      if (d.estado !== "por_pedir") {
        return falla("estado_invalido", d.estado === "retenido" && !d.retencionManual
          ? "Un desembolso se puede pedir cuando la entrega está cerrada."
          : "Este desembolso ya se pidió.");
      }
      const mv = nuevoMovimiento(est);
      const valor = liquidacion(ctx, est, rifa).neto;
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Pidió un desembolso", pantalla: "A7", rifa, detalle: `${mv} · ${pesos(valor)}`,
        extra: { tipo: "desembolso", objetos: [mv, `desembolso:${rifa}`], historial: { "*": "Pidió el desembolso" }, antes: "Estado: Por pedir", despues: "Estado: Por aprobar" },
      });
      d.movimiento = mv;
      d.estado = "por_aprobar";
      d.pidio = { quien: yo(s.sesion), cuando: r.cuando };
      d.vence = sumarDiasHabiles(fechaDe(r.cuando), 3);
      return exito(filaDesembolso(ctx, est, d), "Desembolso pedido. Lo aprueba otra persona. Queda en la bitácora.");
    },

    async aprobarDesembolso(token, id, entrada) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const d = buscarDesembolso(id);
      if (!d) return NO_ENCONTRADO("el desembolso");
      if (d.estado !== "por_aprobar" && d.estado !== "aprobacion_1") return falla("estado_invalido", "Este desembolso no está por aprobar.");
      if (!entregaCerrada(est, d.rifa)) return falla("estado_invalido", "Los pagos al rifador solo salen con la entrega cerrada.");
      const quien = yo(s.sesion);
      if (d.pidio && bloqueoDesembolso(d.pidio.quien, quien)) {
        return falla("separacion_funciones", "No puedes aprobarlo: tú lo pediste. Quien pide un desembolso no lo aprueba.");
      }
      if (entrada?.revisado !== true) return falla("estado_invalido", "Marca «Revisé el desglose y la cuenta de destino.»");
      const valor = liquidacion(ctx, est, d.rifa).neto;
      const cuenta = info(d.rifa).cuenta?.terminacion ?? "";
      const pagar = (cuando: string) => {
        d.estado = "pagado";
        d.pagado = cuando;
      };
      if (valor > UMBRAL_DESEMBOLSO_DOBLE) {
        const m = exigirMotivoAprobacion(entrada.motivo, "aprobar_desembolso");
        if (m || !entrada.motivo) return m ?? falla("motivo_requerido", "Elige un motivo de la lista.");
        if (!d.doble) {
          const r = reg({
            actor: persona(quien), accion: "Aprobó un desembolso (1 de 2)", pantalla: "A7", rifa: d.rifa, detalle: `${d.movimiento} · ${pesos(valor)}`,
            extra: { tipo: "desembolso", motivo: textoMotivo(entrada.motivo.codigo), objetos: [d.movimiento ?? ""], historial: { "*": "Aprobó (1 de 2)" }, antes: "Estado: Por aprobar · 0 de 2", despues: "Estado: Aprobación 1 de 2" },
          });
          d.doble = { accion: "desembolso_mayor", motivo: { ...entrada.motivo }, primera: { quien, cuando: r.cuando } };
          d.estado = "aprobacion_1";
          return exito(filaDesembolso(ctx, est, d), "Primera aprobación registrada. Falta la segunda, de otra persona. Queda en la bitácora.");
        }
        if (!puedeSegundaAprobacion(d.doble, quien)) {
          return falla("misma_persona", "Ya diste la primera aprobación. La segunda la da otra persona con permiso.");
        }
        const r = reg({
          actor: persona(quien), accion: "Aprobó un desembolso (2 de 2)", pantalla: "A7", rifa: d.rifa, detalle: `${d.movimiento} · ${pesos(valor)} · cuenta terminada en ${cuenta}`,
          extra: { tipo: "desembolso", motivo: textoMotivo(entrada.motivo.codigo), objetos: [d.movimiento ?? ""], historial: { "*": "Aprobó (2 de 2) · pagado" }, antes: "Estado: Aprobación 1 de 2", despues: "Estado: Pagado" },
        });
        d.doble.segunda = { quien, cuando: r.cuando };
        pagar(r.cuando);
      } else {
        const r = reg({
          actor: persona(quien), accion: "Aprobó un desembolso", pantalla: "A7", rifa: d.rifa, detalle: `${d.movimiento} · ${pesos(valor)} · cuenta terminada en ${cuenta}`,
          extra: { tipo: "desembolso", objetos: [d.movimiento ?? ""], historial: { "*": "Aprobó · pagado" }, antes: "Estado: Por aprobar", despues: "Estado: Pagado" },
        });
        pagar(r.cuando);
      }
      return exito(filaDesembolso(ctx, est, d), `Desembolso aprobado. Sale hoy a la cuenta terminada en ${cuenta}. Queda en la bitácora.`);
    },

    async retenerDesembolso(token, id, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const d = buscarDesembolso(id);
      if (!d) return NO_ENCONTRADO("el desembolso");
      const m = exigirMotivo(motivo, "retener_desembolso");
      if (m) return m;
      if (!["por_aprobar", "aprobacion_1", "por_pedir"].includes(d.estado)) return falla("estado_invalido", "Este desembolso no se puede retener ahora.");
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Retuvo un desembolso", pantalla: "A7", rifa: d.rifa, detalle: `${d.movimiento ?? d.rifa} · ${pesos(liquidacion(ctx, est, d.rifa).neto)}`,
        extra: { tipo: "desembolso", motivo: textoMotivo(motivo.codigo), objetos: [d.movimiento ?? "", `desembolso:${d.rifa}`], historial: { "*": "Retuvo el desembolso" } },
      });
      d.retencionManual = { motivo: { ...motivo }, quien: yo(s.sesion), cuando: r.cuando };
      d.previo = d.estado;
      d.estado = "retenido";
      return exito(filaDesembolso(ctx, est, d), "Desembolso retenido. Queda en la bitácora.");
    },

    async liberarDesembolso(token, id, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const d = buscarDesembolso(id);
      if (!d) return NO_ENCONTRADO("el desembolso");
      const m = exigirMotivo(motivo, "liberar_desembolso");
      if (m) return m;
      if (!d.retencionManual) return falla("estado_invalido", "Este desembolso no lo retuvo una persona.");
      reg({
        actor: persona(yo(s.sesion)), accion: "Liberó un desembolso", pantalla: "A7", rifa: d.rifa, detalle: `${d.movimiento ?? d.rifa}`,
        extra: { tipo: "desembolso", motivo: textoMotivo(motivo.codigo), objetos: [d.movimiento ?? "", `desembolso:${d.rifa}`], historial: { "*": "Liberó el desembolso" } },
      });
      delete d.retencionManual;
      d.estado = d.previo ?? "por_aprobar";
      delete d.previo;
      return exito(filaDesembolso(ctx, est, d), "Desembolso liberado. Queda en la bitácora.");
    },

    // ── Devoluciones ──

    async pedirDevolucion(token, entrada) {
      const sf = ctx.exigir(token, "finanzas.devolver");
      const s = sf.ok ? sf : ctx.exigir(token, "reclamos.resolver");
      if (!s.ok) return s;
      const m = exigirMotivo(entrada.motivo, "devolucion");
      if (m) return m;
      const f = crearDevolucion(s.sesion, entrada);
      if (typeof f === "string") return falla("estado_invalido", f);
      return exito(f, "Devolución pedida. La aprueban dos personas en Finanzas. Queda en la bitácora.");
    },

    async aprobarDevolucion(token, id, motivo) {
      const s = ctx.exigir(token, "finanzas.devolver");
      if (!s.ok) return s;
      const d = est.devoluciones.get(id);
      if (!d) return NO_ENCONTRADO("la devolución");
      if (d.estado !== "por_aprobar" && d.estado !== "aprobacion_1") return falla("estado_invalido", "Esta devolución no está por aprobar.");
      const quien = yo(s.sesion);
      if (d.pidio && d.pidio.quien === quien) return falla("separacion_funciones", "No puedes aprobarla: tú la pediste. La aprueban otras dos personas.");
      const m = exigirMotivo(motivo, "devolucion");
      if (m) return m;
      const total = d.destinatarios.reduce((t, x) => t + x.valor, 0);
      const det = `${d.id} · ${pesos(total)}${d.destinatarios.length > 1 ? ` a ${d.destinatarios.length} compradores` : ""}`;
      if (!d.doble) {
        const r = reg({
          actor: persona(quien), accion: "Aprobó una devolución (1 de 2)", pantalla: "A7", rifa: d.rifa, detalle: det,
          extra: { tipo: "devolucion", motivo: textoMotivo(motivo.codigo), objetos: [d.id], historial: { "*": "Aprobó (1 de 2)" }, antes: "Estado: Por aprobar · 0 de 2", despues: "Estado: Aprobación 1 de 2" },
        });
        d.doble = { accion: "devolver_dinero", motivo: { ...motivo }, primera: { quien, cuando: r.cuando } };
        d.estado = "aprobacion_1";
        return exito(filaDevolucion(d), "Primera aprobación registrada. Falta la segunda, de otra persona. Queda en la bitácora.");
      }
      if (!puedeSegundaAprobacion(d.doble, quien)) return falla("misma_persona", "Ya diste la primera aprobación. La segunda la da otra persona con permiso.");
      const r = reg({
        actor: persona(quien), accion: "Aprobó una devolución (2 de 2)", pantalla: "A7", rifa: d.rifa, detalle: det,
        extra: { tipo: "devolucion", motivo: textoMotivo(motivo.codigo), objetos: [d.id], historial: { "*": "Aprobó (2 de 2) · devuelta" }, antes: "Estado: Aprobación 1 de 2", despues: "Estado: Devuelta" },
      });
      d.doble.segunda = { quien, cuando: r.cuando };
      d.estado = "devuelta";
      d.pagada = fechaDe(r.cuando);
      // Efectos: la pasarela devuelve el dinero; la partida que explicaba se resuelve; en una rifa suspendida los boletos quedan anulados.
      const c = est.conciliaciones.get(d.rifa);
      if (c) {
        c.pasarela.valor -= total;
        c.pasarela.pagos = Math.max(0, c.pasarela.pagos - d.destinatarios.length);
        const p = c.partidas.find((x) => x.devolucion === d.id || x.id === d.partida);
        if (p) p.estado = "resuelta";
      }
      if (d.motivo.codigo === "rifa_suspendida") anularVendido(ctx, est, d.rifa, d.destinatarios.length);
      const caso = d.caso ? est.casos.get(d.caso) : undefined;
      if (caso && caso.estado === "esperando_finanzas") {
        caso.estado = "cerrado";
        caso.cierre = { quien, cuando: r.cuando, resultado: `Devolución ${d.id} pagada` };
      }
      return exito(filaDevolucion(d), "Devolución aprobada. Queda en la bitácora.");
    },

    async retenerDevolucion(token, id, motivo) {
      const s = ctx.exigir(token, "finanzas.devolver");
      if (!s.ok) return s;
      const d = est.devoluciones.get(id);
      if (!d) return NO_ENCONTRADO("la devolución");
      const m = exigirMotivo(motivo, "retener_devolucion");
      if (m) return m;
      if (d.estado !== "por_aprobar" && d.estado !== "aprobacion_1") return falla("estado_invalido", "Esta devolución no se puede retener ahora.");
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Retuvo una devolución", pantalla: "A7", rifa: d.rifa, detalle: d.id,
        extra: { tipo: "devolucion", motivo: textoMotivo(motivo.codigo), objetos: [d.id], historial: { "*": "Retuvo la devolución" } },
      });
      d.retencion = { motivo: { ...motivo }, quien: yo(s.sesion), cuando: r.cuando };
      d.estado = "retenida";
      return exito(filaDevolucion(d), "Devolución retenida. Queda en la bitácora.");
    },

    // ── Conciliación ──

    async anularBoleto(token, rifa, partida, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const c = est.conciliaciones.get(rifa);
      const p = c?.partidas.find((x) => x.id === partida);
      if (!c || !p) return NO_ENCONTRADO("la partida");
      const m = exigirMotivo(motivo, "anular_boleto");
      if (m) return m;
      if (p.estado !== "abierta" || p.tipo !== "boleto_sin_pago") return falla("estado_invalido", "Esta partida no tiene un boleto para anular.");
      const total = ctx.rifas.get(rifa)?.boletos ?? 100;
      reg({
        actor: persona(yo(s.sesion)), accion: "Anuló un boleto", pantalla: "A7", rifa, usuario: p.usuario,
        detalle: `N.º ${boleto(p.boleto ?? 0, total)} · ${p.id} · ${ctx.usuarios.get(p.usuario)?.alias ?? ""}`,
        extra: { tipo: "compra", motivo: textoMotivo(motivo.codigo), objetos: [`conciliacion:${rifa}`, p.id], historial: { "*": `Anuló el boleto N.º ${boleto(p.boleto ?? 0, total)}` } },
      });
      anularVendido(ctx, est, rifa);
      p.estado = "resuelta";
      p.nota = `Boleto anulado · ${textoMotivo(motivo.codigo)}`;
      return exito(partidaVisible(p), "Boleto anulado. Queda en la bitácora.");
    },

    async marcarPartidaExplicada(token, rifa, partida, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const c = est.conciliaciones.get(rifa);
      const p = c?.partidas.find((x) => x.id === partida);
      if (!c || !p) return NO_ENCONTRADO("la partida");
      const m = exigirMotivo(motivo, "partida_explicada");
      if (m) return m;
      if (p.estado !== "abierta") return falla("estado_invalido", "Esta partida ya no está abierta.");
      reg({
        actor: persona(yo(s.sesion)), accion: "Marcó como explicada una partida", pantalla: "A7", rifa, usuario: p.usuario,
        detalle: `${p.movimientos.join(" y ")} · ${ctx.usuarios.get(p.usuario)?.alias ?? ""}`,
        extra: { tipo: "compra", motivo: textoMotivo(motivo.codigo), objetos: [`conciliacion:${rifa}`, p.id], historial: { "*": `Marcó como explicada la partida de ${ctx.usuarios.get(p.usuario)?.alias ?? ""}` } },
      });
      p.estado = "explicada";
      p.nota = `${textoMotivo(motivo.codigo)} · ${motivo.detalle.trim()}`;
      return exito(partidaVisible(p), "Partida explicada. Queda en la bitácora.");
    },

    async conciliarRifa(token, rifa) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const c = est.conciliaciones.get(rifa);
      if (!c) return NO_ENCONTRADO("la conciliación");
      const abiertas = partidasAbiertas(c);
      if (abiertas > 0) return falla("estado_invalido", `Faltan ${abiertas} ${abiertas === 1 ? "partida" : "partidas"} por resolver.`);
      reg({
        actor: persona(yo(s.sesion)), accion: "Concilió una rifa", pantalla: "A7", rifa, detalle: `Diferencia ${pesos(diferencia(c))} explicada en ${c.partidas.length} partidas`,
        extra: { tipo: "compra", objetos: [`conciliacion:${rifa}`], historial: { "*": "Concilió la rifa" } },
      });
      c.conciliada = true;
      return exito(filaConciliacion(c), "Rifa conciliada. Queda en la bitácora.");
    },

    // ── Derechos ──

    async pedirSaldoDerechos(token, rifa, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const d = est.derechos.get(rifa);
      if (!d) return NO_ENCONTRADO("los derechos de la rifa");
      const m = exigirMotivo(motivo, "pedir_saldo_derechos");
      if (m) return m;
      if (d.estado !== "pago_incompleto") return falla("estado_invalido", "Esta rifa no tiene saldo pendiente.");
      const f = filaDerechos(rifa);
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Pidió el saldo de los derechos", pantalla: "A7", rifa, usuario: ctx.rifas.get(rifa)?.rifadorId,
        detalle: `Falta ${pesos(f.valor - f.consignado)} de ${pesos(f.valor)}`,
        extra: { tipo: "compra", motivo: textoMotivo(motivo.codigo), objetos: [`derechos:${rifa}`], historial: { "*": "Pidió el saldo" } },
      });
      d.saldoPedido = { quien: yo(s.sesion), cuando: r.cuando, motivo: { ...motivo } };
      return exito(filaDerechos(rifa), "Saldo pedido al rifador. Queda en la bitácora.");
    },

    async verificarPagoDerechos(token, rifa) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const d = est.derechos.get(rifa);
      if (!d) return NO_ENCONTRADO("los derechos de la rifa");
      if (d.estado === "pago_incompleto") {
        const f = filaDerechos(rifa);
        return falla("estado_invalido", `Falta ${pesos(f.valor - f.consignado)}.`);
      }
      if (d.estado !== "por_verificar") return falla("estado_invalido", "Este pago ya se verificó.");
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Verificó el pago de derechos", pantalla: "A7", rifa, detalle: `${d.pagos.map((p) => p.movimiento).join(", ")} · ${pesos(filaDerechos(rifa).valor)}`,
        extra: { tipo: "compra", objetos: [`derechos:${rifa}`], historial: { "*": "Verificó el pago" } },
      });
      d.estado = "verificado";
      d.verificado = { quien: yo(s.sesion), cuando: r.cuando };
      return exito(filaDerechos(rifa), "Pago verificado. Queda en la bitácora.");
    },

    // ── Contracargos ──

    async responderContracargo(token, id, evidencias) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const c = est.contracargos.get(id);
      if (!c) return NO_ENCONTRADO("el contracargo");
      if (c.estado !== "por_responder") return falla("estado_invalido", "Este contracargo ya se respondió.");
      const disponibles = new Set(c.evidencias.filter((e) => e.disponible).map((e) => e.codigo));
      if (evidencias.length === 0 || evidencias.some((e) => !disponibles.has(e))) return falla("estado_invalido", "Elige al menos una evidencia disponible.");
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Respondió un contracargo con evidencia", pantalla: "A7", rifa: c.rifa, usuario: c.usuario,
        detalle: `${c.id} · ${evidencias.length} evidencias`, extra: { tipo: "compra", objetos: [c.id], historial: { "*": "Respondió con evidencia" } },
      });
      c.estado = "respondido";
      c.respuesta = { quien: yo(s.sesion), cuando: r.cuando, evidencias: [...evidencias] };
      return exito(filaContracargo(id), "Contracargo respondido. Queda en la bitácora.");
    },

    async aceptarContracargo(token, id, motivo) {
      const s = ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const c = est.contracargos.get(id);
      if (!c) return NO_ENCONTRADO("el contracargo");
      const m = exigirMotivo(motivo, "aceptar_contracargo");
      if (m) return m;
      if (c.estado !== "por_responder") return falla("estado_invalido", "Este contracargo ya se respondió.");
      const total = ctx.rifas.get(c.rifa)?.boletos ?? 100;
      const r = reg({
        actor: persona(yo(s.sesion)), accion: "Aceptó un contracargo y anuló el boleto", pantalla: "A7", rifa: c.rifa, usuario: c.usuario,
        detalle: `${c.id} · N.º ${boleto(c.boleto, total)} · ${pesos(c.valor)}`,
        extra: { tipo: "compra", motivo: textoMotivo(motivo.codigo), objetos: [c.id, `conciliacion:${c.rifa}`], historial: { "*": "Aceptó el contracargo" } },
      });
      c.estado = "aceptado";
      c.aceptado = { quien: yo(s.sesion), cuando: r.cuando, motivo: { ...motivo } };
      anularVendido(ctx, est, c.rifa);
      const p = est.conciliaciones.get(c.rifa)?.partidas.find((x) => x.contracargo === c.id);
      if (p) p.estado = "resuelta";
      return exito(filaContracargo(id), "Contracargo aceptado y boleto anulado. Queda en la bitácora.");
    },
  };
}
