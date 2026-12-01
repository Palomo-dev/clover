/**
 * Equipo de ejemplo (COMUN §5) y credenciales de ensayo.
 * Son valores inventados SOLO para el entorno de ejemplo: nunca credenciales reales.
 */
import type { ClavePersona, Persona } from "../tipos/comun";

export const EQUIPO: Persona[] = [
  { clave: "agomez", nombre: "Andrea Gómez", iniciales: "AG", rol: "operaciones", rolTexto: "Operaciones" },
  { clave: "jtorres", nombre: "Julián Torres", iniciales: "JT", rol: "operaciones", rolTexto: "Operaciones" },
  { clave: "crios", nombre: "Camila Ríos", iniciales: "CR", rol: "finanzas", rolTexto: "Finanzas" },
  { clave: "smejia", nombre: "Santiago Mejía", iniciales: "SM", rol: "moderacion", rolTexto: "Moderación" },
  { clave: "vortiz", nombre: "Valentina Ortiz", iniciales: "VO", rol: "cumplimiento", rolTexto: "Cumplimiento" },
  { clave: "dcardenas", nombre: "Daniel Cárdenas", iniciales: "DC", rol: "superadministrador", rolTexto: "Superadministrador" },
  { clave: "fiscal.01", nombre: "fiscal.01", iniciales: "F1", rol: "fiscalizacion", rolTexto: "Fiscalización · solo lectura" },
];

export function persona(clave: ClavePersona): Persona {
  const p = EQUIPO.find((x) => x.clave === clave);
  if (!p) throw new Error(`Persona desconocida: ${clave}`);
  return p;
}

/** Contraseña de ensayo, igual para todo el equipo de ejemplo. */
export const CONTRASENA_ENSAYO = "trebol-ensayo-2026";
/** Código del segundo paso que acepta el adaptador simulado. */
export const CODIGO_ENSAYO = "246810";
/** Intentos antes de bloquear la cuenta (A1, estado «Cuenta bloqueada»). */
export const INTENTOS_MAXIMOS = 5;
/** Destino enmascarado del código, por persona. */
export const DESTINO_CODIGO: Record<ClavePersona, string> = {
  agomez: "al celular terminado en 45",
  jtorres: "al celular terminado en 12",
  crios: "al celular terminado en 78",
  smejia: "al celular terminado en 30",
  vortiz: "al celular terminado en 61",
  dcardenas: "al celular terminado en 04",
  "fiscal.01": "al correo institucional registrado",
};
