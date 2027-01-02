/**
 * A7 (finanzas) y A8 (entregas) contra el módulo «dinero y entrega» de la API
 * (`/admin/finanzas/*`, `/admin/entregas/*`; docs/api/CAMBIOS.md del 01/12/2026 y
 * backend/app/modulos/dinero_entrega/ENTREGA.md).
 *
 * Esas rutas todavía no tienen `response_model`: la forma sale del código del módulo
 * (la de `tipos/dinero.ts` en snake_case). Por eso aquí se lee con cuidado (`J`, campo
 * por campo) y lo que no viene queda vacío, nunca inventado.
 *
 * Lo que el módulo no tiene lo dice: nunca se completa con datos de ejemplo.
 */
import type { Actor, ClavePersona, EventoHistorial, Fecha, IdCaso, IdMovimiento, IdRifa, IdUsuario, Motivo, Pagina, Resultado } from "../tipos/comun";
import type {
  AccionPartida, Bloqueo, ColaEntregas, ColaFinanzas, CuentaDestino, DestinatarioDevolucion, DetalleContracargo,
  DetalleConciliacion, DetalleDesembolso, DetalleDevolucion, DetalleEntrega, DocumentoEntrega, EstadoEntrega,
  FilaCaso, FilaConciliacion, FilaContracargo, FilaDesembolso, FilaDevolucion, FilaEntrega, Liquidacion, Partida,
  PestanaEntregas, Retencion, RevisionEntrega, RifaBreve, UsuarioBreve,
} from "../tipos/dinero";
import type { EnvioRespuesta, RepositorioDinero, RevisionContracargo } from "../tipos/dinero";
import { EQUIPO } from "../ejemplo/equipo";
import type { RepositorioEntregasServidor } from "../tipos/servidor";
import type { OpcionesPedido } from "./cliente";
import { hecho, imagenesDe, si, sinRuta, type Nucleo } from "./comun";
import { accionLegible, aBogota, fechaDe, loteriaDe, porcentajeDe } from "./mapeo";

/** Cómo va la identidad de quien ganó mientras no está verificada. */
const SIN_VERIFICAR: Record<string, string> = { en_revision: "En revisión", rechazada: "Rechazada: la tiene que repetir", en_persona: "Se revisa en persona, al entregar" };

/** Un objeto JSON cualquiera de la API. */
export type J = Record<string, unknown>;

const obj = (v: unknown): J | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as J) : null);
const lista = (v: unknown): J[] => (Array.isArray(v) ? v.map((x) => obj(x)).filter((x): x is J => x !== null) : []);
const texto = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const numero = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
const fecha = (v: unknown): Fecha | undefined => (texto(v) ? fechaDe(v as string) : undefined);
const fechaHora = (v: unknown): string | undefined => aBogota(texto(v));

const CLAVES_EQUIPO = new Set<string>(EQUIPO.map((p) => p.clave));

/** `{id, clave, nombre}` de la API → clave del equipo (o el nombre, si no es del equipo). */
export function claveDe(p: unknown): ClavePersona {
  const x = obj(p);
  const clave = texto(x?.clave);
  if (clave && CLAVES_EQUIPO.has(clave)) return clave as ClavePersona;
  return (texto(x?.nombre) ?? clave ?? "") as ClavePersona;
}

export function actorDe(p: unknown): Actor {
  const x = obj(p);
  const clave = texto(x?.clave);
  if (clave && CLAVES_EQUIPO.has(clave)) return { tipo: "persona", clave: clave as ClavePersona };
  if (!x || x.tipo === "sistema" || (!clave && !texto(x.nombre))) return { tipo: "sistema" };
  return { tipo: "externo", nombre: texto(x.nombre) ?? clave ?? "" };
}

export function usuarioBreve(u: unknown): UsuarioBreve {
  const x = obj(u) ?? {};
  return { id: (texto(x.codigo) ?? texto(x.id) ?? "") as IdUsuario, alias: texto(x.alias) ?? "", nombre: texto(x.nombre) };
}

export function rifaBreve(r: unknown): RifaBreve {
  const x = obj(r) ?? {};
  const moneda = texto(x.moneda);
  return {
    id: (texto(x.codigo) ?? "") as IdRifa,
    nombre: texto(x.nombre) ?? texto(x.codigo) ?? "",
    rifadorId: (texto(x.rifador_codigo) ?? texto(x.rifador_id) ?? "") as IdUsuario,
    rifador: texto(x.rifador) ?? "",
    loteria: loteriaDe(texto(x.loteria)),
    sorteo: fechaHora(x.sorteo) ?? "",
    ...(moneda && moneda !== "COP" ? { moneda } : {}),
  };
}

/** `true` o `{razon, quien?, cuando?, cantidad?}` → acción del panel. Lo que no viene queda bloqueado por estado. */
export function accion(v: unknown): true | Bloqueo {
  if (v === true) return true;
  const x = obj(v);
  if (!x) return { razon: "estado" };
  return {
    razon: (texto(x.razon) ?? "estado") as Bloqueo["razon"],
    quien: x.quien ? claveDe(x.quien) : undefined,
    cuando: fechaHora(x.cuando),
    cantidad: numero(x.cantidad),
  };
}

export function motivo(v: unknown): Motivo {
  const x = obj(v) ?? {};
  return { codigo: texto(x.codigo) ?? "otro", detalle: texto(x.detalle) ?? texto(x.texto) ?? "" };
}

export function historial(v: unknown): EventoHistorial[] {
  return lista(v).map((h) => ({ cuando: fechaHora(h.cuando) ?? "", actor: actorDe(h.actor), accion: accionLegible(texto(h.accion) ?? "") }));
}

// ───────────────────────────── A8 · Entregas ─────────────────────────────

/** «2027-01-04 12:00-15:00» (fecha y franja) → inicio de la franja con la zona de Bogotá. */
function agendada(v: unknown): string | undefined {
  const m = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/.exec(texto(v) ?? "");
  return m ? `${m[1]}T${m[2]}:00-05:00` : undefined;
}

