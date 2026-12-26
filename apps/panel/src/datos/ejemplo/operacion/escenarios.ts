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
  /** A6: Andrea Gómez envió el reporte previo de la RF-00163; falta que juegue la lotería. */
  "a6-reporte-enviado": async ({ repo, tokenDe }) => {
    const r = await repo.enviarReportePrevio(await tokenDe("agomez"), "RF-00163");
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** A6: Daniel Cárdenas pidió capturar de nuevo la fuente 2 de la RF-00139. */
  "a6-captura-pedida": async ({ repo, tokenDe }) => {
    const r = await repo.pedirNuevaCaptura(await tokenDe("dcardenas"), "RF-00139", 2, "Revisa el minuto 00:14:32 de la transmisión.");
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** A6: la corrección de la RF-00168 con las dos aprobaciones. */
  "a6-corregido": async ({ repo, tokenDe }) => {
    const r = await repo.aprobarCorreccionResultado(await tokenDe("agomez"), "RF-00168", { nota: "Revisé la fe de erratas y la grabación.", revisoEvidencias: true });
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** A4 · «Aprobadas»: la RF-00177 (5 garantías) y la RF-00172 (Verificada por Clover), por Andrea Gómez. */
  "a4-aprobadas": async ({ repo, tokenDe }) => {
    const andrea = await tokenDe("agomez");
    for (const id of ["RF-00172", "RF-00177"] as const) {
      const r = await repo.aprobarRifa(andrea, id);
      if (!r.ok) throw new Error(r.mensaje);
    }
  },
  /** A3 · «Quedaste al día»: todo lo que estaba por revisar, rechazado con un nuevo intento. */
  "a3-al-dia": async ({ repo, tokenDe }) => {
    const andrea = await tokenDe("agomez");
    for (;;) {
      const f = (await repo.colaPerfiles(andrea, {})).elementos[0];
      if (!f) return;
      const r = await repo.rechazarPerfil(andrea, f.id, { codigo: "cedula_borrosa", detalle: "Vuelve a tomar la foto de tu cédula con buena luz." }, { permitirNuevoIntento: true });
      if (!r.ok) throw new Error(r.mensaje);
    }
  },
  /** A4 · «Quedaste al día»: todo lo que estaba por revisar, devuelto. */
  "a4-al-dia": async ({ repo, tokenDe }) => {
    const andrea = await tokenDe("agomez");
    for (;;) {
      const f = (await repo.colaRevision(andrea, {})).elementos[0];
      if (!f) return;
      const r = await repo.devolverRifa(andrea, f.id, { motivos: ["fotos_insuficientes"], mensaje: "Sube tres fotos del premio en su caja sellada.", partioDelAsistente: false });
      if (!r.ok) throw new Error(r.mensaje);
    }
  },
  /** A05-2: en ensayo, la RF-00165 ya radicada en modo Simulado (RAD-2026-90012). */
  "a5-ensayo-radicada": async ({ repo, tokenDe }) => {
    await repo.radicar(await tokenDe("agomez"), "RF-00165");
  },
  /** A5 · «Autorizadas»: la RF-00167 con su resolución. */
  "a5-registrada": async ({ repo, tokenDe }) => {
    const r = await repo.registrarRespuesta(await tokenDe("agomez"), "RF-00167", {
      tipo: "autorizada", numero: "Res. 0000 de 2026", fechaResolucion: "2026-12-03", vigenteHasta: "2027-01-23",
      documento: { nombre: "respuesta-RAD-2026-00429.pdf", peso: "180 KB" },
    });
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** A5 · «Negadas»: la RF-00161. */
  "a5-negada": async ({ repo, tokenDe }) => {
    const r = await repo.registrarRespuesta(await tokenDe("agomez"), "RF-00161", {
      tipo: "negada", motivo: { codigo: "documentos_no_validos", detalle: "La póliza no cubre el plazo exigido por la autoridad." },
    });
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** A5 · «Quedaste al día»: se desistió de todos los trámites. */
  "a5-al-dia": async ({ repo, tokenDe }) => {
    const andrea = await tokenDe("agomez");
    for (;;) {
      const f = (await repo.colaAutorizaciones(andrea, {})).elementos[0];
      if (!f) return;
      const r = await repo.desistirTramite(andrea, f.id, { codigo: "rifador_retiro", detalle: "El rifador retiró la rifa." });
      if (!r.ok) throw new Error(r.mensaje);
    }
  },
  /** TA1b: Valentina Ortiz aprueba el armado de la RF-00231 que armó Andrea Gómez (doble control). */
  "ta1-armado": async ({ repo, tokenDe }) => {
    const r = await repo.aprobarArmado(await tokenDe("vortiz"), "RF-00231");
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** TA1b: Andrea Gómez propuso detener la RF-00231 ya armada; falta la segunda persona. */
  "ta1-detener": async ({ repo, tokenDe }) => {
    const a = await repo.aprobarArmado(await tokenDe("vortiz"), "RF-00231");
    if (!a.ok) throw new Error(a.mensaje);
    const r = await repo.detenerSorteo(await tokenDe("agomez"), "RF-00231", { codigo: "lista_con_error", detalle: "La lista sellada tiene un boleto repetido." });
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** TA1: la RF-00231 detenida por las dos personas. */
  "ta1-detenido": async ({ repo, tokenDe }) => {
    const valentina = await tokenDe("vortiz");
    const motivo = { codigo: "lista_con_error", detalle: "La lista sellada tiene un boleto repetido." };
    for (const r of [
      await repo.aprobarArmado(valentina, "RF-00231"),
      await repo.detenerSorteo(await tokenDe("agomez"), "RF-00231", motivo),
      await repo.detenerSorteo(valentina, "RF-00231", motivo),
    ])
      if (!r.ok) throw new Error(r.mensaje);
  },
  /** TA1d: el acta de la RF-00232 con las dos firmas. */
  "ta1-acta": async ({ repo, tokenDe }) => {
    const r = await repo.firmarActa(await tokenDe("vortiz"), "RF-00232", { vioElSorteo: true });
    if (!r.ok) throw new Error(r.mensaje);
  },
  /** TA1e: Andrea Gómez propuso seguir esperando la RF-00234; falta la segunda firma. */
  "ta1-falla-propuesta": async ({ repo, tokenDe }) => {
    const r = await repo.proponerFalla(await tokenDe("agomez"), "RF-00234", "seguir_esperando", { codigo: "sin_respuesta_red", detalle: "Sin respuesta en 10 min; red congestionada" });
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
