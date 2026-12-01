/**
 * Equipo del panel frente a las cuentas de la API.
 *
 * La API solo tiene dos roles de panel (`administrador` y `fiscalizador`); el panel
 * tiene seis (operaciones, finanzas, moderación, cumplimiento, superadministrador y
 * fiscalización). Por eso cada cuenta de la API se lleva a una persona del equipo
 * (`ClavePersona`) y los permisos salen de `reglas/permisos.ts` con el rol de esa
 * persona. Las cuentas del equipo las siembra `backend/scripts/sembrar.py`.
 */
import type { ClavePersona, Persona } from "../tipos/comun";
import type { UsuarioPublico } from "./contrato";
import { EQUIPO } from "../ejemplo/equipo";

/**
 * Correo de cada persona del equipo en la API. Santiago Mejía y Daniel Cárdenas
 * todavía no están sembrados en el backend (ver BRECHAS-api.md): con ellos la API
 * responde «Esta cuenta no tiene acceso al panel».
 */
export const CORREO_POR_CLAVE: Record<ClavePersona, string> = {
  agomez: "andrea.gomez@clover.example",
  jtorres: "julian.torres@clover.example",
  crios: "camila.rios@clover.example",
  smejia: "santiago.mejia@clover.example",
  vortiz: "valentina.ortiz@clover.example",
  dcardenas: "daniel.cardenas@clover.example",
  "fiscal.01": "fiscal.01@autoridad.example",
};

const sinTildes = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Lo que la persona escribe en «Usuario» (agomez o su correo) → correo para pedir el código. */
export function correoDeUsuario(usuario: string): string | null {
  const u = usuario.trim().toLowerCase();
  if (!u) return null;
  if (u.includes("@")) return u;
  return (CORREO_POR_CLAVE as Record<string, string | undefined>)[u] ?? null;
}

/** Persona del equipo por su nombre completo («Andrea Gómez»), como lo devuelve el historial de la API. */
export function claveDeNombre(nombre: string | null | undefined): ClavePersona | undefined {
  if (!nombre) return undefined;
  const n = sinTildes(nombre);
  return EQUIPO.find((p) => sinTildes(p.nombre) === n)?.clave;
}

/** Cuenta de la API → persona del equipo. `null` si la cuenta no es del equipo del panel. */
export function claveDeUsuarioApi(u: Pick<UsuarioPublico, "correo" | "nombres" | "apellidos" | "roles">): ClavePersona | null {
  const correo = (u.correo ?? "").toLowerCase();
  const porCorreo = (Object.entries(CORREO_POR_CLAVE) as [ClavePersona, string][]).find(([, c]) => c === correo);
  if (porCorreo) return porCorreo[0];
  if (u.roles.includes("fiscalizador")) return "fiscal.01";
  if (!u.roles.includes("administrador")) return null;
  // Administrador con otro correo: inicial del nombre + primer apellido (Andrea Gómez → agomez).
  const inicial = sinTildes(u.nombres ?? "").slice(0, 1);
  const apellido = sinTildes(u.apellidos ?? "").split(/\s+/)[0] ?? "";
  const clave = `${inicial}${apellido}`;
  return EQUIPO.find((p) => p.clave === clave)?.clave ?? null;
}

export function personaDe(clave: ClavePersona | undefined): Persona | undefined {
  return clave ? EQUIPO.find((p) => p.clave === clave) : undefined;
}

/** «andrea.gomez@clover.example» → «a•••@clover.example». */
export function enmascararCorreo(correo: string): string {
  const [usuario = "", dominio = ""] = correo.split("@");
  return `${usuario.slice(0, 1)}•••@${dominio}`;
}
