"use server";
/**
 * Acciones del servidor de A2–A6. Cada una lee el formulario, llama al repositorio con
 * la sesión y, si sale bien, deja el aviso, revalida (conteos del menú) y vuelve a la
 * URL de la cola sin `?accion=`. Las reglas las valida el repositorio.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { ClavePersona, IdRifa, IdUsuario, Motivo, Resultado } from "@/datos/tipos/comun";
import type { Archivo, DatosCaptura, NuevaFuente, RefAsignable, RespuestaARegistrar, RespuestaSimulada } from "@/datos/tipos/operacion";
import { aEstado, avisar, conNombres, leerMotivo, type EstadoAccion } from "./comun";
import { leerToken } from "@/locales/sesion";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const marcado = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "si";
const motivo = (fd: FormData): Motivo => {
  const m = leerMotivo(fd);
  return { codigo: m.codigo ?? "", detalle: m.detalle ?? "" };
};

/** Un archivo del formulario: su nombre, su peso y, si se acaba de elegir, el archivo mismo. */
async function archivoDe(fd: FormData, k: string, def = ""): Promise<Archivo | undefined> {
  const nombre = texto(fd, k) || def;
  if (!nombre) return undefined;
  const f = fd.get(`${k}_archivo`);
  return {
    nombre,
    peso: texto(fd, `${k}_peso`) || "—",
    ...(f instanceof File && f.size > 0 ? { subido: { nombre: f.name, tipo: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) } } : {}),
  };
}

function volverDe(fd: FormData): string {
  const v = texto(fd, "volver");
  return v.startsWith("/") && !v.startsWith("//") ? v : "/tablero";
}

