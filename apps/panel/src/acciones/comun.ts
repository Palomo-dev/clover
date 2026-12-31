import { cookies } from "next/headers";
import type { Motivo, Resultado } from "@/datos/tipos/comun";
import { COOKIE_AVISO } from "@/locales/constantes";

export { ESTADO_INICIAL, type EstadoAccion } from "./estado";
import type { EstadoAccion } from "./estado";

export function leerMotivo(fd: FormData): Partial<Motivo> {
  return {
    codigo: String(fd.get("motivo_codigo") ?? "") || undefined,
    detalle: String(fd.get("motivo_detalle") ?? ""),
  };
}

/** Deja el aviso de éxito para la siguiente pantalla (lo pinta <Aviso>). */
export async function avisar(texto: string): Promise<void> {
  (await cookies()).set(COOKIE_AVISO, encodeURIComponent(`${Date.now().toString(36)}~${texto}`), { path: "/", maxAge: 30, sameSite: "lax" });
}

/** El error de un campo, con el nombre que ese campo tiene en el formulario: así sale junto a él. */
export function conNombres(e: EstadoAccion, nombres: Record<string, string>): EstadoAccion {
  if (!e.campos) return e;
  return { ...e, campos: Object.fromEntries(Object.entries(e.campos).map(([k, v]) => [nombres[k] ?? k, v])) };
}

/** Convierte un `Resultado` del repositorio en estado de la acción. */
export function aEstado<T>(r: Resultado<T>): EstadoAccion {
  if (r.ok) return { ok: true, mensaje: r.mensaje };
  const campos = r.campo ? { [r.campo]: r.mensaje } : r.error === "motivo_requerido" ? { motivo_detalle: r.mensaje } : undefined;
  return { ok: false, error: r.error, mensaje: r.mensaje, campos };
}
