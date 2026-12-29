/** A9 · lo que comparten la cola y el detalle: la ruta, las pestañas, los nombres y los textos cortos. */
import type { ClavePersona } from "@/datos/tipos/comun";
import type { FilaCaso, OrigenCaso, ParticipanteCaso, PestanaReclamos } from "@/datos/tipos/dinero";
import { fecha } from "@/locales/formato";

export const RUTA = "/reclamos";

/** «Cerrados» junta los tres tipos; las otras tres son lo que falta por resolver. */
export type PestanaPantalla = PestanaReclamos | "cerrados";

export const PESTANAS: PestanaReclamos[] = ["casos", "alertas", "bloqueos"];

export const PESTANA_DE_TIPO: Record<FilaCaso["tipo"], PestanaReclamos> = { soporte: "casos", alerta: "alertas", bloqueo: "bloqueos" };

/** «Juan Carlos Pineda» o, si la cuenta no tiene nombre, su alias. */
export const nombreDe = (u: ParticipanteCaso["usuario"]) => u.nombre ?? u.alias;

export const ORIGEN: Record<OrigenCaso, string> = {
  usuario: "La reportó una persona",
  asistente: "La marcó el asistente",
  regla: "Regla automática",
  persona: "La marcó el equipo",
  sistema: "La marcó el sistema",
};

/** Cómo terminó, en dos palabras, para la cola de cerrados: «Con información», «Descartada». */
export function resultadoCorto(resultado: string): string {
  if (/con información/i.test(resultado)) return "Con información";
  if (/^Alerta descartada/.test(resultado)) return "Descartada";
  if (/^Cuentas? bloqueada/.test(resultado)) return "Cuenta bloqueada";
  if (/^Bloqueo levantado/.test(resultado)) return "Levantado";
  if (/^Bloqueo mantenido/.test(resultado)) return "Mantenido";
  if (/^Boleto .* emitido/.test(resultado)) return "Boleto emitido";
  if (/^Devolución/.test(resultado)) return "Devuelto";
  if (/sin acción/i.test(resultado)) return "Sin acción";
  return "Resuelto";
}

/** Vence hoy o ya venció. */
export const urge = (f: FilaCaso, ahora: string) => f.vence < ahora || fecha(f.vence) === fecha(ahora);

/** Cuántos casos abiertos tiene cada persona del equipo. */
export function casosPorPersona(filas: FilaCaso[]): Partial<Record<ClavePersona, number>> {
  const n: Partial<Record<ClavePersona, number>> = {};
  for (const f of filas) if (f.responsable) n[f.responsable] = (n[f.responsable] ?? 0) + 1;
  return n;
}
