/**
 * Solo en desarrollo con datos de ejemplo: entra como una persona del equipo y
 * va a una ruta, para capturas y pruebas (`plan/foto.mjs`). Hace el ingreso real
 * de dos pasos con las credenciales de ensayo y deja el registro en la bitácora.
 * En producción o con CLOVER_DATOS=api responde 404.
 */
import { NextResponse, type NextRequest } from "next/server";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import { COOKIE_SESION } from "@/locales/sesion";

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV !== "development" || fuenteDeDatos() !== "ejemplo") {
    return new NextResponse("No encontrado", { status: 404 });
  }
  const como = req.nextUrl.searchParams.get("como") ?? "agomez";
  const ir = req.nextUrl.searchParams.get("ir") ?? "/";
  const destino = ir.startsWith("/") && !ir.startsWith("//") ? ir : "/";
  const repo = obtenerRepositorio();
  const paso1 = await repo.ingresar(como, CONTRASENA_ENSAYO);
  if (!paso1.ok) return new NextResponse(paso1.mensaje, { status: 400 });
  const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
  if (!paso2.ok) return new NextResponse(paso2.mensaje, { status: 400 });
  const res = NextResponse.redirect(new URL(destino, req.url));
  res.cookies.set(COOKIE_SESION, paso2.valor.token, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