export function filaEntrega(x: J): FilaEntrega {
  const premio = obj(x.estado_premio);
  const declaracion = obj(x.declaracion);
  const cual = obj(x.premio);
  const combo = obj(x.combo);
  return {
    ...(combo && cual ? { cual: { id: texto(cual.id) ?? "", orden: numero(cual.orden) ?? 0, de: numero(combo.total) ?? 0, nombre: texto(cual.nombre) ?? "" } } : {}),
    rifa: rifaBreve(x.rifa),
    estado: (texto(x.estado) ?? "esperando_resultado") as EstadoEntrega,
    ganador: x.ganador ? usuarioBreve(x.ganador) : undefined,
    boleto: numero(x.boleto),
    vence: fecha(x.vence),
    agendada: agendada(x.agendada),
    alerta: texto(x.alerta) as IdCaso | undefined,
    pausada: x.pausada === true,
    cerrada: fechaHora(x.cerrada),
    estadoPremio: (texto(premio?.codigo) as FilaEntrega["estadoPremio"]) ?? undefined,
    prescribe: fecha(x.plazo_reclamo),
    declaracionVencida: declaracion ? declaracion.vencida === true : undefined,
  };
}

/** Los premios de un combo y cuál es este. Con un solo premio, nada. */
function comboDe(x: J): Pick<DetalleEntrega, "combo"> {
  const c = obj(x.combo);
  if (!c) return {};
  return {
    combo: {
      texto: texto(c.texto) ?? "",
      ayuda: texto(c.ayuda) ?? "",
      entregados: numero(c.entregados) ?? 0,
      total: numero(c.total) ?? 0,
      premios: lista(c.premios).map((p) => ({
        id: texto(p.id) ?? "",
        orden: numero(p.orden) ?? 0,
        nombre: texto(p.nombre) ?? "",
        valor: numero(p.valor) ?? 0,
        estado: texto(p.estado_texto) ?? "",
        validado: p.estado === "validada",
        ...(fecha(p.vence) ? { vence: fecha(p.vence) as string } : {}),
        vencida: p.vencida === true,
      })),
    },
  };
}

const PASO_VIVIENDA: Record<string, "hecho" | "ahora" | "falta"> = { hecho: "hecho", actual: "ahora" };

function viviendaDe(v: unknown): Pick<DetalleEntrega, "vivienda"> {
  const x = obj(v);
  if (!x) return {};
  const pr = obj(x.prorroga);
  const venceNuevo = fecha(pr?.vence_nuevo);
  const razon = texto(pr?.razon);
  return {
    vivienda: {
      pasos: lista(x.pasos).map((p) => {
        const detalle = texto(p.detalle);
        return { texto: texto(p.texto) ?? "", estado: PASO_VIVIENDA[texto(p.estado) ?? ""] ?? "falta", ...(detalle ? { detalle } : {}) };
      }),
      ...(pr ? { prorroga: { sePuede: pr.se_puede === true, ...(razon ? { razon } : {}), dias: numero(pr.dias) ?? 0, ...(venceNuevo ? { venceNuevo } : {}) } } : {}),
      prorrogas: lista(x.prorrogas).map((p) => {
        const mot = texto(p.motivo) ?? texto(obj(p.motivo)?.texto);
        const por = texto(obj(p.por)?.nombre);
        return { dias: numero(p.dias) ?? 0, ...(mot ? { motivo: mot } : {}), ...(por ? { por } : {}) };
      }),
    },
  };
}

const TIPOS_DOCUMENTO = new Set(["acta", "declaracion", "foto"]);

