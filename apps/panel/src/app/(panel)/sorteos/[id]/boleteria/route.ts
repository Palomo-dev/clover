/**
 * A-22 · Reporte de boletería al cierre de ventas, descargable en CSV:
 * GET /sorteos/RF-00314/boleteria → vendidas, no vendidas y anuladas, una fila por número.
 * Si la API ofrece el PDF, `?formato=pdf` lleva a él.
 */
import { NextResponse } from "next/server";
import { obtenerRepositorio } from "@/datos";
import { nombreArchivo, TIPO_CONTENIDO } from "@/datos/archivos";
import type { IdRifa } from "@/datos/tipos/comun";
import { respuestaArchivo } from "@/locales/dinero/control/respuesta";
import { csvBoleteria } from "@/locales/operacion/boleteria";
import { leerToken } from "@/locales/sesion";

export async function GET(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await leerToken();
  if (!token) return new NextResponse("Inicia sesión para descargar el reporte.", { status: 401 });
  if (!/^RF-\d{5}$/.test(id)) return new NextResponse("No encontramos ese sorteo.", { status: 404 });
  const d = await obtenerRepositorio().detalleSorteo(token, id as IdRifa);
  if (!d) return new NextResponse("No encontramos ese sorteo o no puedes verlo.", { status: 404 });
  if (!d.boleteria) return new NextResponse("El reporte existe desde el cierre de ventas.", { status: 409 });
  if (new URL(peticion.url).searchParams.get("formato") === "pdf") {
    if (!d.boleteria.pdf) return new NextResponse("El PDF todavía no está disponible.", { status: 404 });
    return NextResponse.redirect(new URL(d.boleteria.pdf, peticion.url));
  }
  return respuestaArchivo({ nombre: nombreArchivo("csv", "boleteria", id), tipoContenido: TIPO_CONTENIDO.csv, contenido: csvBoleteria(id, d.boleteria) });
}
