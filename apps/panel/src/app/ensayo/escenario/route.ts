/**
 * Solo en desarrollo con datos de ejemplo: aplica un escenario (acciones reales del
 * repositorio) y entra como una persona a una ruta. Para capturas de estados del
 * diseño que solo se alcanzan actuando. Uso:
 *   /ensayo/escenario?nombre=a6-no-coinciden&como=agomez&ir=/sorteos?id=RF-00139
 * Un escenario se aplica una sola vez por repositorio. OJO: cambia los datos que ve todo
 * el servidor; para volver a la semilla, GET /ensayo/reiniciar (conserva las sesiones).
 */
import { NextResponse, type NextRequest } from "next/server";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { ClavePersona } from "@/datos/tipos/comun";
import { ESCENARIOS_OPERACION } from "@/datos/ejemplo/operacion/escenarios";
import { ESCENARIOS_DINERO } from "@/datos/ejemplo/dinero/escenarios";
import { ESCENARIOS_MODERACION } from "@/datos/ejemplo/moderacion/escenarios";
import { COOKIE_SESION } from "@/locales/sesion";

const ESCENARIOS = { ...ESCENARIOS_OPERACION, ...ESCENARIOS_DINERO, ...ESCENARIOS_MODERACION };
/** Escenarios aplicados, por repositorio: si el repositorio se recrea, se pueden volver a aplicar. */
const aplicados = new WeakMap<object, Set<string>>();

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV !== "development" || fuenteDeDatos() !== "ejemplo") {
    return new NextResponse("No encontrado", { status: 404 });
  }
  const repo = obtenerRepositorio();
  const tokenDe = async (clave: ClavePersona) => {
    const p1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
    if (!p1.ok) throw new Error(p1.mensaje);
    const p2 = await repo.verificarCodigo(p1.valor.intento, CODIGO_ENSAYO);
    if (!p2.ok) throw new Error(p2.mensaje);
    return p2.valor.token;
  };
  const nombre = req.nextUrl.searchParams.get("nombre") ?? "";
  const escenario = ESCENARIOS[nombre];
  if (!escenario) {
    return new NextResponse(`Escenario desconocido. Hay: ${Object.keys(ESCENARIOS).join(", ") || "ninguno"}`, { status: 404 });
  }
  const hechos = aplicados.get(repo) ?? new Set<string>();
  aplicados.set(repo, hechos);
  if (!hechos.has(nombre)) {
    await escenario({ repo, tokenDe });
    hechos.add(nombre);
  }
  const como = (req.nextUrl.searchParams.get("como") ?? "agomez") as ClavePersona;
  const ir = req.nextUrl.searchParams.get("ir") ?? "/";
  const res = NextResponse.redirect(new URL(ir.startsWith("/") && !ir.startsWith("//") ? ir : "/", req.url));
  res.cookies.set(COOKIE_SESION, await tokenDe(como), { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
