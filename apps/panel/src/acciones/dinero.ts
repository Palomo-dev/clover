"use server";
/**
 * Acciones del servidor de A7–A11 (A12 no escribe nada; sus exportaciones son
 * route handlers GET). Cada acción lee el formulario, llama al repositorio con la
 * sesión y, si sale bien, deja el aviso, revalida (conteos del menú) y vuelve a la
 * URL de la cola sin `?accion=`. Las reglas (permiso, motivo, doble aprobación,
 * separación de funciones) las valida el repositorio.
 *
 * Campos comunes del formulario: `id`, `rifa`, `volver`, `motivo_codigo`,
 * `motivo_detalle` (de `CampoMotivo`) y casillas con valor «on».
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { ClavePersona, IdCaso, IdMovimiento, IdRifa, IdUsuario, Motivo, Resultado, Rol } from "@/datos/tipos/comun";
import type {
  CodigoEvidencia, CodigoRevisionEntrega, DecisionAlerta, ObjetoCambio, ResolucionSoporte, ValorCambio, ValorMatriz,
} from "@/datos/tipos/dinero";
import { aEstado, avisar, leerMotivo, type EstadoAccion } from "./comun";
import { leerToken } from "@/locales/sesion";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const marcado = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "si" || fd.get(k) === "true";
const motivo = (fd: FormData): Motivo => {
  const m = leerMotivo(fd);
  return { codigo: m.codigo ?? "", detalle: m.detalle ?? "" };
};
/** Motivo que puede no venir (aprobaciones de una sola persona, resoluciones sin motivo). */
const motivoOpcional = (fd: FormData): Motivo | undefined => (texto(fd, "motivo_codigo") ? motivo(fd) : undefined);

function volverDe(fd: FormData, porOmision: string): string {
  const v = texto(fd, "volver");
  return v.startsWith("/") && !v.startsWith("//") ? v : porOmision;
}

async function correr(fd: FormData, porOmision: string, fn: (repo: Repositorio, token: string) => Promise<Resultado<unknown>>): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  if (!r.ok) return aEstado(r);
  if (r.mensaje) await avisar(r.mensaje);
  revalidatePath("/", "layout");
  redirect(volverDe(fd, porOmision));
}

/** Casilla obligatoria («Revisé el desglose…»): si no viene, el error se pinta junto a la casilla. */
function sinCasilla(fd: FormData, nombre: string, mensaje: string): EstadoAccion | null {
  return marcado(fd, nombre) ? null : { ok: false, error: "estado_invalido", mensaje, campos: { [nombre]: mensaje } };
}

const id = (fd: FormData) => texto(fd, "id");
const rifa = (fd: FormData) => texto(fd, "rifa") as IdRifa;
/** En un combo, cuál de los premios. */
const premio = (fd: FormData) => texto(fd, "premio") || undefined;
const mv = (fd: FormData) => id(fd) as IdMovimiento;

// ───────────────────────────── A7 · Desembolsos ─────────────────────────────

export async function aprobarDesembolso(_: EstadoAccion, fd: FormData) {
  const falta = sinCasilla(fd, "revisado", "Marca «Revisé el desglose y la cuenta de destino.»");
  if (falta) return falta;
  const m = motivoOpcional(fd);
  return correr(fd, "/finanzas", (r, t) => r.aprobarDesembolso(t, mv(fd), m ? { revisado: true, motivo: m } : { revisado: true }));
}

export async function pedirDesembolso(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.pedirDesembolso(t, rifa(fd)));
}

export async function retenerDesembolso(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.retenerDesembolso(t, mv(fd), motivo(fd)));
}

export async function liberarDesembolso(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.liberarDesembolso(t, mv(fd), motivo(fd)));
}

// ───────────────────────────── A7 · Devoluciones ─────────────────────────────

export async function aprobarDevolucion(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.aprobarDevolucion(t, mv(fd), motivo(fd)));
}

