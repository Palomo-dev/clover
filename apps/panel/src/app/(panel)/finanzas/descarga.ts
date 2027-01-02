/**
 * Respuesta de descarga de A7 (corte de la pasarela, partidas): lee la sesión de la
 * cookie, llama al repositorio y devuelve el archivo con `Content-Disposition: attachment`.
 * Sin sesión vuelve al ingreso; sin permiso, a /sin-permiso. La descarga queda en la bitácora.
 */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import type { ArchivoExportado } from "@/datos/tipos/dinero";
import { respuestaArchivo, respuestaError } from "@/locales/dinero/control/respuesta";
import { leerToken } from "@/locales/sesion";

export async function descargar(
  req: NextRequest,
  leer: (repo: Repositorio, token: string) => Promise<Resultado<ArchivoExportado>>,
  mostrar = false,
): Promise<Response> {
  const token = await leerToken();
  if (!token) return NextResponse.redirect(new URL("/ingreso", req.url));
  const r = await leer(obtenerRepositorio(), token);
  if (r.ok) return respuestaArchivo(r.valor, mostrar);
  if (r.error === "sin_permiso") return NextResponse.redirect(new URL("/sin-permiso", req.url));
  return respuestaError(r.mensaje, r.error);
}
