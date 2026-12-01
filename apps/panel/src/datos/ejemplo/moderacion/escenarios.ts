import type { Escenario } from "../escenarios";

/**
 * Escenarios del grupo «moderacion» para llegar a estados del diseño que solo se
 * alcanzan con acciones (acciones reales del repositorio, hechas por quien corresponde).
 *
 * - `a13-vacia`: «A13 · Cola vacía». Santiago Mejía decide los 36 videos que puede
 *   (aprueba los que cumplen y rechaza los que no) y Daniel Cárdenas aprueba VD-00316,
 *   que tiene tomado.
 *   /ensayo/escenario?nombre=a13-vacia&como=smejia&ir=/videos
 * - `a15-diste-la-primera`: Santiago pide la expulsión de sorteos.express desde
 *   Reportes (RP-00517); al abrir SN-00091 ve «Diste la primera aprobación…».
 *   /ensayo/escenario?nombre=a15-diste-la-primera&como=smejia&ir=/sanciones?id=SN-00091
 */
export const ESCENARIOS_MODERACION: Record<string, Escenario> = {
  "a13-vacia": async ({ repo, tokenDe }) => {
    const santiago = await tokenDe("smejia");
    const daniel = await tokenDe("dcardenas");
    for (let vuelta = 0; vuelta < 60; vuelta++) {
      const cola = await repo.colaVideos(santiago, { porPagina: 100 });
      const libre = cola.elementos.find((f) => !f.bloqueo);
      if (!libre) break;
      const d = await repo.detalleVideo(santiago, libre.id);
      const falla = d?.chequeos.some((c) => c.estado === "no_cumple") || d?.aprobarBloqueado;
      if (falla) {
        await repo.rechazarVideo(santiago, libre.id, {
          codigo: d?.borrador?.motivos?.[0] ?? "otro",
          detalle: d?.borrador?.textoUsuario ?? "El video no cumple una de las reglas de contenido de Clover.",
        });
      } else {
        await repo.aprobarVideo(santiago, libre.id);
      }
    }
    const resto = await repo.colaVideos(daniel, { porPagina: 100 });
    for (const f of resto.elementos) await repo.aprobarVideo(daniel, f.id);
  },

  "a15-diste-la-primera": async ({ repo, tokenDe }) => {
    const santiago = await tokenDe("smejia");
    await repo.sancionarReporte(santiago, "RP-00517", {
      sancion: { tipo: "expulsion" },
      motivo: { codigo: "suplantacion", detalle: "Tu perfil se hace pasar por Motos del Valle S.A.S. y pide pagos por fuera de Clover." },
      ocultarMensajes: true,
      avisarReportantes: true,
    });
  },
};