export async function retenerDevolucion(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.retenerDevolucion(t, mv(fd), motivo(fd)));
}

/** «Pedir devolución» desde una partida de la conciliación (campos `rifa`, `partida`, `usuario`, `valor`). */
export async function pedirDevolucionPartida(_: EstadoAccion, fd: FormData) {
  const valor = Number(texto(fd, "valor"));
  return correr(fd, "/finanzas", (r, t) => r.pedirDevolucion(t, {
    rifa: rifa(fd), destinatarios: [{ usuario: texto(fd, "usuario") as IdUsuario, valor }], motivo: motivo(fd),
    partida: texto(fd, "partida") as IdMovimiento,
  }));
}

// ───────────────────────────── A7 · Conciliación ─────────────────────────────

export async function anularBoleto(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.anularBoleto(t, rifa(fd), texto(fd, "partida") as IdMovimiento, motivo(fd)));
}

export async function marcarPartidaExplicada(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.marcarPartidaExplicada(t, rifa(fd), texto(fd, "partida") as IdMovimiento, motivo(fd)));
}

export async function conciliarRifa(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.conciliarRifa(t, rifa(fd)));
}

/** «Abrir caso» desde una partida (campos `rifa`, `partida`, `usuario`, `asunto`). */
export async function abrirCasoPartida(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.abrirCaso(t, {
    asunto: texto(fd, "asunto"), usuario: texto(fd, "usuario") as IdUsuario, rifa: rifa(fd), motivo: motivo(fd),
    partida: texto(fd, "partida") as IdMovimiento,
  }));
}

// ───────────────────────────── A7 · Derechos y contracargos ─────────────────────────────

export async function pedirSaldoDerechos(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.pedirSaldoDerechos(t, rifa(fd), motivo(fd)));
}

export async function verificarPagoDerechos(_: EstadoAccion, fd: FormData) {
  const falta = sinCasilla(fd, "comprobante", "Marca «El comprobante coincide con el movimiento del banco.»");
  if (falta) return falta;
  return correr(fd, "/finanzas", (r, t) => r.verificarPagoDerechos(t, rifa(fd)));
}

/** Casillas `evidencia` (una por cada evidencia marcada). */
export async function responderContracargo(_: EstadoAccion, fd: FormData) {
  const evidencias = fd.getAll("evidencia").map(String) as CodigoEvidencia[];
  return correr(fd, "/finanzas", (r, t) => r.responderContracargo(t, mv(fd), evidencias));
}

export async function aceptarContracargo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas", (r, t) => r.aceptarContracargo(t, mv(fd), motivo(fd)));
}

// ───────────────────────────── A8 · Entregas ─────────────────────────────

const REVISION: CodigoRevisionEntrega[] = ["acta_nombre_boleto", "acta_firmas", "declaracion_firmada", "fecha_entrega", "serial_factura"];

/** Casilla `revisado` obligatoria; casillas `revision_<código>` de la lista de revisión. */
export async function cerrarEntrega(_: EstadoAccion, fd: FormData) {
  const falta = sinCasilla(fd, "revisado", "Marca «Revisé el acta, la declaración juramentada y la foto.»");
  if (falta) return falta;
  const revision: Partial<Record<CodigoRevisionEntrega, boolean>> = {};
  for (const c of REVISION) if (fd.has(`revision_${c}`) || fd.has(`hay_${c}`)) revision[c] = marcado(fd, `revision_${c}`);
  return correr(fd, "/entregas", (r, t) => r.cerrarEntrega(t, rifa(fd), { revisado: true, revision }, premio(fd)));
}

export async function pedirCorreccion(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.pedirCorreccion(t, rifa(fd), motivo(fd), premio(fd)));
}

export async function abrirCasoIncumplimiento(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.abrirCasoIncumplimiento(t, rifa(fd), motivo(fd), premio(fd)));
}

