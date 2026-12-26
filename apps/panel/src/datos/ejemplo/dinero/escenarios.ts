import type { Escenario } from "../escenarios";

const motivo = (codigo: string, detalle: string) => ({ codigo, detalle });

/**
 * Escenarios del grupo «dinero» para llegar a estados del diseño que solo se alcanzan
 * con acciones (acciones reales del repositorio, con las personas que tocan).
 */
export const ESCENARIOS_DINERO: Record<string, Escenario> = {
  /** A7 · «Aprobación 1 de 2» que da Camila en una devolución: sus botones quedan bloqueados. Ir a /finanzas?pestana=devoluciones&id=MV-004819. */
  "a7-devolucion-1-de-2": async ({ repo, tokenDe }) => {
    await repo.aprobarDevolucion(await tokenDe("crios"), "MV-004819", motivo("cobro_duplicado", "Cobro duplicado confirmado con la pasarela."));
  },
  /** A7 · desembolso de RF-00144 aprobado (2 de 2) y pagado: segmento «Pagados». */
  "a7-desembolso-pagado": async ({ repo, tokenDe }) => {
    await repo.aprobarDesembolso(await tokenDe("crios"), "MV-004812", { revisado: true, motivo: motivo("entrega_cerrada_conciliado", "") });
  },
  /** A7 · RF-00151 conciliada: se anula el N.º 0092 y la partida de juanca88 pasa a devolución. */
  "a7-conciliada": async ({ repo, tokenDe }) => {
    const t = await tokenDe("crios");
    await repo.anularBoleto(t, "RF-00151", "MV-004803", motivo("pasarela_rechazo", "La pasarela rechazó el pago a las 20:31."));
    await repo.pedirDevolucion(t, { rifa: "RF-00151", destinatarios: [{ usuario: "US-100552", valor: 150_000 }], motivo: motivo("pago_sin_boleto", "Pago aprobado sin boleto: la reserva venció."), partida: "MV-004801" });
    await repo.conciliarRifa(t, "RF-00151");
  },
  /** A7 · RF-00151 sin partidas abiertas: lista para conciliar. */
  "a7-por-conciliar": async ({ repo, tokenDe }) => {
    const t = await tokenDe("crios");
    await repo.anularBoleto(t, "RF-00151", "MV-004803", motivo("pasarela_rechazo", "La pasarela rechazó el pago a las 20:31."));
    await repo.pedirDevolucion(t, { rifa: "RF-00151", destinatarios: [{ usuario: "US-100552", valor: 150_000 }], motivo: motivo("pago_sin_boleto", "Pago aprobado sin boleto: la reserva venció."), partida: "MV-004801" });
  },
  /** A7 · desembolso de RF-00147 y devolución de RF-00151 retenidos por Camila Ríos. */
  "a7-retenidos-a-mano": async ({ repo, tokenDe }) => {
    const t = await tokenDe("crios");
    await repo.retenerDesembolso(t, "MV-004809", motivo("investigacion_fraude", "Espero la decisión del caso CS-0424 antes de pagar."));
    await repo.retenerDevolucion(t, "MV-004819", motivo("otro", "Confirmo con la pasarela cuál de los dos cobros se devuelve."));
  },
  /** A8 · entrega de RF-00143 cerrada: la rifa pasa a «Premio entregado» y el desembolso queda «Por pedir». */
  "a8-entrega-cerrada": async ({ repo, tokenDe }) => {
    await repo.cerrarEntrega(await tokenDe("agomez"), "RF-00143", { revisado: true, revision: { serial_factura: true } });
  },
  /** A9 · alerta CS-0423 decidida: k.hoyos22 bloqueada y la entrega de RF-00153 pausada. */
  "a9-cuenta-bloqueada": async ({ repo, tokenDe }) => {
    await repo.decidirAlerta(await tokenDe("agomez"), "CS-0423", {
      decision: "bloquear_una", cuenta: "US-104512", pausarEntrega: "RF-00153",
      motivo: motivo("cuentas_duplicadas", "Mismo documento terminado en 4821 y mismo dispositivo que karen.h."),
    });
  },
  /** A9 · todo resuelto por Andrea Gómez: casos respondidos, alertas descartadas y bloqueos mantenidos. */
  "a9-al-dia": async ({ repo, tokenDe }) => {
    const t = await tokenDe("agomez");
    const ids = async (pestana: "casos" | "alertas" | "bloqueos") => {
      const r = await repo.colaReclamos(t, { pestana, segmento: "abiertos", porPagina: 100 });
      return r.ok ? r.valor.filas.elementos.map((f) => f.id) : [];
    };
    for (const id of await ids("casos")) await repo.resolverCaso(t, id, { resolucion: "responder", respuesta: "Hola. Revisamos tu caso y ya quedó resuelto." });
    for (const id of await ids("alertas")) await repo.decidirAlerta(t, id, { decision: "descartar", motivo: motivo("resuelto_en_otro_caso", "Se revisó junto con las demás alertas del día.") });
    for (const id of await ids("bloqueos")) await repo.resolverBloqueoChat(t, id, { levantar: false, proponerAdvertencia: false });
  },
  /** A11 · A-14: ventas suspendidas por Camila Ríos y la reanudación pedida (espera la segunda aprobación de Daniel Cárdenas). */
  "a11-ventas-suspendidas": async ({ repo, tokenDe }) => {
    const t = await tokenDe("crios");
    await repo.suspenderVentas(t, motivo("falla_pasarela", "La pasarela no confirma pagos desde las 10:30."));
    await repo.proponerCambioConfiguracion(t, { objeto: { tipo: "ventas" }, nuevo: false, vigenteDesde: "2026-12-04", motivo: motivo("otro", "La pasarela volvió a confirmar los pagos.") });
  },
  /** A11 · A-14: ventas suspendidas por Camila Ríos, sin pedir todavía que se reanuden. */
  "a11-suspendidas-sin-pedir": async ({ repo, tokenDe }) => {
    await repo.suspenderVentas(await tokenDe("crios"), motivo("falla_pasarela", "La pasarela no confirma pagos desde las 10:30."));
  },
  /** A11 · el cambio de la pasarela aprobado por Daniel Cárdenas (queda programado para el 01/01/2027). */
  "a11-cambio-aprobado": async ({ repo, tokenDe }) => {
    await repo.aprobarCambioConfiguracion(await tokenDe("dcardenas"), "CF-0007", { leido: true });
  },
};
