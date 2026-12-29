/**
 * A12 · «Descargar PDF» de un comprobante (visor 6.b). GET con `rifa` y `tipo`.
 * La consulta queda en la bitácora (lo hace `descargarComprobante`).
 */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa } from "@/datos/tipos/comun";
import { TEXTO_COMPROBANTE, type TipoComprobante } from "@/datos/tipos/dinero";
import { leerToken } from "@/locales/sesion";
import { respuestaArchivo, respuestaError } from "@/locales/dinero/control/respuesta";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = await leerToken();
  if (!token) return respuestaError("Tu sesión terminó. Vuelve a ingresar para descargar.", "sin_permiso");
  const sp = req.nextUrl.searchParams;
  const tipo = sp.get("tipo") ?? "";
  if (!Object.hasOwn(TEXTO_COMPROBANTE, tipo)) return respuestaError("Ese comprobante no existe.", "no_encontrado");
  const r = await obtenerRepositorio().descargarComprobante(token, (sp.get("rifa") ?? "") as IdRifa, tipo as TipoComprobante);
  return r.ok ? respuestaArchivo(r.valor) : respuestaError(r.mensaje, r.error);
}
