/**
 * Solo en desarrollo con datos de ejemplo: vuelve los datos a la semilla (historia del
 * 04/12/2026 10:42) conservando las sesiones abiertas. Útil después de un escenario.
 *   /ensayo/reiniciar?ir=/videos
 */
import { NextResponse, type NextRequest } from "next/server";
import { fuenteDeDatos, reiniciarRepositorio } from "@/datos";

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV !== "development" || fuenteDeDatos() !== "ejemplo") {
    return new NextResponse("No encontrado", { status: 404 });
  }
  reiniciarRepositorio();
  const ir = req.nextUrl.searchParams.get("ir");
  return ir && ir.startsWith("/") && !ir.startsWith("//")
    ? NextResponse.redirect(new URL(ir, req.url))
    : new NextResponse("Datos de ejemplo reiniciados.", { status: 200 });
}