/** «2026-12-04T10:30» (campo datetime-local) → ISO con la zona de Bogotá. */
function isoBogota(v: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00-05:00` : v;
}

async function correr(fd: FormData, fn: (repo: Repositorio, token: string) => Promise<Resultado<unknown>>): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  if (!r.ok) return aEstado(r);
  await avisar(r.mensaje);
  revalidatePath("/", "layout");
  redirect(volverDe(fd));
}

const id = (fd: FormData) => texto(fd, "id");

// ───────────────────────────── A2 · Tablero ─────────────────────────────

export async function descartarAlerta(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.descartarAlerta(t, id(fd), motivo(fd)));
}

export async function reabrirAlerta(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.reabrirAlerta(t, id(fd)));
}

// ───────────────────────────── Común A3–A5 ─────────────────────────────

export async function pasarAOtraPersona(_: EstadoAccion, fd: FormData) {
  const pantalla = texto(fd, "pantalla");
  const ref = (pantalla === "A3" ? { pantalla, id: id(fd) as IdUsuario } : { pantalla, id: id(fd) as IdRifa }) as RefAsignable;
  return correr(fd, (r, t) => r.pasarAOtraPersona(t, ref, texto(fd, "a") as ClavePersona, fd.has("motivo_codigo") ? motivo(fd) : undefined));
}

// ───────────────────────────── A3 · Perfiles ─────────────────────────────

export async function aprobarPerfil(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const falta = "Marca que revisaste la cédula y la selfie.";
  if (!marcado(fd, "revision")) return { ok: false, mensaje: falta, campos: { revision: falta } };
  const estado = await correr(fd, (r, t) =>
    r.aprobarPerfil(t, id(fd) as IdUsuario, { revisionConfirmada: marcado(fd, "revision"), nota: texto(fd, "nota"), personasDistintas: marcado(fd, "personas_distintas") }),
  );
  return conNombres(estado, { confirma_revision: "revision", explicacion: "nota" });
}

export async function rechazarPerfil(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) =>
    r.rechazarPerfil(t, id(fd) as IdUsuario, motivo(fd), { permitirNuevoIntento: marcado(fd, "nuevo_intento") }),
  );
}

/** «Ver completo»: no cambia de pantalla; devuelve el documento en el estado. */
export async function verDocumento(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await obtenerRepositorio().verDocumento(token, id(fd) as IdUsuario, texto(fd, "para"), fd.has("motivo_codigo") ? motivo(fd) : undefined);
  return r.ok ? { ok: true, mensaje: r.valor.documento } : aEstado(r);
}

// ───────────────────────────── A4 · Revisión de rifas ─────────────────────────────

export async function aprobarRifa(_: EstadoAccion, fd: FormData) {
  // El diálogo pide confirmar cada comprobación (`revisiones` dice cuántas muestra).
  if (fd.getAll("revision").length < (Number(texto(fd, "revisiones")) || 1)) {
    return { ok: false, mensaje: "Marca lo que revisaste antes de aprobar." };
  }
  return correr(fd, (r, t) => r.aprobarRifa(t, id(fd) as IdRifa, texto(fd, "nota") || undefined));
}

export async function devolverRifa(_: EstadoAccion, fd: FormData) {
  const motivos = fd.getAll("motivos").map(String).filter(Boolean);
  const estado = await correr(fd, (r, t) =>
    r.devolverRifa(t, id(fd) as IdRifa, { motivos, mensaje: texto(fd, "motivo_detalle"), partioDelAsistente: marcado(fd, "asistente") }),
  );
  return conNombres(estado, { motivo_codigo: "motivos" });
}

export async function rechazarRifa(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.rechazarRifa(t, id(fd) as IdRifa, motivo(fd)));
}

export async function pedirReapertura(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.pedirReapertura(t, id(fd) as IdRifa, motivo(fd)));
}

export async function aprobarReapertura(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.aprobarReapertura(t, id(fd) as IdRifa, texto(fd, "motivo_detalle")));
}

export async function rechazarReapertura(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.rechazarReapertura(t, id(fd) as IdRifa, motivo(fd)));
}

// ───────────────────────────── A5 · Autorizaciones ─────────────────────────────

export async function radicar(_: EstadoAccion, fd: FormData) {
  const radicado = texto(fd, "radicado");
  const comprobante = await archivoDe(fd, "comprobante");
  if (radicado && !comprobante) return { ok: false, mensaje: "Sube el sello de recibido que te dieron en la ventanilla." };
  const datos = radicado
    ? {
        radicado: radicado as `RAD-${string}`,
        fecha: isoBogota(texto(fd, "fecha")),
        comprobante: comprobante as Archivo,
      }
    : undefined;
  return correr(fd, (r, t) => r.radicar(t, id(fd) as IdRifa, datos));
}

export async function registrarRespuesta(_: EstadoAccion, fd: FormData) {
  const tipo = texto(fd, "tipo");
  let respuesta: RespuestaARegistrar;
  if (tipo === "con_observaciones") respuesta = { tipo, observacion: texto(fd, "observacion"), motivo: motivo(fd) };
  else if (tipo === "negada") respuesta = { tipo, motivo: motivo(fd) };
  else {
    const nota = texto(fd, "nota");
    const documento = await archivoDe(fd, "documento");
    respuesta = {
      tipo: "autorizada",
      numero: texto(fd, "numero"),
      fechaResolucion: texto(fd, "fecha_resolucion"),
      vigenteHasta: texto(fd, "vigente_hasta"),
      ...(documento ? { documento } : {}),
      ...(nota ? { nota } : {}),
    };
  }
  return correr(fd, (r, t) => r.registrarRespuesta(t, id(fd) as IdRifa, respuesta));
}

export async function simularRespuesta(_: EstadoAccion, fd: FormData) {
  const simulada = {
    tipo: texto(fd, "tipo") as RespuestaSimulada["tipo"],
    demoraDias: Number(texto(fd, "demora")) as RespuestaSimulada["demoraDias"],
  };
  return correr(fd, (r, t) => r.simularRespuesta(t, id(fd) as IdRifa, simulada));
}

export async function desistirTramite(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.desistirTramite(t, id(fd) as IdRifa, motivo(fd)));
}

// ───────────────────────────── A6 · Sorteos ─────────────────────────────

async function captura(fd: FormData, p = ""): Promise<DatosCaptura> {
  return {
    tipo: texto(fd, `${p}tipo`),
    premio: { numero: texto(fd, `${p}numero`), serie: texto(fd, `${p}serie`) },
    numeroSorteo: texto(fd, `${p}sorteo`),
    fechaSorteo: texto(fd, `${p}fecha`),
    evidencia: (await archivoDe(fd, `${p}evidencia`, "evidencia.pdf")) as Archivo,
  };
}

export async function capturarFuente(_: EstadoAccion, fd: FormData) {
  const datos = await captura(fd);
  return correr(fd, (r, t) => r.capturarFuente(t, id(fd) as IdRifa, texto(fd, "fuente") === "2" ? 2 : 1, datos));
}

export async function confirmarResultado(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.confirmarResultado(t, id(fd) as IdRifa, { revisoEvidencias: marcado(fd, "revise") }));
}

export async function pedirConfirmacion(_: EstadoAccion, fd: FormData) {
  const a = texto(fd, "a");
  if (!a) return { ok: false, error: "dato_invalido", mensaje: "Elige a quién pedírselo.", campos: { a: "Elige a quién pedírselo." } } satisfies EstadoAccion;
  return correr(fd, (r, t) => r.pedirConfirmacion(t, id(fd) as IdRifa, a, texto(fd, "nota") || undefined));
}

export async function pedirNuevaCaptura(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) =>
    r.pedirNuevaCaptura(t, id(fd) as IdRifa, texto(fd, "fuente") === "1" ? 1 : 2, texto(fd, "motivo_detalle")),
  );
}

export async function enviarReportePrevio(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.enviarReportePrevio(t, id(fd) as IdRifa));
}

export async function pedirCorreccionResultado(_: EstadoAccion, fd: FormData) {
  const fuente = async (p: string): Promise<NuevaFuente> => ({ ...(await captura(fd, p)), quien: texto(fd, `${p}quien`) as ClavePersona });
  const f1 = await fuente("f1_");
  const f2 = await fuente("f2_");
  return correr(fd, (r, t) => r.pedirCorreccionResultado(t, id(fd) as IdRifa, motivo(fd), [f1, f2]));
}

export async function aprobarCorreccionResultado(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) =>
    r.aprobarCorreccionResultado(t, id(fd) as IdRifa, { nota: texto(fd, "motivo_detalle"), revisoEvidencias: marcado(fd, "revise") }),
  );
}

export async function rechazarCorreccionResultado(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.rechazarCorreccionResultado(t, id(fd) as IdRifa, motivo(fd)));
}

// ───────────────────────────── TA1 · Sorteo con número aleatorio ─────────────────────────────
// No hay acción para pedir, repetir ni elegir el número: lo pide el sistema a la hora autorizada.

export async function armarSorteo(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.armarSorteo(t, id(fd) as IdRifa));
}

export async function aprobarArmado(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.aprobarArmado(t, id(fd) as IdRifa));
}

export async function detenerSorteo(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.detenerSorteo(t, id(fd) as IdRifa, motivo(fd)));
}

export async function firmarActa(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.firmarActa(t, id(fd) as IdRifa, { vioElSorteo: marcado(fd, "vio") }));
}

export async function proponerFalla(_: EstadoAccion, fd: FormData) {
  const opcion = texto(fd, "opcion") === "suspender_reprogramar" ? "suspender_reprogramar" : "seguir_esperando";
  return correr(fd, (r, t) => r.proponerFalla(t, id(fd) as IdRifa, opcion, motivo(fd)));
}

export async function aprobarFalla(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.aprobarFalla(t, id(fd) as IdRifa));
}

// ───────────────────────────── TA2 · Transmisión ─────────────────────────────

export async function pasarSenalAlterna(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.pasarSenalAlterna(t, id(fd) as IdRifa));
}

export async function mostrarAvisoEnPantalla(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.mostrarAvisoEnPantalla(t, id(fd) as IdRifa, texto(fd, "aviso")));
}

export async function guardarPruebaTransmision(_: EstadoAccion, fd: FormData) {
  const ok = fd.getAll("ok").map(String);
  return correr(fd, (r, t) => r.guardarPruebaTransmision(t, id(fd) as IdRifa, { ok, notas: texto(fd, "notas") }));
}