export function detalleEntrega(x: J): DetalleEntrega {
  const fila = filaEntrega(x);
  const gd = obj(x.ganador_datos);
  const verificado = obj(gd?.verificado);
  const res = obj(x.resultado);
  const premio = obj(x.premio) ?? {};
  const desembolso = obj(x.desembolso);
  const correccion = obj(x.correccion);
  const acciones = obj(x.acciones) ?? {};
  const pausa = obj(x.pausa);
  const cierre = accion(acciones.cerrar);
  // Detener, reanudar y dar más plazo piden el mismo permiso que cerrar.
  const maneja = cierre === true || !["sin_permiso", "solo_lectura"].includes(cierre.razon);
  const sigue = maneja && !["cerrada", "esperando_resultado", "prescrito"].includes(texto(x.estado) ?? "");
  const abrirCon = (d: J) => {
    const archivo = !maneja || !d.subido ? undefined : d.tipo === "acta" ? "acta_entrega" : texto(d.referencia);
    return archivo ? { archivo } : {};
  };
  const documentos: DocumentoEntrega[] = lista(x.documentos)
    .filter((d) => TIPOS_DOCUMENTO.has(texto(d.tipo) ?? ""))
    .map((d) => ({ tipo: d.tipo as DocumentoEntrega["tipo"], formato: d.tipo === "foto" ? "JPG" : "PDF", subido: fechaHora(d.subido), ...abrirCon(d) }));
  const revision: RevisionEntrega[] = lista(x.revision).map((r) => ({
    codigo: r.codigo as RevisionEntrega["codigo"],
    texto: texto(r.texto) ?? "",
    marcado: r.marcado === true,
  }));
  return {
    ...fila,
    ganadorDatos:
      gd && gd.usuario
        ? {
            usuario: usuarioBreve(gd.usuario),
            verificado: { cuando: fechaHora(verificado?.cuando) ?? "", ...(verificado?.quien ? { quien: claveDe(verificado.quien) } : {}) },
            ...(verificado?.cuando ? {} : { sinVerificar: SIN_VERIFICAR[texto(obj(gd.verificacion)?.resultado) ?? ""] ?? "Por verificar" }),
            ...(typeof gd.documento_coincide === "boolean" ? { documentoCoincide: gd.documento_coincide } : {}),
            ...(typeof gd.mayor_de_edad === "boolean" ? { mayorDeEdad: gd.mayor_de_edad } : {}),
            ...(lista(gd.imagenes).length ? { imagenes: imagenesDe(gd.imagenes) } : {}),
            // A-05: la API todavía no expone al panel el registro del jugador (BRECHAS-api.md).
          }
        : undefined,
    resultado: texto(res?.premio_mayor)
      ? {
          premioMayor: texto(res?.premio_mayor) ?? "",
          serie: texto(res?.serie) ?? "",
          cifras: numero(res?.cifras) ?? 0,
          numero: texto(res?.numero) ?? "",
          confirmado: fechaHora(res?.confirmado) ?? "",
          confirmadoPor: claveDe(res?.confirmado_por),
          fuentes: 2,
        }
      : undefined,
    premio: {
      valor: numero(premio.valor) ?? 0,
      factura: "",
      serial: texto(premio.serial) ? { etiqueta: "Serial", valor: texto(premio.serial) as string } : undefined,
      polizaHasta: texto(premio.poliza_hasta) ?? "",
      lugar: texto(premio.lugar) ?? "",
    },
    documentos,
    revision,
    // En el detalle, `declaracion` es el texto de la declaración del rifador (pisa el objeto de la fila).
    declaracion: texto(x.declaracion),
    seguimiento: lista(x.seguimiento).map((p) => ({ texto: texto(p.texto) ?? "", cuando: fechaHora(p.cuando), hecho: p.hecho === true })),
    // Sin liquidación todavía no hay desembolso: se muestra retenido y en $ 0.
    desembolso: desembolso
      ? { estado: (texto(desembolso.estado) ?? "retenido") as DetalleEntrega["desembolso"]["estado"], valor: numero(desembolso.valor) ?? 0 }
      : { estado: "retenido", valor: 0 },
    correccion: correccion
      ? { quien: claveDe(correccion.quien), cuando: fechaHora(correccion.cuando) ?? "", motivo: motivo(correccion.motivo) }
      : undefined,
    ...comboDe(x),
    ...viviendaDe(x.vivienda),
    ...(lista(x.comprobaciones).length ? { comprobaciones: lista(x.comprobaciones).map((c) => ({ texto: texto(c.texto) ?? "", cumple: c.cumple === true })) } : {}),
    ...(lista(x.mensajes).length
      ? { mensajes: lista(x.mensajes).map((m) => ({ texto: texto(m.texto) ?? "", quien: texto(obj(m.quien)?.nombre) ?? texto(m.quien) ?? "", cuando: fechaHora(m.cuando) ?? "" })) }
      : {}),
    ...(texto(obj(x.incumplimiento)?.caso)
      ? { incumplimiento: { caso: texto(obj(x.incumplimiento)?.caso) as IdCaso, ...(fechaHora(obj(x.incumplimiento)?.abierto_en) ? { cuando: fechaHora(obj(x.incumplimiento)?.abierto_en) as string } : {}) } }
      : {}),
    ...(pausa ? { pausa: { ...(fechaHora(pausa.desde) ? { desde: fechaHora(pausa.desde) as string } : {}), motivo: texto(pausa.motivo) ?? "" } } : {}),
    historial: historial(x.historial),
    acciones: {
      decidirGanador: accion(acciones.decidir_verificacion),
      cerrar: cierre,
      ...(sigue && !pausa ? { pausar: true as const } : {}),
      ...(sigue && pausa ? { reanudar: true as const } : {}),
      ...(sigue && obj(obj(x.vivienda)?.prorroga)?.se_puede === true ? { darPlazo: true as const } : {}),
      pedirCorreccion: accion(acciones.pedir_correccion),
      abrirCasoIncumplimiento: accion(acciones.abrir_caso_incumplimiento),
      // Le escribe quien puede cerrar entregas, mientras no esté cerrada. El servidor lo vuelve a comprobar.
      escribirAlRifador: cierre !== true && (cierre.razon === "sin_permiso" || cierre.razon === "solo_lectura") ? cierre : x.estado === "cerrada" ? { razon: "estado" } : true,
    },
  };
}

// ───────────────────────────── A7 · Desembolsos ─────────────────────────────

function retencion(v: unknown): Retencion | undefined {
  const x = obj(v);
  if (!x) return undefined;
  if (x.causa === "manual") return { causa: "manual", motivo: motivo(x.motivo), quien: claveDe(x.quien), cuando: fechaHora(x.cuando) ?? "" };
  if (x.causa === "sorteo") return { causa: "sorteo" };
  // «prescrito» (A-17) no tiene causa propia en el panel: se muestra como entrega vencida en la fecha de prescripción.
  if (x.causa === "prescrito") return { causa: "entrega", venceEntrega: fecha(x.prescrito_en) ?? "", vencida: true };
  return { causa: "entrega", venceEntrega: fecha(x.vence_entrega) ?? "", vencida: x.vencida === true };
}

export function filaDesembolso(x: J): FilaDesembolso {
  return {
    rifa: rifaBreve(x.rifa),
    movimiento: texto(x.movimiento) as IdMovimiento | undefined,
    estado: (texto(x.estado) ?? "retenido") as FilaDesembolso["estado"],
    valor: numero(x.valor) ?? 0,
    vence: fecha(x.vence),
    retencion: retencion(x.retencion),
    pagado: fechaHora(x.pagado),
    masDelUmbral: x.mas_del_umbral === true,
  };
}

function cuenta(v: unknown): CuentaDestino {
  const x = obj(v) ?? {};
  const tipo = texto(x.tipo);
  return {
    titular: texto(x.titular) ?? "",
    nit: texto(x.nit) ?? "",
    tipo: (tipo === "corriente" || tipo === "ahorros" ? tipo : "") as CuentaDestino["tipo"],
    terminacion: texto(x.terminacion) ?? "",
    verificada: x.verificada === true ? (fecha(x.verificada_en) ?? "") : "",
  };
}

/** Porcentajes de la liquidación: los de `/parametros` (en %). */
export interface PorcentajesDinero {
  comision: number;
  derechos: number;
}

