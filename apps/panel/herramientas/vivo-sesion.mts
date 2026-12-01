/**
 * Ingreso de verdad (dos pasos) para las pruebas en vivo, SOLO en ensayo.
 *
 * - La contraseña se lee en tiempo de ejecución de `backend/credenciales-ensayo.example.env`
 *   (`CLOVER_ENSAYO_<USUARIO>`); nunca se escribe en un archivo, mensaje ni consola.
 * - El código del segundo paso se lee del buzón simulado (`GET /ensayo/buzon`) y tampoco se imprime.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { RepositorioApi } from "../src/datos/api";
import { CORREO_POR_CLAVE } from "../src/datos/api/equipo";
import type { ClavePersona } from "../src/datos/tipos/comun";

export const BASE_API = (process.env.CLOVER_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const ARCHIVO = process.env.CLOVER_CREDENCIALES_ENSAYO ?? fileURLToPath(new URL("../../../backend/credenciales-ensayo.example.env", import.meta.url));

/** Contraseña de ensayo de una persona del equipo (no la imprimas). */
export function contrasenaDeEnsayo(clave: string): string {
  const nombre = `CLOVER_ENSAYO_${clave.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
  const linea = readFileSync(ARCHIVO, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${nombre}=`));
  if (!linea) throw new Error(`No hay credencial de ensayo para ${clave}`);
  return linea.slice(nombre.length + 1).trim();
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Último código de 6 cifras que llegó al buzón simulado después de `desde` (no lo imprimas). */
async function codigoDelBuzon(correo: string, desde: number): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${BASE_API}/ensayo/buzon?destino=${encodeURIComponent(correo)}`);
    const lista = (await res.json()) as { cuerpo: string; creado_en: string }[];
    const nuevo = lista
      .filter((m) => new Date(m.creado_en).getTime() >= desde - 2000)
      .sort((a, b) => a.creado_en.localeCompare(b.creado_en))
      .at(-1);
    const codigo = /\b(\d{6})\b/.exec(nuevo?.cuerpo ?? "")?.[1];
    if (codigo) return codigo;
    await espera(300);
  }
  throw new Error(`No llegó el código al buzón de ${correo}`);
}

/** Ingreso completo por el repositorio del panel. Devuelve el token (no lo imprimas). */
export async function ingresarEnVivo(repo: RepositorioApi, clave: ClavePersona): Promise<string> {
  const desde = Date.now();
  const p1 = await repo.ingresar(clave, contrasenaDeEnsayo(clave));
  if (!p1.ok) throw new Error(`Paso 1 de ${clave}: ${p1.error} · ${p1.mensaje}`);
  const codigo = await codigoDelBuzon(CORREO_POR_CLAVE[clave], desde);
  const p2 = await repo.verificarCodigo(p1.valor.intento, codigo);
  if (!p2.ok) throw new Error(`Paso 2 de ${clave}: ${p2.error} · ${p2.mensaje}`);
  return p2.valor.token;
}

/** Igual que `ingresarEnVivo`, pero también devuelve lo que el panel muestra en el paso 1 (sin secretos). */
export async function pasoUnoEnVivo(repo: RepositorioApi, clave: ClavePersona, contrasena: string) {
  return repo.ingresar(clave, contrasena);
}
