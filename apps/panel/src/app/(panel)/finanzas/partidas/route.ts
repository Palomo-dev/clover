/** A7 · «Exportar partidas» de una conciliación (CSV): `/finanzas/partidas?rifa=RF-00151`. */
import { NextResponse, type NextRequest } from "next/server";
import type { IdRifa } from "@/datos/tipos/comun";
import { descargar } from "../descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rifa = req.nextUrl.searchParams.get("rifa") ?? "";
  if (!/^RF-\d+$/.test(rifa)) return new NextResponse("Falta la rifa.", { status: 400 });
  return descargar(req, (repo, token) => repo.exportarPartidas(token, rifa as IdRifa));
}
