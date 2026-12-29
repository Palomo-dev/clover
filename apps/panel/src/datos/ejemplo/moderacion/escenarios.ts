import type { IdApelacion, IdSancion } from "@/datos/tipos/moderacion";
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
 * - `a16-vacia`: «Asistente al día». Santiago cierra las 12 conversaciones por revisar.
 *   /ensayo/escenario?nombre=a16-vacia&como=smejia&ir=/asistente
 * - `a14-al-dia`: Reportes sin pendientes: Santiago Mejía y Daniel Cárdenas los descartan.
 *   /ensayo/escenario?nombre=a14-al-dia&como=smejia&ir=/reportes
 * - `a15-al-dia`: Sanciones sin pendientes. Santiago Mejía, Daniel Cárdenas y Andrea Gómez deciden las
 *   apelaciones y las segundas aprobaciones; nadie decide lo que puso o pidió.
 *   /ensayo/escenario?nombre=a15-al-dia&como=smejia&ir=/sanciones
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

  "a16-vacia": async ({ repo, tokenDe }) => {
    const santiago = await tokenDe("smejia");
    const cola = await repo.colaAsistente(santiago, { porPagina: 100 });
    for (const f of cola.elementos) await repo.cerrarConversacionSinCambios(santiago, f.id, { codigo: "cumple", detalle: "" });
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

  "a14-al-dia": async ({ repo, tokenDe }) => {
    const personas = await Promise.all([tokenDe("smejia"), tokenDe("dcardenas")]);
    const [santiago] = personas;
    if (!santiago) return;
    const cola = await repo.colaReportes(santiago, { porPagina: 100 });
    for (const f of cola.elementos) {
      // Un reporte tomado por otra persona lo decide ella.
      for (const token of personas) {
        const r = await repo.descartarReporte(token, f.id, { codigo: "no_incumple", detalle: "Revisamos el contenido y cumple las reglas." });
        if (r.ok) break;
      }
    }
  },
  "a15-al-dia": async ({ repo, tokenDe }) => {
    const personas = await Promise.all([tokenDe("smejia"), tokenDe("dcardenas"), tokenDe("agomez")]);
    const [santiago] = personas;
    if (!santiago) return;
    const cola = await repo.colaSanciones(santiago, { porPagina: 100 });
    for (const f of cola.elementos) {
      // El repositorio rechaza a quien no puede decidir: sigue la siguiente persona.
      for (const token of personas) {
        const r = f.id.startsWith("AP-")
          ? await repo.confirmarSancionApelada(token, f.id as IdApelacion, { codigo: "falta_probada", detalle: "Revisamos tu caso y la sanción corresponde a la falta." })
          : await repo.confirmarSegundaAprobacion(token, f.id as IdSancion, {
              codigo: f.pedido.clase === "expulsion" ? "estafa" : "identidad_aclarada",
              detalle: "Revisé la evidencia y estoy de acuerdo con el pedido.",
            });
        if (r.ok) break;
      }
    }
  },
};
