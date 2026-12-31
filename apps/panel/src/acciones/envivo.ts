"use server";
/**
 * Acciones de En vivo. Cortar cierra su diálogo y vuelve a la pantalla; las demás devuelven el en vivo como quedó,
 * para que la sala cambie en el acto sin recargarse. El permiso y la segunda persona los valida el servidor.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import type { DetalleEnVivo } from "@/datos/tipos/servidor";
import { leerToken } from "@/locales/sesion";
import { aEstado, avisar, leerMotivo, type EstadoAccion } from "./comun";
import type { EstadoEnVivo } from "./estado";

const LARGO = 200;
const MINIMO = 10;
const falta = (campo: string, mensaje: string): EstadoAccion => ({ ok: false, error: "motivo_requerido", mensaje, campos: { [campo]: mensaje } });

export async function cortarEnVivo(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const m = leerMotivo(fd);
  const detalle = (m.detalle ?? "").trim();
  if (!m.codigo) return falta("motivo_codigo", "Elige un motivo de la lista.");
  if (m.codigo === "otro" && detalle.length < MINIMO) return falta("motivo_detalle", `Escribe el motivo con al menos ${MINIMO} letras.`);
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const id = String(fd.get("id") ?? "");
  const r = await obtenerRepositorio().cortarEnVivo(token, id, { codigo: m.codigo, detalle });
  if (!r.ok) return aEstado(r);
  await avisar(r.mensaje);
  revalidatePath("/", "layout");
  const volver = String(fd.get("volver") ?? "");
  redirect(volver.startsWith("/en-vivo") ? volver : "/en-vivo");
}

async function enSala(fn: (repo: Repositorio, token: string) => Promise<Resultado<DetalleEnVivo>>): Promise<EstadoEnVivo> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  return r.ok ? { ok: true, mensaje: r.mensaje, detalle: r.valor } : aEstado(r);
}

export async function escribirComoClover(id: string, texto: string): Promise<EstadoEnVivo> {
  const limpio = String(texto).trim();
  if (!limpio) return { ok: false, mensaje: "Escribe un comentario." };
  if (limpio.length > LARGO) return { ok: false, mensaje: `Escribe máximo ${LARGO} caracteres.` };
  return enSala((r, t) => r.comentarEnVivo(t, String(id), limpio));
}

export async function quitarComentario(id: string, comentario: number): Promise<EstadoEnVivo> {
  return enSala((r, t) => r.quitarComentarioEnVivo(t, String(id), Number(comentario)));
}

export async function sinFalta(id: string): Promise<EstadoEnVivo> {
  return enSala((r, t) => r.sinFaltaEnVivo(t, String(id)));
}

export async function levantarCorte(id: string): Promise<EstadoEnVivo> {
  return enSala((r, t) => r.levantarCorteEnVivo(t, String(id)));
}
