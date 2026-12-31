/** La foto de perfil de una persona: `/perfiles/US-…/foto`. Si no tiene, no manda nada y quedan sus iniciales. */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { servirFoto, sinFoto } from "@/locales/foto-servida";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const [token, { codigo }] = await Promise.all([leerToken(), params]);
  if (!token || !/^[A-Z]{2}-\d{1,12}$/.test(codigo)) return sinFoto();
  return servirFoto(req, (ancho, cabeceras) => obtenerRepositorio().abrirFotoPersona(token, codigo, ancho, cabeceras));
}
