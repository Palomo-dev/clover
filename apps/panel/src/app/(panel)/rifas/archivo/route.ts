/** Un archivo que subió el rifador: `/rifas/archivo?ref=…`. El servidor decide quién puede verlo. */
import { NextResponse, type NextRequest } from "next/server";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get("ref") ?? "";
  if (!/^[\w.-]{1,120}$/.test(ref)) return new NextResponse("Falta el archivo.", { status: 400 });
  return descargar(req, (repo, token) => repo.bajarArchivo(token, ref), true);
}
