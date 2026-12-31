/** La primera foto del premio: `/premios/RF-…/foto`. No va bajo `/rifas/…/portada`: lo de ahí lo guarda la red de Amazon para todo el mundo. */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { servirFoto, sinFoto } from "@/locales/foto-servida";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const [token, { codigo }] = await Promise.all([leerToken(), params]);
  if (!token || !/^[A-Z]{2}-\d{1,12}$/.test(codigo)) return sinFoto();
  return servirFoto(req, (ancho, cabeceras) => obtenerRepositorio().abrirPortada(token, codigo, ancho, cabeceras));
}
