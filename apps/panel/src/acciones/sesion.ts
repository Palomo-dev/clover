"use server";
/** A1 Ingreso: paso 1 (usuario y contraseña), paso 2 (código) y salir. */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import { COOKIE_SESION, leerToken } from "@/locales/sesion";

/** En internet la cookie solo viaja con https. En el computador o en la red de la casa el panel abre con http. */
const conHttps = async () => !(await headers()).get("origin")?.startsWith("http://");

export interface EstadoIngreso {
  paso: 1 | 2;
  usuario?: string;
  intento?: string;
  destino?: string;
  error?: string;
  bloqueada?: boolean;
}

export async function ingresar(_previo: EstadoIngreso, fd: FormData): Promise<EstadoIngreso> {
  const usuario = String(fd.get("usuario") ?? "").trim();
  const contrasena = String(fd.get("contrasena") ?? "");
  // Con datos de ejemplo y con la API: usuario y contraseña, y después el código.
  if (!usuario || !contrasena) return { paso: 1, usuario, error: "Escribe tu usuario y tu contraseña." };
  const r = await obtenerRepositorio().ingresar(usuario, contrasena);
  if (!r.ok) return { paso: 1, usuario, error: r.mensaje, bloqueada: r.error === "cuenta_bloqueada" };
  return { paso: 2, usuario, intento: r.valor.intento, destino: r.valor.destino };
}

export async function verificarCodigo(previo: EstadoIngreso, fd: FormData): Promise<EstadoIngreso> {
  const codigo = String(fd.get("codigo") ?? "").replace(/\D/g, "");
  if (!previo.intento) return { paso: 1, error: "El código venció. Vuelve a ingresar." };
  if (codigo.length !== 6) return { ...previo, error: "Escribe las seis cifras del código." };
  const repo = obtenerRepositorio();
  const r = await repo.verificarCodigo(previo.intento, codigo);
  if (!r.ok) {
    // Código vencido, intento inexistente o demasiados intentos: se vuelve a escribir usuario y contraseña.
    return (r.error === "codigo_invalido" && /venció|vuelve a escribir/i.test(r.mensaje)) || r.error === "cuenta_bloqueada"
      ? { paso: 1, usuario: previo.usuario, error: r.mensaje }
      : { ...previo, error: r.mensaje };
  }
  (await cookies()).set(COOKIE_SESION, r.valor.token, { httpOnly: true, secure: await conHttps(), sameSite: "lax", path: "/", maxAge: 60 * 60 * 10 });
  const sesion = await repo.sesion(r.valor.token);
  redirect(sesion?.persona.rol === "fiscalizacion" ? "/fiscalizacion/rifas" : "/tablero");
}

export async function salir(): Promise<void> {
  const token = await leerToken();
  if (token) await obtenerRepositorio().salir(token);
  (await cookies()).delete(COOKIE_SESION);
  redirect("/ingreso");
}
