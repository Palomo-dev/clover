/**
 * Respuesta de descarga de A7 (corte de la pasarela, partidas): lee la sesión de la
 * cookie, llama al repositorio y devuelve el archivo con `Content-Disposition: attachment`.
 * Sin sesión vuelve al ingreso; sin permiso, a /sin-permiso. La descarga queda en la bitácora.
 */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import type { ArchivoExportado } from "@/datos/tipos/dinero";
import { leerToken } from "@/locales/sesion";

export async function descargar(
  req: NextRequest,
  leer: (repo: Repositorio, token: string) => Promise<Resultado<ArchivoExportado>>,
): Promise<NextResponse> {
  const token = await leerToken();
  if (!token) return NextResponse.redirect(new URL("/ingreso", req.url));
  const r = await leer(obtenerRepositorio(), token);
  if (!r.ok) {
    if (r.error === "sin_permiso") return NextResponse.redirect(new URL("/sin-permiso", req.url));
    return new NextResponse(r.mensaje, { status: r.error === "no_encontrado" ? 404 : 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const a = r.valor;
  const nombre = a.nombre.replace(/[^\w.-]/g, "_");
  return new NextResponse(a.contenido, {
    headers: {
      "Content-Type": a.tipoContenido,
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
