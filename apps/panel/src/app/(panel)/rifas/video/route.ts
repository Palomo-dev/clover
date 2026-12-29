/** El video del premio de la rifa que se revisa: `/rifas/video?ref=ARC-…`. El servidor decide quién puede verlo. */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { pasarVideo, pedazoPedido, respuestaError } from "@/locales/dinero/control/respuesta";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get("ref") ?? "";
  if (!/^ARC-[\w-]{1,60}$/.test(ref)) return new NextResponse("Falta el video.", { status: 400 });
  const token = await leerToken();
  if (!token) return new NextResponse("Entra de nuevo.", { status: 401 });
  const v = await obtenerRepositorio().abrirVideo(token, { archivo: ref }, pedazoPedido(req.headers));
  if (!v.ok) return respuestaError(v.mensaje, v.error);
  return pasarVideo(v.valor);
}
