/**
 * El video que se está moderando: `/videos/archivo?id=VD-00001`. Lo pide el navegador por partes (Range)
 * para poder adelantar y devolver; el permiso lo revisa el servidor con la sesión de quien mira.
 */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { pasarVideo, pedazoPedido, respuestaError } from "@/locales/dinero/control/respuesta";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^VD-\d+$/.test(id)) return new NextResponse("Falta el video.", { status: 400 });
  const token = await leerToken();
  if (!token) return new NextResponse("Entra de nuevo.", { status: 401 });
  const v = await obtenerRepositorio().abrirVideo(token, { video: id }, pedazoPedido(req.headers));
  if (!v.ok) return respuestaError(v.mensaje, v.error);
  return pasarVideo(v.valor);
}
