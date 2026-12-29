/**
 * El video que se está moderando: `/videos/archivo?id=VD-00001`. Lo pide el navegador por partes (Range)
 * para poder adelantar y devolver; el permiso lo revisa el servidor con la sesión de quien mira.
 */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { respuestaError } from "@/locales/dinero/control/respuesta";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^VD-\d+$/.test(id)) return new NextResponse("Falta el video.", { status: 400 });
  const token = await leerToken();
  if (!token) return new NextResponse("Entra de nuevo.", { status: 401 });
  const v = await obtenerRepositorio().bajarVideo(token, id);
  if (!v.ok) return respuestaError(v.mensaje, v.error);
  const { contenido, tipoContenido } = v.valor;
  const todo = typeof contenido === "string" ? new TextEncoder().encode(contenido) : new Uint8Array(contenido);
  const cabeceras = { "Content-Type": tipoContenido, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!rango || (!rango[1] && !rango[2])) return new Response(todo, { headers: cabeceras });
  const total = todo.byteLength;
  const desde = rango[1] ? Number(rango[1]) : Math.max(0, total - Number(rango[2]));
  const hasta = rango[1] && rango[2] ? Math.min(Number(rango[2]), total - 1) : total - 1;
  if (desde > hasta || desde >= total) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  return new Response(todo.slice(desde, hasta + 1), { status: 206, headers: { ...cabeceras, "Content-Range": `bytes ${desde}-${hasta}/${total}` } });
}
