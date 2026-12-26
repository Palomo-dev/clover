/** La constancia de una autoexclusión, para mandársela a quien la pidió: `/juego/constancia?id=CLV-AE-00031`. */
import type { NextRequest } from "next/server";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return descargar(req, (repo, token) => repo.constanciaExclusion(token, req.nextUrl.searchParams.get("id") ?? ""));
}
