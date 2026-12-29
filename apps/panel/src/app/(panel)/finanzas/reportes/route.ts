/** Finanzas · los reportes de derechos, comisiones y compradores: `/finanzas/reportes?cual=derechos&formato=pdf&desde=2026-12-01`. */
import { NextResponse, type NextRequest } from "next/server";
import type { FiltroLibro, LibroDescargable } from "@/datos/tipos/servidor";
import { descargar } from "../descarga";

export const dynamic = "force-dynamic";

const CUALES: LibroDescargable[] = ["derechos", "comisiones", "compradores"];

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const cual = CUALES.find((x) => x === q.get("cual"));
  const formato = (["pdf", "xlsx"] as const).find((x) => x === q.get("formato"));
  if (!cual || !formato) return new NextResponse("Falta decir cuál reporte.", { status: 400 });
  const de = (nombre: string) => q.get(nombre)?.trim() || undefined;
  const dia = (nombre: string) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(nombre) ?? "") ? (q.get(nombre) as string) : undefined);
  const crudo = { segmento: de("segmento"), busqueda: de("q"), loteria: de("loteria"), rifador: de("rifador"), desde: dia("desde"), hasta: dia("hasta") };
  const filtro = Object.fromEntries(Object.entries(crudo).filter(([, v]) => v !== undefined)) as FiltroLibro;
  return descargar(req, (repo, token) => repo.bajarLibro(token, cual, formato, filtro));
}
