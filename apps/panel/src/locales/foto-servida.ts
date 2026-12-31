/** Una imagen que manda el servidor, para ponerla en una página del panel. Si no hay, no manda nada y queda lo de abajo. */
import type { NextRequest } from "next/server";
import type { Resultado } from "@/datos/tipos/comun";

const DE_LA_FOTO = ["content-type", "content-length", "etag"];
export const sinFoto = () => new Response(null, { status: 204, headers: { "Cache-Control": "private, no-cache" } });

export async function servirFoto(req: NextRequest, abrir: (ancho: string, cabeceras: Record<string, string>) => Promise<Resultado<Response>>): Promise<Response> {
  const conoce = req.headers.get("if-none-match");
  const r = await abrir(req.nextUrl.searchParams.get("ancho") ?? "320", conoce ? { "if-none-match": conoce } : {});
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
