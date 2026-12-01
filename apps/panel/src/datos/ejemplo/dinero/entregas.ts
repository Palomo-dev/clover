/**
 * A8 Entregas: del sorteo confirmado al acta firmada. Cerrar una entrega pasa la
 * rifa a «Premio entregado» y deja el desembolso listo para pedirse en A7 (los
 * pagos al rifador solo salen con la entrega cerrada).
 */
import type { IdRifa } from "../../tipos/comun";
import type {
  Bloqueo, CodigoRevisionEntrega, DetalleEntrega, EstadoEntrega, FilaEntrega, FiltroEntregas, RepositorioDinero,
} from "../../tipos/dinero";
import { textoMotivo } from "../../tipos/dinero";
import { boleto } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { INFO_RIFAS } from "./datos";
import type { EntregaInterna, EstadoDinero } from "./estado";
import { sincronizarResultados } from "./estado";
import { liberarPorEntrega, liquidacion } from "./finanzas";
import { nuevoCaso, type crearReclamos } from "./reclamos";
import {
  bloqueoPorSesion, coincide, exigirMotivo, exito, falla, fechaDe, historialDe, ms, NO_ENCONTRADO, paginar, persona, registrar,
  resultadoDe, rifaBreve, sumarDias, usuarioBreve,
} from "./util";

type Metodos = Pick<RepositorioDinero,
  "colaEntregas" | "detalleEntrega" | "cerrarEntrega" | "pedirCorreccion" | "abrirCasoIncumplimiento" | "escribirAlRifador">;

export function pendientesEntregas(est: EstadoDinero): number {
  return [...est.entregas.values()].filter((e) => e.estado !== "cerrada").length;
}

/** «Vencida» se calcula: una entrega abierta cuyo plazo ya pasó. */
function estadoVisible(ctx: Contexto, e: EntregaInterna): EstadoEntrega {
  if (e.estado === "cerrada" || e.estado === "esperando_resultado") return e.estado;
  if (e.vence && fechaDe(ctx.ahora()) > e.vence) return "vencida";
  return e.estado;
}

