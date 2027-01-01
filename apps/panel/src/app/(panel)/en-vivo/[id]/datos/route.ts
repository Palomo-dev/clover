/** Un en vivo como está ahora: lo pide la sala cada 3 segundos. Con la misma sesión y el mismo permiso de la página. */
import { NextResponse, type NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import type { CodigoError } from "@/datos/tipos/comun";
import { leerToken } from "@/locales/sesion";

export const dynamic = "force-dynamic";

const ESTADO: Partial<Record<CodigoError, number>> = { sin_permiso: 403, no_encontrado: 404 };
const SIN_GUARDAR = { "Cache-Control": "private, no-store" };

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [token, { id }] = await Promise.all([leerToken(), params]);
  if (!token) return NextResponse.json({ mensaje: "Ingresa de nuevo." }, { status: 401, headers: SIN_GUARDAR });
  const r = await obtenerRepositorio().enVivo(token, id);
  if (!r.ok) return NextResponse.json({ mensaje: r.mensaje }, { status: ESTADO[r.error] ?? 502, headers: SIN_GUARDAR });
  return NextResponse.json(r.valor, { headers: SIN_GUARDAR });
}
