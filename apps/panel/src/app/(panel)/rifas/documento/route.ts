/** Un documento de la rifa que arma el servidor: `/rifas/documento?rifa=RF-00188&clave=respaldo&formato=pdf`. Con `ver=1` se abre en la pestaña. */
import { NextResponse, type NextRequest } from "next/server";
import type { IdRifa } from "@/datos/tipos/comun";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const [rifa, clave, formato] = [q.get("rifa") ?? "", q.get("clave") ?? "", q.get("formato") ?? "pdf"];
  if (!/^RF-\d+$/.test(rifa) || !/^[a-z_]+$/.test(clave) || !/^(pdf|xlsx|csv)$/.test(formato)) return new NextResponse("Falta el documento.", { status: 400 });
  const premio = q.get("premio");
  return descargar(req, (repo, token) => repo.bajarDocumentoRifa(token, rifa as IdRifa, clave, formato, premio ?? undefined), q.get("ver") === "1");
}
