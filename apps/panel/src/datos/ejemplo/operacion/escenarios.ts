import type { Escenario } from "../escenarios";

/**
 * Escenarios del grupo «operacion» para llegar a estados del diseño que solo se
 * alcanzan con acciones (acciones reales del repositorio, con las personas que tocan).
 */
export const ESCENARIOS_OPERACION: Record<string, Escenario> = {
  /** A06-1: la fuente 2 de la RF-00139 se capturó de nuevo con 7314 (no coincide con 7341). */
  "a6-no-coinciden": async ({ repo, tokenDe }) => {
    const daniel = await tokenDe("dcardenas");
    await repo.pedirNuevaCaptura(daniel, "RF-00139", 2, "Revisa el minuto 00:14:32 de la transmisión.");
    await repo.capturarFuente(await tokenDe("vortiz"), "RF-00139", 2, {
      tipo: "Grabación de la transmisión en vivo del sorteo",
      premio: { numero: "7314", serie: "112" },
      numeroSorteo: "2867",
      fechaSorteo: "2026-12-03",
      evidencia: { nombre: "transmision-2867.mp4", peso: "38 MB", nota: "minuto 00:14:32" },
    });
  },
  /** A05-2: en ensayo, la RF-00165 ya radicada en modo Simulado (RAD-2026-90012). */
  "a5-ensayo-radicada": async ({ repo, tokenDe }) => {
    await repo.radicar(await tokenDe("agomez"), "RF-00165");
  },
  /** TA1b: Valentina Ortiz aprueba el armado de la RF-00231 que armó Andrea Gómez (doble control). */
  "ta1-armado": async ({ repo, tokenDe }) => {
    const r = await repo.aprobarArmado(await tokenDe("vortiz"), "RF-00231");
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** Insignia de rifador verificado en A3: Andrés Muñoz (rifador) aprobado por Andrea Gómez. */
  "a3-rifador-aprobado": async ({ repo, tokenDe }) => {
    const r = await repo.aprobarPerfil(await tokenDe("agomez"), "US-100745", {
      revisionConfirmada: true,
      nota: "Revisé la cédula y la selfie a mano: coinciden y la prueba de vida es válida.",
    });
    if (!r.ok) throw new Error(r.mensaje);
  },
};
