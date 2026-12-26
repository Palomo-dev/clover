"use server";
/** Acciones de Juego responsable. Ninguna quita ni acorta una pausa o una autoexclusión: el servidor tampoco lo permite. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import type { DatosDePersona, PlazoExclusion } from "@/datos/tipos/servidor";
import { defRegla, FACTOR } from "@/locales/servidor/juego-reglas";
import { leerToken } from "@/locales/sesion";
import { aEstado, avisar, leerMotivo, type EstadoAccion } from "./comun";

const RUTA = "/juego";
const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const marcado = (fd: FormData, k: string) => ["on", "si", "true"].includes(String(fd.get(k) ?? ""));
const falta = (campo: string, mensaje: string): EstadoAccion => ({ ok: false, error: "estado_invalido", mensaje, campos: { [campo]: mensaje } });
const motivo = (fd: FormData) => {
  const m = leerMotivo(fd);
  return { codigo: m.codigo ?? "", detalle: (m.detalle ?? "").trim() };
};
const plazo = (fd: FormData): PlazoExclusion | undefined => (["6_meses", "1_ano", "sin_fecha"] as const).find((p) => p === texto(fd, "plazo"));

async function correr<T>(fd: FormData, fn: (repo: Repositorio, token: string) => Promise<Resultado<T>>, despues?: (valor: T) => string): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  if (!r.ok) return aEstado(r);
  if (r.mensaje) await avisar(r.mensaje);
  revalidatePath("/", "layout");
  const v = texto(fd, "volver");
  redirect(despues ? despues(r.valor) : v.startsWith("/") && !v.startsWith("//") ? v : RUTA);
}

export interface EstadoDatos extends EstadoAccion {
  datos?: DatosDePersona;
}
/** Los datos vuelven solo a quien los pidió: no pasan por la dirección ni quedan guardados en la página. */
export async function verDatosPersona(_: EstadoDatos, fd: FormData): Promise<EstadoDatos> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await obtenerRepositorio().verDatosExclusion(token, texto(fd, "id"), motivo(fd));
  return r.ok ? { ok: true, datos: r.valor } : aEstado(r);
}

export async function anotarPedido(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "usuario")) return falta("usuario", "Escribe su código, correo, celular o cédula.");
  if (texto(fd, "mensaje").length < 5) return falta("mensaje", "Escribe lo que dijo la persona.");
  return correr(
    fd,
    (r, t) => r.anotarPedidoExclusion(t, { usuario: texto(fd, "usuario"), canal: texto(fd, "canal") || "otro", mensaje: texto(fd, "mensaje"), desdeLaCuenta: texto(fd, "desde") === "si" }),
    (id) => `${RUTA}?pedido=${encodeURIComponent(id)}`,
  );
}

export async function mandarCodigoPedido(_: EstadoAccion, fd: FormData) {
  const p = plazo(fd);
  if (!p) return falta("plazo", "Elige por cuánto tiempo.");
  return correr(fd, (r, t) => r.codigoPedidoExclusion(t, texto(fd, "id"), p));
}

export async function aplicarPedido(_: EstadoAccion, fd: FormData) {
  const p = plazo(fd);
  if (!p) return falta("plazo", "Elige por cuánto tiempo.");
  if (!/^\d{4,8}$/.test(texto(fd, "codigo"))) return falta("codigo", "Escribe el código que te dictó la persona.");
  if (!marcado(fd, "es_la_persona")) return falta("es_la_persona", "Confirma que lo pidió la propia persona.");
  if (texto(fd, "explicacion").length < 20) return falta("explicacion", "Cuéntalo en 20 letras o más.");
  return correr(
    fd,
    (r, t) => r.aplicarPedidoExclusion(t, texto(fd, "id"), { plazo: p, codigo: texto(fd, "codigo"), explicacion: texto(fd, "explicacion"), esLaPersona: true }),
    (codigo) => `${RUTA}?pestana=autoexclusiones&id=${encodeURIComponent(codigo)}`,
  );
}

export async function descartarPedido(_: EstadoAccion, fd: FormData) {
  if (texto(fd, "nota").length < 20) return falta("nota", "Cuéntalo en 20 letras o más.");
  return correr(fd, (r, t) => r.descartarPedidoExclusion(t, texto(fd, "id"), texto(fd, "nota")));
}

export async function pedirVerificacion(_: EstadoAccion, fd: FormData) {
  return correr(fd, (r, t) => r.verificarIntento(t, texto(fd, "id")));
}

export async function decidirCuenta(_: EstadoAccion, fd: FormData) {
  if (texto(fd, "nota").length < 20) return falta("nota", "Cuéntalo en 20 letras o más.");
  return correr(fd, (r, t) => r.decidirIntento(t, texto(fd, "id"), texto(fd, "decision") === "misma_persona" ? "misma_persona" : "otra_persona", texto(fd, "nota")));
}

/** Los valores llegan como los lee una persona («50.000», «80» %, «7» días) y salen en la unidad del servidor. */
export async function proponerRegla(_: EstadoAccion, fd: FormData) {
  const forma = defRegla(texto(fd, "base"))?.forma;
  if (!forma) return falta("valor_0", "No encontramos esa regla.");
  const clave = texto(fd, "id");
  if (forma === "telefono") {
    if (!/\d{3}/.test(texto(fd, "valor_0"))) return falta("valor_0", "Escribe el número de la línea.");
    return correr(fd, (r, t) => r.proponerParametro(t, clave, texto(fd, "valor_0"), motivo(fd)));
  }
  const cuantos = Math.min(8, Math.max(1, Number(texto(fd, "cuantos")) || 1));
  const valores: number[] = [];
  for (let i = 0; i < cuantos; i++) {
    const crudo = texto(fd, `valor_${i}`).replace(/[.\s$]/g, "");
    if (!/^\d+$/.test(crudo)) return falta(`valor_${i}`, "Escribe un número entero.");
    valores.push(Number(crudo) * (FACTOR[forma] ?? 1));
  }
  return correr(fd, (r, t) => r.proponerParametro(t, clave, texto(fd, "lista") === "si" ? valores : (valores[0] ?? 0), motivo(fd)));
}
