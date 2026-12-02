import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { Pantalla, Permiso, Sesion } from "@/datos/tipos/comun";

export const COOKIE_SESION = "clover_panel_sesion";

export async function leerToken(): Promise<string | null> {
  return (await cookies()).get(COOKIE_SESION)?.value ?? null;
}

/**
 * Sesión de la cookie. Si el servidor la cerró por inactividad, lleva a
 * /ingreso?motivo=inactividad; si la reemplazó otra sesión de la misma persona
 * (Coljuegos A-06, una sola sesión por usuario), a /ingreso?motivo=reemplazada. A1 muestra
 * el aviso. La página de ingreso pide `{ redirigirSiInactiva: false }` para no volver a sí misma.
 */
export async function sesionActual(
  { redirigirSiInactiva = true }: { redirigirSiInactiva?: boolean } = {},
): Promise<{ token: string; sesion: Sesion } | null> {
  const token = await leerToken();
  if (!token) return null;
  const repo = obtenerRepositorio();
  const sesion = await repo.sesion(token);
  if (sesion) return { token, sesion };
  if (redirigirSiInactiva) {
    const motivo = await repo.motivoCierre(token);
    if (motivo) redirect(`/ingreso?motivo=${motivo}`);
  }
  return null;
}

/**
 * Úsala al comienzo de cada página. Sin sesión → /ingreso. El rol de
 * fiscalización solo entra a A12. Del equipo, a A12 entra solo quien tiene
 * `fiscalizacion.ver` en la matriz de A11 (siempre en solo lectura).
 */
export async function exigirPantalla(pantalla: Pantalla, permiso?: Permiso): Promise<{ token: string; sesion: Sesion }> {
  const actual = await sesionActual();
  if (!actual) redirect("/ingreso");
  const fiscal = actual.sesion.persona.rol === "fiscalizacion";
  if (fiscal && pantalla !== "A12") redirect("/fiscalizacion/rifas");
  if (!fiscal && pantalla === "A12" && !actual.sesion.permisos.includes("fiscalizacion.ver")) redirect("/sin-permiso");
  if (permiso && !actual.sesion.permisos.includes(permiso)) redirect("/sin-permiso");
  return actual;
}
