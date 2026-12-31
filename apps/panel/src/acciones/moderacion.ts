"use server";
/**
 * Acciones del servidor de A13–A16 (moderación e inteligencia artificial). Cada una
 * lee el formulario, llama al repositorio con la sesión y, si sale bien, deja el
 * aviso, revalida (conteos del menú) y vuelve a la URL de la cola sin `?accion=`.
 * Las reglas (motivo, doble aprobación, separación de funciones) las valida el repositorio.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { IdReporte, IdUsuario, IdVideo, Resultado } from "@/datos/tipos/comun";
import type {
  DestinoEscalamiento, DiasSuspension, IdApelacion, IdConversacion, IdElementoModeracion, IdSancion, MotivoModeracion,
  SancionPedida,
} from "@/datos/tipos/moderacion";
import { leerToken } from "@/locales/sesion";
import { aEstado, avisar, conNombres, type EstadoAccion } from "./comun";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const marcado = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "si";

/**
 * Motivo de moderación: `motivo_codigo` (lista) o casillas `motivos` (la primera es
 * la principal), `motivo_detalle` (texto para el usuario o «Explica por qué») y
 * `nota_interna`.
 */
function motivoDe(fd: FormData): MotivoModeracion {
  const casillas = fd.getAll("motivos").map(String).filter(Boolean);
  const codigo = texto(fd, "motivo_codigo") || casillas[0] || "";
  const otros = casillas.filter((c) => c !== codigo);
  const m: MotivoModeracion = { codigo, detalle: texto(fd, "motivo_detalle") };
  if (otros.length) m.otros = otros;
  const nota = texto(fd, "nota_interna");
  if (nota) m.notaInterna = nota;
  return m;
}

function volverDe(fd: FormData): string {
  const v = texto(fd, "volver");
  return v.startsWith("/") && !v.startsWith("//") ? v : "/videos";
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

// ───────────────────────────── Común ─────────────────────────────

export async function tomarElemento(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.tomarEnModeracion(t, id(fd) as IdElementoModeracion));
}

export async function soltarElemento(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.soltarEnModeracion(t, id(fd) as IdElementoModeracion));
}

// ───────────────────────────── A13 · Videos ─────────────────────────────

export async function aprobarVideo(_: EstadoAccion, fd: FormData) {
  const conMotivo = texto(fd, "motivo_codigo") !== "";
  return correr(fd, (r, t) => r.aprobarVideo(t, id(fd) as IdVideo, conMotivo ? motivoDe(fd) : undefined));
}

export async function deshacerAprobacionVideo(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.deshacerAprobacionVideo(t, id(fd) as IdVideo));
}

export async function rechazarVideo(_: EstadoAccion, fd: FormData) {
  return conNombres(await correr(fd, (r, t) => r.rechazarVideo(t, id(fd) as IdVideo, motivoDe(fd))), { nota_rifador: "motivo_detalle", motivo_codigo: "motivos" });
}

// ───────────────────────────── A14 · Reportes ─────────────────────────────

function sancionDe(fd: FormData): SancionPedida | undefined {
  const tipo = texto(fd, "sancion");
  if (tipo === "advertencia") return { tipo };
  if (tipo === "expulsion") return { tipo };
  if (tipo === "suspension") {
    const dias = Number(texto(fd, "dias"));
    return { tipo, dias: ([7, 30, 90].includes(dias) ? dias : 30) as DiasSuspension };
  }
  return undefined;
}

export async function sancionarReporte(_: EstadoAccion, fd: FormData) {
  const sancion = sancionDe(fd);
  return correr(fd, (r, t) =>
    r.sancionarReporte(t, id(fd) as IdReporte, {
      ...(sancion ? { sancion } : {}),
      motivo: motivoDe(fd),
      ocultarMensajes: marcado(fd, "ocultar"),
      avisarReportantes: marcado(fd, "avisar"),
      cerrarGrupo: marcado(fd, "cerrar_grupo"),
      sumarAExpulsionEnCurso: marcado(fd, "sumar_expulsion"),
    }),
  );
}

export async function descartarReporte(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.descartarReporte(t, id(fd) as IdReporte, motivoDe(fd)));
}

export async function pasarReporteAReclamos(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.pasarReporteAReclamos(t, id(fd) as IdReporte));
}

// ───────────────────────────── A15 · Sanciones ─────────────────────────────

export async function confirmarSancionApelada(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.confirmarSancionApelada(t, id(fd) as IdApelacion, motivoDe(fd)));
}

export async function cambiarSancionApelada(_: EstadoAccion, fd: FormData) {
  const nueva = sancionDe(fd);
  if (!nueva) return { ok: false, error: "estado_invalido", mensaje: "Elige la nueva sanción." } satisfies EstadoAccion;
  return correr(fd, (r, t) => r.cambiarSancionApelada(t, id(fd) as IdApelacion, nueva, motivoDe(fd)));
}

export async function levantarSancion(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.levantarSancion(t, id(fd) as IdSancion | IdApelacion, motivoDe(fd)));
}

export async function deshacerLevantamiento(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.deshacerLevantamientoSancion(t, id(fd) as IdSancion));
}

export async function confirmarSegundaAprobacion(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.confirmarSegundaAprobacion(t, id(fd) as IdSancion, motivoDe(fd)));
}

export async function rechazarSegundaAprobacion(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.rechazarSegundaAprobacion(t, id(fd) as IdSancion, motivoDe(fd)));
}

// ───────────────────────────── A16 · Calidad del asistente ─────────────────────────────

export async function guardarCorreccion(_: EstadoAccion, fd: FormData) {
  const aviso = marcado(fd, "enviar_aviso") ? texto(fd, "aviso") : "";
  return correr(fd, (r, t) =>
    r.guardarCorreccionAsistente(t, id(fd) as IdConversacion, {
      texto: String(fd.get("texto") ?? ""),
      fallas: fd.getAll("fallas").map(String),
      ...(texto(fd, "nota_interna") ? { notaInterna: texto(fd, "nota_interna") } : {}),
      ...(aviso ? { avisoUsuario: aviso } : {}),
      pausarTema: marcado(fd, "pausar_tema"),
      enviarAlRifador: marcado(fd, "enviar_rifador"),
      avisarReportante: marcado(fd, "avisar_reportante"),
    }),
  );
}

export async function escalarConversacion(_: EstadoAccion, fd: FormData) {
  const destino = texto(fd, "destino") as DestinoEscalamiento;
  if (!["vortiz", "dcardenas", "reportes"].includes(destino)) {
    return { ok: false, error: "motivo_requerido", mensaje: "Elige a quién se envía.", campos: { destino: "Elige a quién se envía." } } satisfies EstadoAccion;
  }
  return correr(fd, (r, t) => r.escalarConversacion(t, id(fd) as IdConversacion, destino, motivoDe(fd)));
}

export async function cerrarSinCambios(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.cerrarConversacionSinCambios(t, id(fd) as IdConversacion, motivoDe(fd)));
}

export async function cambiarLimite(_: EstadoAccion, fd: FormData) {
  const limite = Number(texto(fd, "limite").replace(/[^\d]/g, ""));
  return correr(fd, (r, t) => r.cambiarLimiteAsistente(t, id(fd) as IdUsuario, limite, motivoDe(fd)));
}
