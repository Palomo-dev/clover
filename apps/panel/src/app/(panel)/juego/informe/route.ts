/** Totales por mes, sin nombres ni cédulas: `/juego/informe?periodo=mes|trimestre|ano&formato=pdf|xlsx|csv&pais=CO&hoy=2026-12-26`. */
import type { NextRequest } from "next/server";
import { periodoInforme } from "@/locales/servidor/juego-periodo";
import { paisJuego } from "@/locales/servidor/juego-reglas";
import { descargar } from "../../finanzas/descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const f = q.get("formato");
  return descargar(req, (repo, token) =>
    repo.informeJuego(token, { ...periodoInforme(q.get("periodo"), q.get("hoy")), formato: f === "xlsx" || f === "csv" ? f : "pdf", pais: paisJuego(q.get("pais") ?? undefined).codigo }),
  );
}
