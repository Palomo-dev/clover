/**
 * A8 Entregas: del sorteo confirmado al acta firmada. Cerrar una entrega pasa la
 * rifa a «Premio entregado» y deja el desembolso listo para pedirse en A7 (los
 * pagos al rifador solo salen con la entrega cerrada).
 */
import type { Fecha, IdRifa, Sesion } from "../../tipos/comun";
import type {
  Bloqueo, CodigoGanador, CodigoRevisionEntrega, DetalleEntrega, EstadoEntrega, EstadoPremio, FilaEntrega, FiltroEntregas,
  PlazoDeclaracion, RepositorioDinero,
} from "../../tipos/dinero";
import { huellaDeEjemplo } from "../contexto";
import { textoMotivo } from "../../tipos/dinero";
import { boleto } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { DATOS_COMPRADORES, INFO_RIFAS } from "./datos";
import type { EntregaInterna, EstadoDinero } from "./estado";
import { sincronizarResultados } from "./estado";
import { liberarPorEntrega, liquidacion } from "./finanzas";
import { nuevoCaso, type crearReclamos } from "./reclamos";
import {
  bloqueoPorSesion, coincide, exigirMotivo, exito, falla, fechaDe, historialDe, ms, NO_ENCONTRADO, paginar, persona, registrar,
  numeroParametro, resultadoDe, rifaBreve, sumarDias, sumarDiasHabiles, sumarMeses, usuarioBreve,
} from "./util";

const ALFABETO = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** A-18: código de 8 caracteres «7K2M-Q9TD», determinista en los datos de ejemplo (en la API se guarda como huella). */
export function codigoGanadorDe(rifa: IdRifa, confirmado: string): string {
  const h = huellaDeEjemplo(`codigo-ganador|${rifa}|${confirmado}`);
  let c = "";
  for (let i = 0; i < 8; i++) c += ALFABETO[parseInt(h.slice(i * 2, i * 2 + 2), 16) % ALFABETO.length] ?? "X";
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

/** A-19: vencimiento de la declaración jurada: N días hábiles (con festivos) desde el día del acta. */
export function venceDeclaracion(acta: string, dias: number): Fecha {
  return sumarDiasHabiles(fechaDe(acta), dias);
}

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

  const hoy = () => fechaDe(ctx.ahora());

  /** A-17: estado del premio y fecha de prescripción (`plazo_reclamo_premio_meses`). */
  function premio(e: EntregaInterna): { estado?: EstadoPremio; prescribe?: Fecha } {
    const res = ctx.rifas.get(e.rifa)?.resultado;
    const meses = numeroParametro(ctx.parametros, "plazo_reclamo_premio_meses");
    if (!res || e.estado === "esperando_resultado" || meses === undefined) return {};
    const prescribe = sumarMeses(fechaDe(res.confirmado), meses);
    if (e.estado === "cerrada") return { estado: "entregado", prescribe };
    return { estado: hoy() > prescribe ? "prescrito" : "pendiente_por_reclamar", prescribe };
  }

  /** A-19: plazo de la declaración jurada desde el acta (`declaracion_jurada_dias_habiles`). */
  function plazo(e: EntregaInterna): PlazoDeclaracion | undefined {
    const acta = e.documentos.find((d) => d.tipo === "acta")?.subido;
    const dias = numeroParametro(ctx.parametros, "declaracion_jurada_dias_habiles");
    if (!acta || dias === undefined) return undefined;
    const vence = venceDeclaracion(acta, dias);
    const subida = e.documentos.find((d) => d.tipo === "declaracion")?.subido;
    const vencida = !subida && hoy() > vence;
    const p: PlazoDeclaracion = { dias, desde: acta, vence, vencida, rifaMarcada: vencida };
    const texto = ctx.parametros.declaracion_jurada_dias_habiles?.texto;
    if (texto) p.textoPlazo = texto;
    if (subida) p.subida = subida;
    return p;
  }

  /** A-18: el código se ve completo solo con `entregas.cerrar` (y nunca la autoridad). */
  function codigo(e: EntregaInterna, s: Sesion): CodigoGanador | undefined {
    const res = ctx.rifas.get(e.rifa)?.resultado;
    const p = premio(e);
    if (!res || !p.prescribe) return undefined;
    const valor = codigoGanadorDe(e.rifa, res.confirmado);
    const completo = s.persona.rol !== "fiscalizacion" && s.permisos.includes("entregas.cerrar");
    const c: CodigoGanador = {
      visible: completo ? valor : `••••-${valor.slice(5)}`, completo, generado: res.confirmado,
      vigenteHasta: p.prescribe, vencido: hoy() > p.prescribe,
    };
    const acta = e.documentos.find((d) => d.tipo === "acta")?.subido;
    if (acta) c.usado = acta;
    return c;
  }

  /** Deja una vez en la bitácora el premio prescrito (evento `entrega.prescrita`) y la declaración vencida. */
  function avisar(): void {
    for (const e of est.entregas.values()) {
      const p = premio(e);
      if (p.estado === "prescrito" && !e.avisos?.prescrito) {
        const r = reg({
          actor: { tipo: "sistema" }, accion: "Prescribió un premio", pantalla: "A8", rifa: e.rifa, usuario: ctx.rifas.get(e.rifa)?.resultado?.ganadorId,
          detalle: `entrega.prescrita · venció el ${p.prescribe ?? ""} sin reclamarse`,
          extra: { area: "Entregas", tipo: "entrega", objetos: [`entrega:${e.rifa}`], historial: { "*": "Prescribió el premio" } },
        });
        e.avisos = { ...e.avisos, prescrito: r.cuando };
      }
      const d = plazo(e);
      if (d?.vencida && !e.avisos?.declaracion) {
        const r = reg({
          actor: { tipo: "sistema" }, accion: "Venció el plazo de la declaración jurada", pantalla: "A8", rifa: e.rifa,
          usuario: ctx.rifas.get(e.rifa)?.rifadorId,
          detalle: `Venció el ${d.vence}; la rifa queda marcada para el rifador`,
          extra: { area: "Entregas", tipo: "entrega", objetos: [`entrega:${e.rifa}`], historial: { "*": "Venció el plazo de la declaración jurada" } },
        });
        e.avisos = { ...e.avisos, declaracion: r.cuando };
      }
    }
  }

  function fila(e: EntregaInterna): FilaEntrega {
    const res = resultadoDe(ctx, e.rifa);
    const f: FilaEntrega = { rifa: rifaBreve(ctx, e.rifa), estado: estadoVisible(ctx, e), pausada: e.pausada };
    const p = premio(e);
    if (p.estado) f.estadoPremio = p.estado;
    if (p.prescribe) f.prescribe = p.prescribe;
    if (plazo(e)?.vencida) f.declaracionVencida = true;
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
      avisar();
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
      avisar();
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
        const datos = DATOS_COMPRADORES[res.ganadorId];
        if (datos) det.ganadorDatos.datos = { ...datos };
      }
      const cod = codigo(e, s.sesion);
      if (cod) det.codigo = cod;
      const pl = plazo(e);
      if (pl) det.plazoDeclaracion = pl;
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