export async function escribirAlRifador(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.escribirAlRifador(t, rifa(fd), texto(fd, "mensaje"), premio(fd)));
}

// ───────────────────────────── A9 · Reclamos y fraude ─────────────────────────────

/** Campos `resolucion`, `boleto` (opcional), `respuesta` y motivo si la resolución lo pide. */
export async function resolverCaso(_: EstadoAccion, fd: FormData) {
  const resolucion = texto(fd, "resolucion") as ResolucionSoporte;
  const boleto = texto(fd, "boleto");
  const m = motivoOpcional(fd);
  return correr(fd, "/reclamos", (r, t) => r.resolverCaso(t, id(fd) as IdCaso, {
    resolucion, respuesta: texto(fd, "respuesta"),
    ...(boleto ? { boleto: Number(boleto) } : {}),
    ...(m ? { motivo: m } : {}),
  }));
}

export async function escalarCaso(_: EstadoAccion, fd: FormData) {
  const a = texto(fd, "a") === "finanzas" ? "finanzas" : "cumplimiento";
  const nota = texto(fd, "nota");
  return correr(fd, "/reclamos", (r, t) => r.escalarCaso(t, id(fd) as IdCaso, a, nota || undefined));
}

export async function reasignarCaso(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/reclamos", (r, t) => r.reasignarCaso(t, id(fd) as IdCaso, texto(fd, "a") as ClavePersona));
}

/** Campos `decision`, `cuenta` (para bloquear una), casilla `pausar` con la rifa en `entrega`. */
export async function decidirAlerta(_: EstadoAccion, fd: FormData) {
  const decision = texto(fd, "decision") as DecisionAlerta;
  const cuenta = texto(fd, "cuenta");
  const pausar = marcado(fd, "pausar") ? texto(fd, "entrega") : "";
  return correr(fd, "/reclamos", (r, t) => r.decidirAlerta(t, id(fd) as IdCaso, {
    decision, motivo: motivo(fd),
    ...(cuenta ? { cuenta: cuenta as IdUsuario } : {}),
    ...(pausar ? { pausarEntrega: pausar as IdRifa } : {}),
  }));
}

/** Casillas `levantar`, `escribir` (con `mensaje`) y `advertencia`; motivo si se levanta. */
export async function resolverBloqueoChat(_: EstadoAccion, fd: FormData) {
  const levantar = marcado(fd, "levantar");
  const mensaje = marcado(fd, "escribir") ? texto(fd, "mensaje") : "";
  const m = motivoOpcional(fd);
  return correr(fd, "/reclamos", (r, t) => r.resolverBloqueoChat(t, id(fd) as IdCaso, {
    levantar, proponerAdvertencia: marcado(fd, "advertencia"),
    ...(mensaje ? { mensajeGanador: mensaje } : {}),
    ...(m ? { motivo: m } : {}),
  }));
}

export async function levantarBloqueoCuenta(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/reclamos", (r, t) => r.levantarBloqueoCuenta(t, texto(fd, "usuario") as IdUsuario, motivo(fd)));
}

// ───────────────────────────── A11 · Configuración ─────────────────────────────

/**
 * Campos: `objeto` (JSON de `ObjetoCambio`), `nuevo` (número, «true»/«false» o texto),
 * `tipo_valor` («numero», «booleano» o «texto»), `vigente` (AAAA-MM-DD) y el motivo.
 */
