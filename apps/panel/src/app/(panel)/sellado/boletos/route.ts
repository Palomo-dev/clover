/** Los boletos sellados en un archivo que se puede comprobar por fuera: `/sellado/boletos` o `?rifa=RF-…`. */
import type { NextRequest } from "next/server";
import type { IdRifa } from "@/datos/tipos/comun";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rifa = req.nextUrl.searchParams.get("rifa");
  return descargar(req, (repo, token) => repo.bajarBoletosSellados(token, rifa && /^RF-\d{5}$/.test(rifa) ? (rifa as IdRifa) : undefined));
}
