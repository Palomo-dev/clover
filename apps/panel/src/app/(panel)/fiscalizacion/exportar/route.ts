/**
 * A12 · «Exportar reporte» y «Exportar ficha (PDF)». GET con `reporte` (rifas, ventas,
 * resultados, derechos, bitacora o ficha), `formato`, `desde`, `hasta` (DD/MM/AAAA o
 * AAAA-MM-DD), `aplicar=si` con los filtros actuales y `rifa` para la ficha (solo en PDF).
 * La exportación queda en la bitácora (lo hace el repositorio).
 */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { leerFormato } from "@/datos/archivos";
import type { IdRifa } from "@/datos/tipos/comun";
import type { ReporteFiscal } from "@/datos/tipos/dinero";
import { avisar } from "@/acciones/comun";
import { leerToken } from "@/locales/sesion";
import { aIso, filtrosExportacionBitacora, filtrosFiscal } from "@/locales/dinero/control/filtros";
import { respuestaArchivo, respuestaError } from "@/locales/dinero/control/respuesta";

export const dynamic = "force-dynamic";

const REPORTES: ReporteFiscal[] = ["rifas", "ventas", "resultados", "derechos", "bitacora", "ficha", "sorteos", "sellos", "transmisiones"];

export async function GET(req: NextRequest) {
  const token = await leerToken();
  if (!token) return respuestaError("Tu sesión terminó. Vuelve a ingresar para exportar.", "sin_permiso");
  const sp = req.nextUrl.searchParams;
  const reporte = sp.get("reporte") as ReporteFiscal;
  if (!REPORTES.includes(reporte)) return respuestaError("Elige qué reporte quieres exportar.");
  const desde = aIso(sp.get("desde"));
  const hasta = aIso(sp.get("hasta"));
  if (!desde || !hasta) return respuestaError("Escribe las fechas como DD/MM/AAAA.");
  const formato = leerFormato(sp.get("formato"), "pdf");
  const rifa = sp.get("rifa") ?? undefined;
  if (reporte === "ficha" && !rifa) return respuestaError("Elige una rifa en la tabla para exportar su ficha.");
  let filtros;
  // A-25: la pestaña Bitácora exporta con sus propios filtros (código de usuario, eventos, tipos, origen).
  const filtrosBitacora = reporte === "bitacora" && sp.get("aplicar") === "si" ? filtrosExportacionBitacora(sp) : undefined;
  if (sp.get("aplicar") === "si") {
    const p: Record<string, string[]> = {};
    for (const k of new Set(sp.keys())) p[k] = sp.getAll(k);
    const { desde: _d, hasta: _h, ...resto } = filtrosFiscal(p, hasta).filtro;
    void _d;
    void _h;
    filtros = resto;
  }
  const r = await obtenerRepositorio().exportarFiscalizacion(token, {
    reporte, formato, desde, hasta, ...(filtros ? { filtros } : {}), ...(filtrosBitacora ? { filtrosBitacora } : {}),
    ...(rifa ? { rifa: rifa as IdRifa } : {}),
  });
  if (!r.ok) return respuestaError(r.mensaje, r.error);
  if (r.mensaje) await avisar(r.mensaje);
  return respuestaArchivo(r.valor);
}