export function detalleDesembolso(x: J, pct: PorcentajesDinero): DetalleDesembolso {
  const fila = filaDesembolso(x);
  const l = obj(x.liquidacion) ?? {};
  const doble = obj(x.doble);
  const pidio = obj(x.pidio);
  const acciones = obj(x.acciones) ?? {};
  const boletos = numero(l.boletos) ?? 0;
  const precio = numero(l.precio) ?? 0;
  const devolucionComision = numero(l.devolucion_comision) ?? 0;
  const devolucionDerechos = numero(l.devolucion_derechos) ?? 0;
  const premioComprado = numero(l.premio_que_compro_clover) ?? 0;
  const saldosOtrasRifas = numero(l.saldos_de_otras_rifas) ?? 0;
  const liquidacion: Liquidacion = {
    boletos,
    precio,
    totalEmitido: numero(l.total_emitido) ?? boletos * precio,
    vendidos: numero(l.vendidos) ?? 0,
    vendido: numero(l.vendido) ?? 0,
    recaudadoPasarela: numero(l.recaudado_pasarela) ?? null,
    conciliado: l.conciliado === true,
    comisionPorcentaje: pct.comision,
    // Solo lo que se descuenta aquí: si la pagó por adelantado, ya salió de su bolsillo.
    comision: Math.max(0, (numero(l.comision_causada) ?? 0) - ((numero(l.comision_pagada) ?? 0) - devolucionComision)),
    pasarelaPorcentaje: porcentajeDe(texto(l.pasarela_porcentaje)),
    pasarela: numero(l.pasarela) ?? 0,
    contracargosYDevoluciones: numero(l.contracargos_y_devoluciones) ?? 0,
    neto: numero(l.neto) ?? fila.valor,
    derechos: { porcentaje: pct.derechos, valor: numero(l.derechos_pagados) || (numero(l.derechos_causados) ?? 0) },
    ...(devolucionDerechos > 0 ? { devolucionDerechos } : {}),
    ...(devolucionComision > 0 ? { devolucionComision } : {}),
    ...(premioComprado > 0 ? { premioComprado } : {}),
    ...(saldosOtrasRifas > 0 ? { saldosOtrasRifas } : {}),
    ...(l.aplica_derechos === false ? { aplicaDerechos: false } : {}),
  };
  const requeridas = numero(x.aprobaciones_requeridas) === 2 ? 2 : 1;
  return {
    ...fila,
    liquidacion,
    cuenta: cuenta(x.cuenta),
    chequeos: lista(x.chequeos).map((c) => ({
      codigo: c.codigo as DetalleDesembolso["chequeos"][number]["codigo"],
      cumplido: c.cumplido === true,
      fecha: fechaHora(c.fecha),
    })),
    pidio: pidio ? { quien: claveDe(pidio.quien), cuando: fechaHora(pidio.cuando) ?? "" } : undefined,
    doble: doble
      ? {
          accion: "desembolso_mayor",
          motivo: motivo(doble.motivo),
          primera: { quien: claveDe(obj(doble.primera)?.quien), cuando: fechaHora(obj(doble.primera)?.cuando) ?? "" },
          segunda: obj(doble.segunda) ? { quien: claveDe(obj(doble.segunda)?.quien), cuando: fechaHora(obj(doble.segunda)?.cuando) ?? "" } : undefined,
        }
      : undefined,
    aprobacionesRequeridas: requeridas,
    historial: historial(x.historial),
    acciones: { pedir: accion(acciones.pedir), aprobar: accion(acciones.aprobar), retener: accion(acciones.retener), liberar: accion(acciones.liberar) },
  };
}

// ───────────────────────────── A7 · Conciliación ─────────────────────────────

export function filaConciliacion(x: J): FilaConciliacion {
  return {
    rifa: rifaBreve(x.rifa),
    estado: x.estado === "conciliado" ? "conciliado" : "con_diferencia",
    diferencia: numero(x.diferencia) ?? 0,
    boletos: numero(x.boletos) ?? 0,
    pagos: numero(x.pagos) ?? 0,
    partidas: numero(x.partidas) ?? 0,
    partidasAbiertas: numero(x.partidas_abiertas) ?? 0,
  };
}

export function partida(x: J): Partida {
  return {
    id: (texto(x.id) ?? "") as IdMovimiento,
    movimientos: [],
    usuario: usuarioBreve(x.usuario),
    tipo: (texto(x.tipo) ?? "pago_sin_boleto") as Partida["tipo"],
    boleto: numero(x.boleto),
    detalle: texto(x.detalle) ?? "",
    valor: numero(x.valor) ?? 0,
    estado: (texto(x.estado) ?? "abierta") as Partida["estado"],
    nota: texto(x.nota),
    caso: texto(x.caso) as IdCaso | undefined,
    acciones: (Array.isArray(x.acciones) ? x.acciones : []).filter((a): a is AccionPartida => typeof a === "string"),
  };
}

export function detalleConciliacion(x: J): DetalleConciliacion {
  const clover = obj(x.clover) ?? {};
  const pasarela = obj(x.pasarela) ?? {};
  const cc = obj(pasarela.contracargos) ?? {};
  return {
    ...filaConciliacion(x),
    corte: fechaHora(x.corte) ?? "",
    clover: { boletos: numero(clover.boletos) ?? 0, valor: numero(clover.valor) ?? 0 },
    pasarela: {
      pagos: numero(pasarela.pagos) ?? 0,
      valor: numero(pasarela.valor) ?? 0,
      contracargos: { cantidad: numero(cc.cantidad) ?? 0, valor: numero(cc.valor) ?? 0 },
      neto: numero(pasarela.neto) ?? 0,
    },
    lista: lista(x.lista).map(partida),
    historial: historial(x.historial),
    acciones: { conciliar: accion(obj(x.acciones)?.conciliar) },
  };
}

// ───────────────────────────── A7 · Devoluciones ─────────────────────────────

export function filaDevolucion(x: J): FilaDevolucion {
  return {
    id: (texto(x.id) ?? "") as IdMovimiento,
    rifa: rifaBreve(x.rifa),
    estado: (texto(x.estado) ?? "por_aprobar") as FilaDevolucion["estado"],
    valor: numero(x.valor) ?? 0,
    destinatarios: numero(x.destinatarios) ?? 0,
    primerDestinatario: usuarioBreve(x.primer_destinatario),
    vence: fecha(x.vence),
    pagada: fecha(x.pagada),
  };
}

export function detalleDevolucion(x: J): DetalleDevolucion {
  const pidio = obj(x.pidio) ?? {};
  const doble = obj(x.doble);
  const ret = obj(x.retencion);
  const acciones = obj(x.acciones) ?? {};
  const destinatarios: DestinatarioDevolucion[] = lista(x.lista).map((d) => ({ usuario: usuarioBreve(d.usuario), boleto: numero(d.boleto), valor: numero(d.valor) ?? 0 }));
  return {
    ...filaDevolucion(x),
    lista: destinatarios,
    boletos: numero(x.boletos) ?? 0,
    precio: numero(x.precio) ?? 0,
    comision: numero(x.comision) ?? 0,
    motivo: motivo(x.motivo),
    contexto: texto(x.contexto) ?? texto(x.texto),
    pidio: { actor: actorDe(pidio.actor), cuando: fechaHora(pidio.cuando) ?? "" },
    doble: doble
      ? {
          accion: "devolver_dinero",
          motivo: motivo(x.motivo),
          primera: { quien: claveDe(obj(doble.primera)?.quien), cuando: fechaHora(obj(doble.primera)?.cuando) ?? "" },
          segunda: obj(doble.segunda) ? { quien: claveDe(obj(doble.segunda)?.quien), cuando: fechaHora(obj(doble.segunda)?.cuando) ?? "" } : undefined,
        }
      : undefined,
    retencion: ret ? { motivo: motivo(ret.motivo), quien: claveDe(ret.quien), cuando: fechaHora(ret.cuando) ?? "" } : undefined,
    caso: texto(x.caso) as IdCaso | undefined,
    partida: texto(x.partida) as IdMovimiento | undefined,
    historial: historial(x.historial),
    acciones: { aprobar: accion(acciones.aprobar), retener: accion(acciones.retener) },
  };
}

