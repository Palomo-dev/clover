"use server";
/**
 * A6 · Decidir una duda del resultado y mover la fecha cuando la lotería juega otro día. Las reglas (quién puede, si
 * coincide, si falta otra persona) las valida el servidor.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { IdRifa, Resultado } from "@/datos/tipos/comun";
import type { DecisionSorteo, ResultadoEscrito } from "@/datos/tipos/lectura";
import { leerToken } from "@/locales/sesion";
import { aEstado, avisar, type EstadoAccion } from "./comun";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const id = (fd: FormData) => texto(fd, "id") as IdRifa;
const marcado = (fd: FormData, k: string) => ["on", "si"].includes(texto(fd, k));
const falta = (campo: string, mensaje: string): EstadoAccion => ({ ok: false, error: "estado_invalido", mensaje, campos: { [campo]: mensaje } });

const ENLACE = /^https?:\/\/\S+\.\S+$/;
const MAXIMO = 10 * 1024 * 1024;

async function correr(fd: FormData, fn: (repo: Repositorio, token: string) => Promise<Resultado<unknown>>): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  if (!r.ok) return aEstado(r);
  await avisar(r.mensaje);
  revalidatePath("/", "layout");
  const v = texto(fd, "volver");
  redirect(v.startsWith("/") && !v.startsWith("//") ? v : "/sorteos");
}

/** Lo que escribió la persona, o lo que le falta. */
async function escritoDe(fd: FormData): Promise<ResultadoEscrito | EstadoAccion> {
  const [numero, serie, sorteo, enlace, fecha] = ["numero", "serie", "numero_sorteo", "enlace_fuente", "fecha_sorteo"].map((k) => texto(fd, k)) as [string, string, string, string, string];
  const origen = texto(fd, "origen");
  if (!/^\d{4}$/.test(numero)) return falta("numero", "Escribe las 4 cifras del premio mayor.");
  if (!/^\d{3}$/.test(serie)) return falta("serie", "Escribe las 3 cifras de la serie.");
  if (fd.has("fecha_sorteo") && !fecha) return falta("fecha_sorteo", "Elige el día en que jugó la lotería.");
  if (origen.length < 3) return falta("origen", "Escribe de dónde lo sacaste.");
  if (enlace && !ENLACE.test(enlace)) return falta("enlace_fuente", "Escribe la dirección completa, con https.");
  const f = fd.get("evidencia");
  const foto = f instanceof File && f.size > 0 ? f : undefined;
  if (foto && foto.size > MAXIMO) return falta("evidencia", "El archivo pesa más de 10 MB. Elige otro.");
  if (!foto && !enlace) return falta("evidencia", "Sube la foto, la captura o el acta.");
  return {
    fuente: origen,
    numero,
    serie,
    ...(sorteo ? { numeroSorteo: sorteo } : {}),
    ...(fecha ? { fechaSorteo: fecha } : {}),
    ...(enlace ? { enlace } : {}),
    ...(foto ? { evidencia: { nombre: foto.name, tipo: foto.type || "application/octet-stream", bytes: new Uint8Array(await foto.arrayBuffer()) } } : {}),
  };
}

export async function decidirSorteo(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const eleccion = texto(fd, "fuente");
  const [motivo, enlace] = [texto(fd, "motivo"), texto(fd, "enlace")];
  if (enlace && !ENLACE.test(enlace)) return falta("enlace", "Escribe la dirección completa, con https.");
  const base = {
    revise: marcado(fd, "revise"),
    pasarFecha: marcado(fd, "pasar_fecha"),
    ...(motivo ? { motivo } : {}),
    ...(enlace ? { enlace } : {}),
  };
  let decision: DecisionSorteo;
  if (eleccion === "escribir") {
    const escrito = await escritoDe(fd);
    if ("ok" in escrito || !("numero" in escrito)) return escrito as EstadoAccion;
    decision = { ...base, escrito };
  } else {
    if (!["1", "2", "3"].includes(eleccion)) return falta("fuente", "Elige cuál es el número.");
    if (fd.has("pide_revise") && !base.revise) return falta("revise", "Marca que abriste las copias y comparaste.");
    decision = { ...base, fuente: Number(eleccion) as 1 | 2 | 3 };
  }
  return correr(fd, (r, t) => r.decidirSorteo(t, id(fd), decision));
}

export async function volverALeer(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.volverALeer(t, id(fd)));
}

export async function descartarLectura(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.descartarLectura(t, id(fd)));
}

export async function fechaEstaBien(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.fechaEstaBien(t, id(fd)));
}

export async function cambiarFechaSorteo(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const conAutorizacion = marcado(fd, "con_autorizacion");
  const [fecha, motivo, enlace, acto] = ["fecha", "motivo", "enlace", "acto"].map((k) => texto(fd, k)) as [string, string, string, string];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return falta("fecha", "Elige la nueva fecha.");
  if (!motivo) return falta("motivo", "Escribe el motivo: lo leen los compradores.");
  if (conAutorizacion && !acto) return falta("acto", "Escribe el acto que autoriza el cambio.");
  if (enlace && !ENLACE.test(enlace)) return falta("enlace", "Escribe la dirección completa, con https.");
  return correr(fd, (r, t) => r.cambiarFechaSorteo(t, id(fd), { fecha, motivo, ...(enlace ? { enlace } : {}), ...(acto ? { acto } : {}) }, conAutorizacion));
}
