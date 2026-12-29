/**
 * A10 · «Exportar» de la bitácora (6.a). GET con `formato` (pdf, xlsx o csv), `desde`, `hasta` (DD/MM/AAAA
 * o AAAA-MM-DD), `aplicar=si` y los filtros de la tabla. Devuelve el archivo y deja el
 * aviso «Exportación lista: …»; la exportación queda en la bitácora (lo hace el repositorio).
 */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { leerFormato } from "@/datos/archivos";
import { avisar } from "@/acciones/comun";
import { leerToken } from "@/locales/sesion";
import { aIso, filtrosExportacionBitacora } from "@/locales/dinero/control/filtros";
import { respuestaArchivo, respuestaError } from "@/locales/dinero/control/respuesta";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = await leerToken();
  if (!token) return respuestaError("Tu sesión terminó. Vuelve a ingresar para exportar.", "sin_permiso");
  const sp = req.nextUrl.searchParams;
  const desde = aIso(sp.get("desde"));
  const hasta = aIso(sp.get("hasta"));
  if (!desde || !hasta) return respuestaError("Escribe las fechas como DD/MM/AAAA.");
  const formato = leerFormato(sp.get("formato"), "csv");
  const filtros = sp.get("aplicar") === "si" ? filtrosExportacionBitacora(sp) : undefined;
  const r = await obtenerRepositorio().exportarBitacora(token, { formato, desde, hasta, ...(filtros ? { filtros } : {}) });
  if (!r.ok) return respuestaError(r.mensaje, r.error);
  if (r.mensaje) await avisar(r.mensaje);
  return respuestaArchivo(r.valor);
}