// ───────────────────────────── A7 · Contracargos ─────────────────────────────

export function filaContracargo(x: J): FilaContracargo {
  const boletos = Array.isArray(x.boletos) ? x.boletos.filter((n): n is number => typeof n === "number") : [];
  const revision = texto(x.revision) as RevisionContracargo | undefined;
  return {
    id: (texto(x.id) ?? "") as IdMovimiento,
    rifa: rifaBreve(x.rifa),
    usuario: usuarioBreve(x.usuario),
    boleto: numero(x.boleto) ?? boletos[0] ?? 0,
    ...(boletos.length > 1 ? { boletos } : {}),
    ...(revision ? { revision } : {}),
    valor: numero(x.valor) ?? 0,
    estado: (texto(x.estado) ?? "por_responder") as FilaContracargo["estado"],
    recibido: fechaHora(x.recibido) ?? "",
    vence: fecha(x.vence) ?? "",
  };
}

export function detalleContracargo(x: J): DetalleContracargo {
  const pago = obj(x.pago) ?? {};
  const resp = obj(x.respuesta);
  const acep = obj(x.aceptado);
  const acciones = obj(x.acciones) ?? {};
  return {
    ...filaContracargo(x),
    pago: {
      cuando: fechaHora(pago.cuando) ?? "",
      nominativoA: texto(pago.nominativo_a) ?? "",
      // Ninguna pasarela nos dice si el banco verificó el pago: se muestra «—», no «Sin verificación».
    },
    motivoBanco: texto(x.motivo_banco) ?? "",
    evidencias: lista(x.evidencias).map((e) => ({ codigo: e.codigo as DetalleContracargo["evidencias"][number]["codigo"], texto: texto(e.texto) ?? "", disponible: e.disponible === true })),
    respuesta: resp
      ? { quien: claveDe(resp.quien), cuando: fechaHora(resp.cuando) ?? "", evidencias: (Array.isArray(resp.evidencias) ? resp.evidencias : []) as DetalleContracargo["evidencias"][number]["codigo"][], envio: (texto(resp.envio) ?? "guardada") as EnvioRespuesta, ...si("enviadaEn", fechaHora(resp.enviada_en)) }
      : undefined,
    respuestaLlegaAlBanco: x.respuesta_llega_al_banco === true,
    aceptado: acep ? { quien: claveDe(acep.quien), cuando: fechaHora(acep.cuando) ?? "", motivo: motivo(acep.motivo) } : undefined,
    historial: historial(x.historial),
    acciones: { responder: accion(acciones.responder), aceptar: accion(acciones.aceptar) },
  };
}

// ───────────────────────────── Operaciones del repositorio ─────────────────────────────

type Falla = Extract<Resultado, { ok: false }>;

export interface DependenciasDinero {
  get<T>(token: string, ruta: string, consulta?: OpcionesPedido["consulta"]): Promise<T>;
  pedir<T>(metodo: "POST" | "DELETE", ruta: string, token: string, o?: { cuerpo?: unknown; consulta?: OpcionesPedido["consulta"] }): Promise<T>;
  /** Escritura: sesión de la API + pedido + Resultado con el mensaje de la API. */
  escribir<T>(token: string, fn: () => Promise<Resultado<T>>): Promise<Resultado<T>>;
  /** Lectura: devuelve el resultado o la falla (sin sesión, sin permiso, error de la API). */
  leer<T>(token: string, fn: () => Promise<T>): Promise<Resultado<T>>;
  porcentajes(): Promise<PorcentajesDinero>;
  ahora(): Promise<string>;
}

const r = (id: string) => encodeURIComponent(id);
const pagina = <T>(p: J, mapear: (x: J) => T, porPagina: number): Pagina<T> => ({
  elementos: lista(p.items).map(mapear),
  total: numero(p.total) ?? 0,
  pagina: numero(p.pagina) ?? 1,
  porPagina: numero(p.por_pagina) ?? porPagina,
});
const motivoCuerpo = (m: Motivo) => ({ motivo_codigo: m.codigo, motivo_detalle: m.detalle.trim() });

export function operacionesDinero(d: DependenciasDinero): Pick<
  RepositorioDinero,
  | "colaFinanzas" | "detalleDesembolso" | "detalleConciliacion" | "detalleDevolucion" | "detalleContracargo"
  | "pedirDesembolso" | "aprobarDesembolso" | "retenerDesembolso" | "liberarDesembolso" | "pedirDevolucion"
  | "aprobarDevolucion" | "retenerDevolucion" | "anularBoleto" | "marcarPartidaExplicada" | "conciliarRifa"
  | "responderContracargo" | "aceptarContracargo" | "colaEntregas" | "detalleEntrega" | "cerrarEntrega"
  | "pedirCorreccion" | "abrirCasoIncumplimiento"
