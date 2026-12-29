/** El reporte de respaldos: `/respaldos/reporte?formato=pdf|xlsx|csv`. */
import type { NextRequest } from "next/server";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const f = req.nextUrl.searchParams.get("formato");
  return descargar(req, (repo, token) => repo.reporteRespaldos(token, f === "xlsx" || f === "csv" ? f : "pdf"));
}