export function crearEntregas(ctx: Contexto, est: EstadoDinero, reclamos: ReturnType<typeof crearReclamos>): Metodos {
  const reg = (n: Parameters<typeof registrar>[2]) => registrar(ctx, est.extras, n);

  function fila(e: EntregaInterna): FilaEntrega {
    const res = resultadoDe(ctx, e.rifa);
    const f: FilaEntrega = { rifa: rifaBreve(ctx, e.rifa), estado: estadoVisible(ctx, e), pausada: e.pausada };
    if (res && e.estado !== "esperando_resultado") {
      if (res.ganadorId) f.ganador = usuarioBreve(ctx, res.ganadorId);
      f.boleto = res.boleto;
    }
    if (e.vence) f.vence = e.vence;
    if (e.agendada) f.agendada = e.agendada;
    if (e.alerta && est.casos.get(e.alerta)?.estado !== "cerrado") f.alerta = e.alerta;
    if (e.cerrada) f.cerrada = e.cerrada.cuando;
    return f;
  }

  const buscar = (rifa: IdRifa) => est.entregas.get(rifa);
  const documentosCompletos = (e: EntregaInterna) => e.documentos.every((d) => !!d.subido);

  return {
    async colaEntregas(token, f: FiltroEntregas) {
      const s = ctx.exigir(token, "entregas.ver", false);
      if (!s.ok) return s;
      sincronizarResultados(ctx, est);
      const pestana = f.pestana ?? "pendientes";
      const todas = [...est.entregas.values()];
      const filas = todas
        .filter((e) => (pestana === "pendientes" ? e.estado !== "cerrada" : pestana === "cerradas" ? e.estado === "cerrada" : true))
        .map(fila)
        .filter((x) => !f.vencidas || x.estado === "vencida")
        .filter((x) => !f.loteria || x.rifa.loteria === f.loteria)
        .filter((x) => !f.rifador || x.rifa.rifadorId === f.rifador)
        .filter((x) => coincide(`${x.rifa.id} ${x.rifa.nombre} ${x.rifa.rifador} ${x.ganador?.alias ?? ""} ${x.boleto ?? ""}`, f.busqueda))
        .sort((a, b) => {
          const rango = (x: FilaEntrega) => (x.estado === "cerrada" ? 3 : x.estado === "vencida" ? 0 : x.estado === "esperando_resultado" ? 2 : 1);
          return rango(a) - rango(b) || (rango(a) === 3 ? ms(b.cerrada ?? "") - ms(a.cerrada ?? "") : (a.vence ?? "").localeCompare(b.vence ?? ""));
        });
      const abiertas = todas.filter((e) => e.estado !== "cerrada");
      return exito({
        resumen: {
          pendientes: abiertas.length,
          vencidas: abiertas.filter((e) => estadoVisible(ctx, e) === "vencida").length,
          plazoDias: est.config.ajustes.find((a) => a.clave === "plazo_entrega")?.valor ?? 30,
          pestanas: { pendientes: abiertas.length, cerradas: todas.length - abiertas.length, todas: todas.length },
        },
        filas: paginar(filas, f.pagina, f.porPagina),
      });
    },

    async detalleEntrega(token, rifa) {
      const s = ctx.exigir(token, "entregas.ver", false);
      if (!s.ok) return s;
      sincronizarResultados(ctx, est);
      const e = buscar(rifa);
      const r = ctx.rifas.get(rifa);
      if (!e || !r) return NO_ENCONTRADO("la entrega");
      const i = INFO_RIFAS[rifa];
      const res = resultadoDe(ctx, rifa);
      const visible = estadoVisible(ctx, e);
      const abierta = visible !== "cerrada" && visible !== "esperando_resultado";
      const sinCerrar = bloqueoPorSesion(s.sesion, "entregas.cerrar");
      let cerrar: true | Bloqueo = sinCerrar ?? true;
      if (cerrar === true && (!abierta || !documentosCompletos(e) || e.pausada)) cerrar = { razon: "estado" };
      const det: DetalleEntrega = {
        ...fila(e),
        premio: {
          valor: r.premio, factura: i?.premio?.factura ?? "Por cargar", polizaHasta: sumarDias(fechaDe(r.sorteo), 61),
          lugar: i?.premio?.lugar ?? "Por definir",
        },
        documentos: e.documentos.map((d) => ({ ...d })),
        revision: e.revision.map((x) => ({ ...x })),
        seguimiento: e.seguimiento.map((x) => ({ ...x })),
        desembolso: { estado: est.desembolsos.get(rifa)?.estado ?? "retenido", valor: liquidacion(ctx, est, rifa).neto },
        historial: historialDe(ctx, est.extras, [`entrega:${rifa}`]),
        acciones: {
          cerrar,
          pedirCorreccion: sinCerrar ?? (abierta ? true : { razon: "estado" }),
          abrirCasoIncumplimiento: bloqueoPorSesion(s.sesion, "reclamos.resolver") ?? (abierta ? true : { razon: "estado" }),
          escribirAlRifador: sinCerrar ?? (visible !== "cerrada" ? true : { razon: "estado" }),
        },
      };
      if (i?.premio?.serial) det.premio.serial = { ...i.premio.serial };
      if (res?.ganadorId && e.verificado && e.estado !== "esperando_resultado") {
        det.ganadorDatos = { usuario: usuarioBreve(ctx, res.ganadorId), verificado: { ...e.verificado }, documentoCoincide: true, mayorDeEdad: true };
      }
      if (res && e.estado !== "esperando_resultado") {
        const { boleto: _b, ganadorId: _g, ...visible } = res;
        void _b; void _g;
        det.resultado = visible;
      }
      if (e.declaracion) det.declaracion = e.declaracion;
      if (e.sugerencia && abierta) det.sugerencia = e.sugerencia;
      if (e.reclamo) det.reclamo = { id: e.reclamo.id, usuario: usuarioBreve(ctx, e.reclamo.usuario), asunto: e.reclamo.asunto };
      if (e.correccion) det.correccion = e.correccion;
      return exito(det);
    },

    async cerrarEntrega(token, rifa, entrada) {
      const s = ctx.exigir(token, "entregas.cerrar");
      if (!s.ok) return s;
      const e = buscar(rifa);
      if (!e) return NO_ENCONTRADO("la entrega");
      if (e.estado === "cerrada") return falla("estado_invalido", "Esta entrega ya está cerrada.");
      if (e.estado === "esperando_resultado") return falla("estado_invalido", "El sorteo está por confirmar en Sorteos.");
      if (e.pausada) return falla("estado_invalido", "La entrega está pausada por una alerta de fraude.");
      if (!documentosCompletos(e)) return falla("estado_invalido", "Faltan documentos: el acta, la declaración juramentada o la foto.");
      if (entrada?.revisado !== true) return falla("estado_invalido", "Marca «Revisé el acta, la declaración juramentada y la foto.»");
      for (const x of e.revision) {
        const v = entrada.revision?.[x.codigo];
        if (v !== undefined) x.marcado = v;
      }
      const sinMarcar: CodigoRevisionEntrega[] = e.revision.filter((x) => !x.marcado).map((x) => x.codigo);
      const res = resultadoDe(ctx, rifa);
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Cerró una entrega", pantalla: "A8", rifa, usuario: res?.ganadorId,
        detalle: `${ctx.rifas.get(rifa)?.nombre ?? rifa}${res ? ` · boleto N.º ${boleto(res.boleto, ctx.rifas.get(rifa)?.boletos)}` : ""}${sinMarcar.length ? ` · ${sinMarcar.length} casilla sin marcar` : ""}`,
        extra: { tipo: "entrega", objetos: [`entrega:${rifa}`], historial: { "*": "Cerró la entrega" }, antes: "Estado: Acta por revisar", despues: "Estado: Premio entregado" },
      });
      e.estado = "cerrada";
      e.cerrada = { cuando: r.cuando, quien: s.sesion.persona.clave };
      const ultimo = e.seguimiento.at(-1);
      if (ultimo) {
        ultimo.hecho = true;
        ultimo.cuando = r.cuando;
      }
      const rf = ctx.rifas.get(rifa);
      if (rf) rf.estado = "premio_entregado";
      liberarPorEntrega(est, rifa);
      return exito({ fila: fila(e), sinMarcar }, "Entrega cerrada. Queda en la bitácora.");
    },

    async pedirCorreccion(token, rifa, motivo) {
      const s = ctx.exigir(token, "entregas.cerrar");
      if (!s.ok) return s;
      const e = buscar(rifa);
      if (!e) return NO_ENCONTRADO("la entrega");
      const m = exigirMotivo(motivo, "pedir_correccion");
      if (m) return m;
      if (e.estado === "cerrada" || e.estado === "esperando_resultado") return falla("estado_invalido", "Esta entrega no admite correcciones.");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Pidió una corrección de la entrega", pantalla: "A8", rifa, usuario: ctx.rifas.get(rifa)?.rifadorId,
        detalle: `${ctx.rifas.get(rifa)?.rifador ?? ""} · fecha límite ${e.vence ? e.vence.split("-").reverse().join("/") : "sin fecha"}`,
        extra: { tipo: "entrega", motivo: textoMotivo(motivo.codigo), objetos: [`entrega:${rifa}`], historial: { "*": "Pidió una corrección" } },
      });
      e.correccion = { quien: s.sesion.persona.clave, cuando: r.cuando, motivo: { ...motivo } };
      if (e.estado !== "vencida") e.estado = "correccion_pedida";
      return exito(fila(e), "Corrección pedida. Queda en la bitácora.");
    },

    async abrirCasoIncumplimiento(token, rifa, motivo) {
      const s = ctx.exigir(token, "reclamos.resolver");
      if (!s.ok) return s;
      const e = buscar(rifa);
      const r = ctx.rifas.get(rifa);
      if (!e || !r) return NO_ENCONTRADO("la entrega");
      const m = exigirMotivo(motivo, "caso_incumplimiento");
      if (m) return m;
      if (e.estado === "cerrada") return falla("estado_invalido", "La entrega ya está cerrada.");
      const c = nuevoCaso(ctx, est, s.sesion, {
        asunto: `Incumplimiento de entrega · ${r.nombre}`, usuario: r.rifadorId, papel: "rifador", rifa, motivo, pantalla: "A8",
        objetos: [`entrega:${rifa}`],
      });
      return exito(reclamos.filaCaso(c), `Caso ${c.id} abierto. Queda en la bitácora.`);
    },

    async escribirAlRifador(token, rifa, mensaje) {
      const s = ctx.exigir(token, "entregas.cerrar");
      if (!s.ok) return s;
      const r = ctx.rifas.get(rifa);
      if (!buscar(rifa) || !r) return NO_ENCONTRADO("la entrega");
      if (!mensaje?.trim()) return falla("estado_invalido", "Escribe el mensaje.");
      reg({
        actor: persona(s.sesion.persona.clave), accion: "Escribió al rifador", pantalla: "A8", rifa, usuario: r.rifadorId,
        detalle: `${r.rifador} · ${mensaje.trim().slice(0, 80)}`, extra: { tipo: "entrega", objetos: [`entrega:${rifa}`], historial: { "*": "Escribió al rifador" } },
      });
      return exito(undefined, "Mensaje enviado al rifador. Queda en la bitácora.");
    },
  };
}
