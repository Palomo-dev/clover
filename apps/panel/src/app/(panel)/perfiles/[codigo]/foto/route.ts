/** La foto de perfil de una persona: `/perfiles/US-…/foto`. Si no tiene, no manda nada y quedan sus iniciales. */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

const DE_LA_FOTO = ["content-type", "content-length", "etag"];
const sinFoto = () => new Response(null, { status: 204, headers: { "Cache-Control": "private, no-cache" } });

export async function GET(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const [token, { codigo }] = await Promise.all([leerToken(), params]);
  if (!token || !/^[A-Z]{2}-\d{1,12}$/.test(codigo)) return sinFoto();
  const conoce = req.headers.get("if-none-match");
  const r = await obtenerRepositorio().abrirFotoPersona(token, codigo, req.nextUrl.searchParams.get("ancho") ?? "320", conoce ? { "if-none-match": conoce } : {});
  if (!r.ok) return sinFoto();
  const igual = r.valor.status === 304;
  if (!igual && !r.valor.headers.get("content-type")?.startsWith("image/")) {
    void r.valor.body?.cancel();
    return sinFoto();
  }
  const cabeceras = new Headers({ "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" });
  for (const c of DE_LA_FOTO) {
    const v = r.valor.headers.get(c);
    if (v) cabeceras.set(c, v);
  }
  return new Response(igual ? null : r.valor.body, { status: igual ? 304 : 200, headers: cabeceras });
}
