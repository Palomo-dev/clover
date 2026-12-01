import type { ClavePersona, DobleAprobacion, IdRifa } from "../datos/tipos/comun";

export type EstadoDobleAprobacion = "falta_segunda" | "completa" | "rechazada";

export function estadoDobleAprobacion(d: DobleAprobacion): EstadoDobleAprobacion {
  if (d.rechazo) return "rechazada";
  return d.segunda ? "completa" : "falta_segunda";
}

/**
 * ¿Puede `quien` dar la segunda aprobación? Nunca la misma persona que dio la
 * primera (COMUN §8.3). El permiso se revisa aparte con `tienePermiso`.
 */
export function puedeSegundaAprobacion(d: DobleAprobacion, quien: ClavePersona): boolean {
  return estadoDobleAprobacion(d) === "falta_segunda" && d.primera.quien !== quien;
}

/** Registro de quién tocó cada rifa, para la separación de funciones. */
export interface Participacion {
  rifa: IdRifa;
  aprobo?: ClavePersona;
  fuente1?: ClavePersona;
  fuente2?: ClavePersona;
  confirmo?: ClavePersona;
}

export type RazonBloqueo = "aprobo_la_rifa" | "capturo_una_fuente" | "pidio_el_desembolso" | "misma_persona";

/**
 * Separación de funciones en un sorteo (COMUN §8.4 y §11.4): quien aprobó la rifa
 * no captura ni confirma su sorteo, y las tres personas del sorteo (fuente 1,
 * fuente 2 y confirmación) son distintas. Devuelve la razón del bloqueo o null.
 */
export function bloqueoSorteo(
  p: Participacion,
  quien: ClavePersona,
  paso: "fuente1" | "fuente2" | "confirmar",
): RazonBloqueo | null {
  if (p.aprobo === quien) return "aprobo_la_rifa";
  const otros = (["fuente1", "fuente2", "confirmo"] as const)
    .filter((k) => k !== (paso === "confirmar" ? "confirmo" : paso))
    .map((k) => p[k]);
  if (otros.includes(quien)) return "capturo_una_fuente";
  return null;
}

/** Quien pide un desembolso no lo aprueba (COMUN §8.4). */
export function bloqueoDesembolso(pidio: ClavePersona, quien: ClavePersona): RazonBloqueo | null {
  return pidio === quien ? "pidio_el_desembolso" : null;
}