export async function proponerCambioConfiguracion(_: EstadoAccion, fd: FormData) {
  let objeto: ObjetoCambio;
  try {
    objeto = JSON.parse(texto(fd, "objeto")) as ObjetoCambio;
  } catch {
    return { ok: false, error: "estado_invalido", mensaje: "No reconocemos qué se quiere cambiar." } satisfies EstadoAccion;
  }
  const crudo = texto(fd, "nuevo");
  const tipo = texto(fd, "tipo_valor");
  const nuevo: ValorCambio = tipo === "booleano" ? crudo === "true" : tipo === "texto" ? crudo : Number(crudo.replace(",", "."));
  if (tipo === "numero" && (crudo === "" || Number.isNaN(nuevo))) {
    return { ok: false, error: "estado_invalido", mensaje: "Escribe un número.", campos: { nuevo: "Escribe un número." } } satisfies EstadoAccion;
  }
  const comun = { vigenteDesde: texto(fd, "vigente"), motivo: motivo(fd) };
  // «Cambiar día u hora» de una lotería: si cambian los dos, son dos cambios con el mismo motivo.
  const hora = texto(fd, "hora_nueva");
  return correr(fd, "/configuracion", async (r, t) => {
    const primero = await r.proponerCambioConfiguracion(t, { objeto, nuevo, ...comun });
    if (!primero.ok || !hora || objeto.tipo !== "loteria") return primero;
    return r.proponerCambioConfiguracion(t, { objeto: { ...objeto, campo: "hora" }, nuevo: hora, ...comun });
  });
}

/** A-14: suspende ya todas las ventas, con motivo (lista `suspender_ventas`). Reanudar va por `proponerCambioConfiguracion` con objeto «ventas». */
export async function suspenderVentas(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/configuracion", (r, t) => r.suspenderVentas(t, motivo(fd)));
}

export async function aprobarCambioConfiguracion(_: EstadoAccion, fd: FormData) {
  // El texto de la casilla lo manda el formulario («Leí el comunicado…» o «Revisé el cambio y su motivo.»).
  const falta = sinCasilla(fd, "leido", `Marca «${texto(fd, "casilla_texto") || "Leí el comunicado de la pasarela."}»`);
  if (falta) return falta;
  const comentario = texto(fd, "comentario");
  return correr(fd, "/configuracion", (r, t) => r.aprobarCambioConfiguracion(t, id(fd) as `CF-${string}`, comentario ? { leido: true, comentario } : { leido: true }));
}

export async function rechazarCambioConfiguracion(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/configuracion", (r, t) => r.rechazarCambioConfiguracion(t, id(fd) as `CF-${string}`, motivo(fd)));
}

/**
 * Cambios sin doble aprobación. Campos repetibles: `categoria` = «codigo:true|false»,
 * `matriz` = «codigo:rol:valor», `rol` = «clave:rol».
 */
export async function guardarConfiguracion(_: EstadoAccion, fd: FormData) {
  const categorias = fd.getAll("categoria").map(String).map((x) => {
    const [codigo = "", v = ""] = x.split(":");
    return { codigo, habilitada: v === "true" };
  });
  const matriz = fd.getAll("matriz").map(String).map((x) => {
    const [codigo = "", rol = "", valor = ""] = x.split(":");
    return { codigo, rol: rol as Rol, valor: valor as ValorMatriz };
  });
  const roles = fd.getAll("rol").map(String).map((x) => {
    const [clave = "", rol = ""] = x.split(":");
    return { clave: clave as ClavePersona, rol: rol as Rol };
  });
  return correr(fd, "/configuracion", (r, t) => r.guardarConfiguracion(t, {
    motivo: motivo(fd),
    ...(categorias.length ? { categorias } : {}),
    ...(matriz.length ? { matriz } : {}),
    ...(roles.length ? { roles } : {}),
  }));
}

// ───────────────────────────── TA3 · Sellado de boletos ─────────────────────────────

/** «Reintentar ahora» un lote con falla (permiso sellado.reintentar). Queda en la bitácora. */
export async function reintentarLote(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sellado", (r, t) => r.reintentarLote(t, id(fd)));
}

/** «Marcar para revisión» un lote, con motivo (lista `revision_lote`). Queda en la bitácora. */
export async function marcarLoteRevision(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sellado", (r, t) => r.marcarLoteRevision(t, id(fd), motivo(fd)));
}