> {
  /** El desembolso se pide en la API con el código de la rifa; el panel usa el `MV-…`. */
  const rifaDeMovimiento = new Map<string, string>();
  async function rifaDelDesembolso(token: string, id: string): Promise<string> {
    if (id.startsWith("RF-")) return id;
    const conocida = rifaDeMovimiento.get(id);
    if (conocida) return conocida;
    for (const segmento of ["abiertos", "por_aprobar", "retenidos", "pagados"]) {
      const p = await d.get<J>(token, "/admin/finanzas/desembolsos", { segmento, q: id, por_pagina: 100 });
      for (const f of lista(p.items)) {
        const mv = texto(f.movimiento);
        const rf = texto(obj(f.rifa)?.codigo);
        if (mv && rf) rifaDeMovimiento.set(mv, rf);
      }
      const rf = rifaDeMovimiento.get(id);
      if (rf) return rf;
    }
    return id;
  }
  const recordar = (x: J) => {
    const mv = texto(x.movimiento);
    const rf = texto(obj(x.rifa)?.codigo);
    if (mv && rf) rifaDeMovimiento.set(mv, rf);
    return x;
  };

  const ops: ReturnType<typeof operacionesDinero> = {
    // ── A7 · cola y detalles
    async colaFinanzas(token, filtro) {
      const pestana = filtro.pestana ?? "desembolsos";
      // El servidor entrega máximo 100 filas por página.
      const porPagina = Math.min(100, filtro.porPagina ?? 8);
      return d.leer(token, async (): Promise<ColaFinanzas> => {
        // El resumen del servidor es lento: va a la vez que las filas y no antes.
        const segmento = filtro.segmento ?? "abiertos";
        const hoja = { pagina: filtro.pagina ?? 1, por_pagina: porPagina };
        const consulta = {
          desembolsos: { ...hoja, q: filtro.busqueda, segmento, mas_del_umbral: filtro.masDelUmbral ? true : undefined, loteria: filtro.loteria, rifador: filtro.rifador },
          devoluciones: { ...hoja, q: filtro.busqueda },
          conciliacion: { ...hoja, q: filtro.busqueda, loteria: filtro.loteria, rifador: filtro.rifador },
          contracargos: { ...hoja, q: filtro.busqueda, loteria: filtro.loteria, rifador: filtro.rifador },
          derechos: null,
          comisiones: null,
        }[pestana];
        const [x, p] = await Promise.all([
          d.get<J>(token, "/admin/finanzas/resumen"),
          consulta ? d.get<J>(token, `/admin/finanzas/${pestana}`, consulta) : Promise.resolve<J>({}),
        ]);
        const pes = obj(x.pestanas) ?? {};
        const seg = obj(x.segmentos) ?? {};
        const resumen: ColaFinanzas["resumen"] = {
          pendientes: numero(x.pendientes) ?? 0,
          partidasAbiertas: numero(x.partidas_abiertas) ?? 0,
          desembolsosPorAprobar: numero(x.desembolsos_por_aprobar) ?? 0,
          corte: { cuando: fechaHora(obj(x.corte)?.cuando) ?? "" },
          pestanas: {
            conciliacion: numero(pes.conciliacion) ?? 0,
            derechos: numero(pes.derechos) ?? null,
            comisiones: numero(pes.comisiones) ?? null,
            desembolsos: numero(pes.desembolsos) ?? 0,
            devoluciones: numero(pes.devoluciones) ?? 0,
            contracargos: numero(pes.contracargos) ?? 0,
          },
          segmentos: {
            abiertos: numero(seg.abiertos) ?? 0,
            por_aprobar: numero(seg.por_aprobar) ?? 0,
            retenidos: numero(seg.retenidos) ?? 0,
            pagados: numero(seg.pagados) ?? 0,
            ...(numero(seg.solos) !== undefined ? { solos: numero(seg.solos) as number } : {}),
          },
        };
        if (pestana === "desembolsos") {
          lista(p.items).forEach(recordar);
          return { resumen, pestana, segmento, filas: pagina(p, filaDesembolso, porPagina) };
        }
        if (pestana === "conciliacion") return { resumen, pestana, filas: pagina(p, filaConciliacion, porPagina) };
        if (pestana === "devoluciones") return { resumen, pestana, filas: pagina(p, filaDevolucion, porPagina) };
        if (pestana === "contracargos") return { resumen, pestana, filas: pagina(p, filaContracargo, porPagina) };
        // «Derechos» y «Comisiones» son tablas completas: las filas salen de `libroFinanzas`.
        return { resumen, pestana: "libro", cual: pestana };
      });
    },

    async detalleDesembolso(token, id) {
      return d.leer(token, async () => {
        const x = recordar(await d.get<J>(token, `/admin/finanzas/desembolsos/${r(await rifaDelDesembolso(token, id))}`));
        return detalleDesembolso(x, await d.porcentajes());
      });
    },

    async detalleConciliacion(token, rifa) {
      return d.leer(token, async () => detalleConciliacion(await d.get<J>(token, `/admin/finanzas/conciliacion/${r(rifa)}`)));
    },

    async detalleDevolucion(token, id) {
      return d.leer(token, async () => detalleDevolucion(await d.get<J>(token, `/admin/finanzas/devoluciones/${r(id)}`)));
    },

    async detalleContracargo(token, id) {
      return d.leer(token, async () => detalleContracargo(await d.get<J>(token, `/admin/finanzas/contracargos/${r(id)}`)));
    },

    // ── A7 · desembolsos
    async pedirDesembolso(token, rifa) {
      return d.escribir(token, async () => {
        const x = recordar(await d.pedir<J>("POST", `/admin/finanzas/desembolsos/${r(rifa)}/solicitud`, token));
        return { ok: true, valor: filaDesembolso(x), mensaje: texto(x.mensaje) ?? "Pediste el desembolso. Queda en la bitácora." };
      });
    },

    async aprobarDesembolso(token, id, entrada) {
      return d.escribir(token, async () => {
        const rifa = await rifaDelDesembolso(token, id);
        const det = recordar(await d.get<J>(token, `/admin/finanzas/desembolsos/${r(rifa)}`));
        const cuerpo = { revisado: entrada.revisado, ...(entrada.motivo ? motivoCuerpo(entrada.motivo) : {}) };
        // Sobre el umbral, la segunda aprobación es la doble aprobación genérica (`desembolso.aprobar_mayor`).
        const codigoDoble = texto(obj(det.doble)?.aprobacion);
        if (det.estado === "aprobacion_1" && codigoDoble) {
          await d.pedir<J>("POST", `/admin/aprobaciones/${r(codigoDoble)}/aprobacion`, token, { cuerpo: { nota: entrada.motivo?.detalle?.trim() || null } });
          const x = recordar(await d.get<J>(token, `/admin/finanzas/desembolsos/${r(rifa)}`));
          return { ok: true, valor: filaDesembolso(x), mensaje: "Segunda aprobación registrada. El desembolso sale al banco." };
        }
        const x = recordar(await d.pedir<J>("POST", `/admin/finanzas/desembolsos/${r(rifa)}/aprobacion`, token, { cuerpo }));
        const fila = filaDesembolso(x);
        return { ok: true, valor: fila, mensaje: fila.estado === "aprobacion_1" ? "Aprobación 1 de 2 registrada. Falta la segunda." : "Desembolso aprobado. Queda en la bitácora." };
      });
    },

    async retenerDesembolso(token, id, m) {
      return d.escribir(token, async () => {
        const x = recordar(await d.pedir<J>("POST", `/admin/finanzas/desembolsos/${r(await rifaDelDesembolso(token, id))}/retencion`, token, { cuerpo: motivoCuerpo(m) }));
        return { ok: true, valor: filaDesembolso(x), mensaje: "Desembolso retenido. Queda en la bitácora." };
      });
    },

    async liberarDesembolso(token, id, m) {
      return d.escribir(token, async () => {
        const x = recordar(await d.pedir<J>("DELETE", `/admin/finanzas/desembolsos/${r(await rifaDelDesembolso(token, id))}/retencion`, token, { consulta: motivoCuerpo(m) }));
        return { ok: true, valor: filaDesembolso(x), mensaje: "Desembolso liberado. Queda en la bitácora." };
      });
    },

    // ── A7 · devoluciones
    async pedirDevolucion(token, entrada) {
      // La API pide la devolución desde la partida de conciliación (o por tipo, con los uuid de los boletos).
      if (!entrada.partida) {
        const falla: Falla = {
          ok: false,
          error: "estado_invalido",
          mensaje: "Con la API, por ahora la devolución se pide desde la partida de la conciliación (o la abre el sistema).",
        };
        return falla;
      }
      const partidaId = entrada.partida;
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/finanzas/conciliacion/${r(entrada.rifa)}/partidas/${r(partidaId)}/devolucion`, token, { cuerpo: motivoCuerpo(entrada.motivo) });
        const dev = texto(lista(x.lista).find((p) => p.id === partidaId)?.devolucion);
        if (dev) return { ok: true, valor: filaDevolucion(await d.get<J>(token, `/admin/finanzas/devoluciones/${r(dev)}`)), mensaje: "Devolución pedida. Faltan dos aprobaciones." };
        const lista1 = await d.get<J>(token, "/admin/finanzas/devoluciones", { q: entrada.rifa, por_pagina: 1 });
        const primera = lista(lista1.items)[0];
        if (!primera) return { ok: false, error: "estado_invalido", mensaje: "La API no devolvió la devolución creada." };
        return { ok: true, valor: filaDevolucion(primera), mensaje: "Devolución pedida. Faltan dos aprobaciones." };
      });
    },

    async aprobarDevolucion(token, id, m) {
      return d.escribir(token, async () => {
        const det = await d.get<J>(token, `/admin/finanzas/devoluciones/${r(id)}`);
        const codigoDoble = texto(obj(det.doble)?.aprobacion);
        if (det.estado === "aprobacion_1" && codigoDoble) {
          await d.pedir<J>("POST", `/admin/aprobaciones/${r(codigoDoble)}/aprobacion`, token, { cuerpo: { nota: m.detalle.trim() || null } });
          return { ok: true, valor: filaDevolucion(await d.get<J>(token, `/admin/finanzas/devoluciones/${r(id)}`)), mensaje: "Segunda aprobación registrada. La devolución sale a la pasarela." };
        }
        const x = await d.pedir<J>("POST", `/admin/finanzas/devoluciones/${r(id)}/aprobacion`, token, { cuerpo: { ...motivoCuerpo(m), nota: m.detalle.trim() || null } });
        return { ok: true, valor: filaDevolucion(x), mensaje: "Aprobación 1 de 2 registrada. Falta la segunda." };
      });
    },

    async retenerDevolucion(token, id, m) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/finanzas/devoluciones/${r(id)}/retencion`, token, { cuerpo: motivoCuerpo(m) });
        return { ok: true, valor: filaDevolucion(x), mensaje: "Devolución retenida. Queda en la bitácora." };
      });
    },

    // ── A7 · conciliación
    async anularBoleto(token, rifa, partidaId, m) {
      return accionPartida(token, rifa, partidaId, "anulacion", m, "Boleto anulado. Queda en la bitácora.");
    },

    async marcarPartidaExplicada(token, rifa, partidaId, m) {
      return accionPartida(token, rifa, partidaId, "explicacion", m, "Partida marcada como explicada. Queda en la bitácora.");
    },

    async conciliarRifa(token, rifa) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/finanzas/conciliacion/${r(rifa)}/cierre`, token);
        return { ok: true, valor: filaConciliacion(x), mensaje: "Rifa conciliada. Queda en la bitácora." };
      });
    },

    // ── A7 · contracargos
    async responderContracargo(token, id, evidencias) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/finanzas/contracargos/${r(id)}/respuesta`, token, { cuerpo: { evidencias } });
        return { ok: true, valor: filaContracargo(x), mensaje: texto(x.mensaje) ?? "Respuesta guardada. Queda en la bitácora." };
      });
    },

    async aceptarContracargo(token, id, m) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/finanzas/contracargos/${r(id)}/aceptacion`, token, { cuerpo: motivoCuerpo(m) });
        return { ok: true, valor: filaContracargo(x), mensaje: "Contracargo aceptado. Queda en la bitácora." };
      });
    },

    // ── A8 · entregas
    async colaEntregas(token, filtro) {
      const pestana: PestanaEntregas = filtro.pestana ?? "pendientes";
      // El servidor entrega máximo 100 filas por página.
      const porPagina = Math.min(100, filtro.porPagina ?? 8);
      return d.leer(token, async (): Promise<ColaEntregas> => {
        const consulta = { vencidas: filtro.vencidas ? true : undefined, q: filtro.busqueda, loteria: filtro.loteria, rifador: filtro.rifador };
        const [p, ...otras] = await Promise.all([
          d.get<J>(token, "/admin/entregas", { ...consulta, pestana, pagina: filtro.pagina ?? 1, por_pagina: porPagina }),
          ...(["pendientes", "cerradas", "todas"] as const)
            .filter((x) => x !== pestana)
            .map((x) => d.get<J>(token, "/admin/entregas", { ...consulta, pestana: x, pagina: 1, por_pagina: 1 }).then((y) => [x, numero(y.total) ?? 0] as const)),
        ]);
        const res = obj(p.resumen) ?? {};
        const pestanas = { pendientes: 0, cerradas: 0, todas: 0, ...Object.fromEntries(otras), [pestana]: numero(p.total) ?? 0 } as Record<PestanaEntregas, number>;
        return {
          resumen: { pendientes: numero(res.pendientes) ?? 0, vencidas: numero(res.vencidas) ?? 0, plazoDias: numero(res.plazo_dias) ?? 0, pestanas },
          filas: pagina(p, filaEntrega, porPagina),
        };
      });
    },

    async detalleEntrega(token, rifa, premio) {
      return d.leer(token, async () => detalleEntrega(await d.get<J>(token, `/admin/entregas/${r(rifa)}`, { premio })));
    },

    async cerrarEntrega(token, rifa, entrada, premio) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/entregas/${r(rifa)}/cierre`, token, { cuerpo: { revisado: entrada.revisado, revision: entrada.revision }, consulta: { premio } });
        const det = detalleEntrega(x);
        const sinMarcar = det.revision.filter((v) => !v.marcado).map((v) => v.codigo);
        return { ok: true, valor: { fila: filaEntrega(x), sinMarcar }, mensaje: texto(x.mensaje) ?? "Entrega cerrada. La rifa pasa a «Premio entregado» y Finanzas ya puede pedir el desembolso." };
      });
    },

    async pedirCorreccion(token, rifa, m, premio) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/entregas/${r(rifa)}/correccion`, token, { cuerpo: motivoCuerpo(m), consulta: { premio } });
        return { ok: true, valor: filaEntrega(x), mensaje: "Pediste la corrección del acta. Queda en la bitácora." };
      });
    },

    async abrirCasoIncumplimiento(token, rifa, m, premio) {
      return d.escribir(token, async () => {
        const x = await d.pedir<J>("POST", `/admin/entregas/${r(rifa)}/incumplimiento`, token, { cuerpo: motivoCuerpo(m), consulta: { premio } });
        const inc = obj(x.incumplimiento) ?? {};
        const ahora = await d.ahora();
        const caso: FilaCaso = {
          id: (texto(inc.caso) ?? "") as IdCaso,
          tipo: "soporte",
          asunto: `Incumplimiento de la entrega de ${rifa}`,
          estado: "abierto",
          participantes: [],
          rifa: rifaBreve(x.rifa),
          recibido: fechaHora(inc.cuando) ?? ahora,
          vence: fechaHora(x.vence) ?? ahora,
          origen: "persona",
        };
        return { ok: true, valor: caso, mensaje: caso.id ? `Abriste el caso ${caso.id} en Reclamos.` : "Registraste el incumplimiento. Queda en la bitácora." };
      });
    },
  };

  async function accionPartida(token: string, rifa: IdRifa, partidaId: IdMovimiento, que: string, m: Motivo, mensaje: string): Promise<Resultado<Partida>> {
    return d.escribir(token, async () => {
      const x = await d.pedir<J>("POST", `/admin/finanzas/conciliacion/${r(rifa)}/partidas/${r(partidaId)}/${que}`, token, { cuerpo: motivoCuerpo(m) });
      const p = lista(x.lista).find((y) => y.id === partidaId);
      if (!p) return { ok: false, error: "no_encontrado", mensaje: "No encontramos esa partida." };
      return { ok: true, valor: partida(p), mensaje };
    });
  }

  return ops;
}

/** A8 · lo que solo tiene el servidor: más plazo para una vivienda, pausas y la identidad de quien ganó. */
export function operacionesEntregas(n: Nucleo): RepositorioEntregasServidor {
  const mandar = (token: string, rifa: IdRifa, que: string, o: { cuerpo: unknown; consulta?: OpcionesPedido["consulta"] }, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/entregas/${r(rifa)}/${que}`, token, o), mensaje));
  return {
    prorrogarEntrega: (token, rifa, m, premio) => mandar(token, rifa, "prorroga", { cuerpo: motivoCuerpo(m), consulta: { premio } }, "Diste más plazo. Les avisamos a los dos."),
    pausarEntrega: (token, rifa, motivoTexto) => mandar(token, rifa, "pausa", { cuerpo: { motivo: motivoTexto.trim() } }, "Pausaste la entrega."),
    reanudarEntrega: (token, rifa, motivoTexto) => mandar(token, rifa, "reanudacion", { cuerpo: { motivo: motivoTexto.trim() } }, "La entrega sigue su curso."),
    decidirGanador: (token, rifa, aprobar, m, nota) =>
      mandar(
        token,
        rifa,
        "verificacion/decision",
        { cuerpo: { decision: aprobar ? "aprobar" : "rechazar", ...(m ? motivoCuerpo(m) : {}), ...(nota?.trim() ? { nota: nota.trim() } : {}) } },
        aprobar ? "Verificaste a quien ganó." : "Rechazaste la verificación.",
      ),
  };
}

