/** A7 · «Descargar corte de la pasarela» (CSV). */
import type { NextRequest } from "next/server";
import { descargar } from "../descarga";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return descargar(req, (repo, token) => repo.descargarCortePasarela(token));
}