/** A7 · las descargas del servidor y lo que todavía no tiene ruta (BRECHAS-api.md). */
export function operacionesDescargasDinero(n: Nucleo): Pick<
  RepositorioDinero, "descargarCortePasarela" | "exportarPartidas" | "detalleDerechos" | "pedirSaldoDerechos" | "verificarPagoDerechos" | "escribirAlRifador"
> {
  const bajar = (token: string, ruta: string, nombre: string) => n.escribir(token, async () => ({ ok: true, valor: await n.bajar(token, "GET", ruta, nombre), mensaje: "" }));
  // Con el servidor los derechos se consultan en su tabla: no hay nada que decidir ahí.
  const derechos = sinRuta("Decidir sobre los derechos");
  return {
    descargarCortePasarela: (token) => bajar(token, "/admin/finanzas/corte.xlsx", "corte-de-la-pasarela.xlsx"),
    exportarPartidas: (token, rifa) => bajar(token, `/admin/finanzas/conciliacion/${r(rifa)}/partidas.xlsx`, `partidas-${rifa}.xlsx`),
    detalleDerechos: derechos,
    pedirSaldoDerechos: derechos,
    verificarPagoDerechos: derechos,
    escribirAlRifador: (token, rifa, mensaje, premio) =>
      n.escribir(token, async () =>
        hecho(undefined, null, texto(obj(await n.pedir("POST", `/admin/entregas/${r(rifa)}/mensajes`, token, { cuerpo: { texto: mensaje }, consulta: { premio } }))?.mensaje) ?? "Le escribiste al rifador."),
      ),
  };
}
