/**
 * Pruebas del repositorio de ejemplo del grupo 3 (A13–A16): conteos exactos del
 * diseño, motivo obligatorio, doble aprobación, solo lectura, datos enmascarados y
 * el camino feliz de cada acción.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { ClavePersona } from "../../tipos/comun";
import type { MotivoModeracion } from "../../tipos/moderacion";
import { crearRepositorioEjemplo } from "../index";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "../equipo";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;

async function entrar(repo: Repo, clave: ClavePersona): Promise<string> {
  const paso1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!paso1.ok) throw new Error(paso1.mensaje);
  const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
  if (!paso2.ok) throw new Error(paso2.mensaje);
  return paso2.valor.token;
}

const motivo = (codigo: string, detalle: string, extra: Partial<MotivoModeracion> = {}): MotivoModeracion => ({ codigo, detalle, ...extra });

let repo: Repo;
let santiago: string;

beforeEach(async () => {
  repo = crearRepositorioEjemplo("ensayo");
  santiago = await entrar(repo, "smejia");
});

describe("conteos del diseño", () => {
  it("pendientes del menú: Videos 37, Reportes 21, Sanciones 5, Calidad del asistente 12", async () => {
    const p = await repo.pendientes();
    expect([p.A13, p.A14, p.A15, p.A16]).toEqual([37, 21, 5, 12]);
  });

  it("A13: resumen y primera página como en la mesa", async () => {
    const cola = await repo.colaVideos(santiago, {});
    expect(cola.resumen).toMatchObject({ porRevisar: 37, riesgoAlto: 3, riesgoMedio: 3, riesgoBajo: 31 });
    expect(cola.resumen.masAntiguo?.recibido).toBe("2026-12-03T14:16:00-05:00");
    expect(cola.total).toBe(37);
    expect(cola.elementos.map((f) => f.id)).toEqual([
      "VD-00314", "VD-00318", "VD-00322", "VD-00309", "VD-00311", "VD-00316", "VD-00304", "VD-00306",
    ]);
    const segunda = await repo.colaVideos(santiago, { pagina: 2 });
    expect(segunda.elementos).toHaveLength(8);
    expect(segunda.elementos.every((f) => f.riesgo === "bajo")).toBe(true);
  });

  it("A13: el detalle de VD-00314 trae lo que pinta la mesa", async () => {
    const d = await repo.detalleVideo(santiago, "VD-00314");
    expect(d?.rifa).toMatchObject({ id: "RF-00179", boletos: 100, precio: 45_000, vendidos: 41, disponibles: 59, enVentaDesde: "2026-11-27" });
    expect(d?.rifador).toMatchObject({ nombre: "Ciclo Andes S.A.S.", rifasRealizadas: 3, premiosEntregados: 3, videosPublicados: 6 });
    expect(d?.rifador.rechazados90.map((r) => r.id)).toEqual(["VD-00279", "VD-00288"]);
    expect(d?.rifador.reportesAbiertos).toEqual([{ reporte: "RP-00511", video: "VD-00297" }]);
    expect(d?.chequeos.find((c) => c.estado === "no_cumple")?.codigo).toBe("promesas");
    expect(d?.fotogramas.filter((f) => f.hallazgo).map((f) => f.inicio)).toEqual([5, 15]);
    expect(d?.responsable?.clave).toBe("smejia");
    expect(d?.bloqueo).toBeUndefined();
    expect(d?.historial[0]?.accion).toBe("Tomó el video para revisión");
  });

  it("A14: 21 objetivos con 34 reportes, por riesgo, por tipo y los que vencen hoy", async () => {
    const cola = await repo.colaReportes(santiago, {});
    expect(cola.resumen).toEqual({
      porRevisar: 21, reportes: 34, riesgoAlto: 4, riesgoMedio: 9, riesgoBajo: 8, vencenHoy: 4, enCalidadDelAsistente: 2,
    });
    expect(cola.porTipo).toEqual({ video: 4, perfil: 5, mensaje: 9, grupo: 3 });
    expect(cola.elementos.map((f) => `${f.id} ${f.reportes}`)).toEqual([
      "RP-00510 3", "RP-00511 2", "RP-00514 4", "RP-00517 2", "RP-00503 1", "RP-00505 1", "RP-00508 1", "RP-00520 1",
    ]);
    expect(cola.elementos[1]?.reportado).toBe("VD-00297 · Ciclo Andes S.A.S.");
  });

  it("A15: pendientes, pestañas y suspendidos como en las mesas", async () => {
    const cola = await repo.colaSanciones(santiago, {});
    expect(cola.resumen).toMatchObject({ pendientes: 5, apelaciones: 3, segundaAprobacion: 2, advertidos: 48, suspendidos: 17, expulsados: 9 });
    expect(cola.elementos.map((f) => f.id)).toEqual(["SN-00052", "SN-00088", "AP-00023", "AP-00024", "AP-00025"]);
    const susp = await repo.colaSanciones(santiago, { pestana: "suspendidos" });
    expect(susp.total).toBe(17);
    expect(susp.elementos.map((f) => `${f.id} ${f.estado}`)).toEqual([
      "SN-00081 suspendido", "SN-00082 suspendido", "SN-00068 suspendido", "SN-00074 suspendido", "SN-00079 apelada", "SN-00053 suspendido",
    ]);
    const d = await repo.detalleSancion(santiago, "SN-00053");
    expect(d?.clase === "sancion" && d.tiempo).toEqual({ cumplidos: 50, total: 90, faltan: 40 });
  });

  it("A16: 12 por revisar, orígenes y consumo", async () => {
    const cola = await repo.colaAsistente(santiago, {});
    expect(cola.resumen).toEqual({
      porRevisar: 12, riesgoAlto: 2, riesgoMedio: 3, riesgoBajo: 7,
      porOrigen: { queja: 4, duda: 2, deteccion: 4, respuesta_automatica: 2 },
    });
    expect(cola.elementos.map((f) => f.id)).toEqual(["AS-02836", "AS-02838", "AS-02826", "AS-02829", "AS-02833", "AS-02817", "AS-02820"]);
    const consumo = await repo.consumoAsistente(santiago, {});
    expect(consumo.elementos.map((f) => `${f.alias} ${f.costo} ${f.uso} ${f.estado}`)).toEqual([
      "Tecno Pereira S.A.S. 20340 102 alcanzado", "juanca88 4878 98 cerca", "Motos del Valle S.A.S. 13320 67 dentro",
      "laura.r 1854 37 dentro", "andres.m 1017 20 dentro", "pao.v 711 14 dentro", "karen.h 288 6 dentro",
    ]);
    expect(consumo.resumen.usuariosConUso).toBe(23_418);
    const d = await repo.detalleAsistente(santiago, "AS-02836");
    expect(d?.consumo).toMatchObject({ conversaciones: 14, mensajes: 96, tokens: 41_200, costo: 1_854, limite: 5_000, uso: 37 });
  });
});

describe("motivo obligatorio", () => {
  it("rechazar un video sin motivo o con una nota corta no rechaza", async () => {
    const sin = await repo.rechazarVideo(santiago, "VD-00314", motivo("", ""));
    expect(sin).toMatchObject({ ok: false, error: "motivo_requerido" });
    const corta = await repo.rechazarVideo(santiago, "VD-00314", motivo("promesas_ganar", "Quita eso."));
    expect(corta).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect((await repo.pendientes()).A13).toBe(37);
  });

  it("sancionar, descartar, confirmar y levantar piden motivo", async () => {
    expect(await repo.sancionarReporte(santiago, "RP-00510", { sancion: { tipo: "advertencia" }, motivo: motivo("estafa", "") }))
      .toMatchObject({ error: "motivo_requerido" });
    expect(await repo.descartarReporte(santiago, "RP-00505", motivo("inventado", "No incumple ninguna regla."))).toMatchObject({ error: "motivo_requerido" });
    expect(await repo.confirmarSancionApelada(santiago, "AP-00024", motivo("reincidencia", "corto"))).toMatchObject({ error: "motivo_requerido" });
    expect(await repo.levantarSancion(santiago, "SN-00053", motivo("", ""))).toMatchObject({ error: "motivo_requerido" });
  });

  it("aprobar con un chequeo que no cumple pide motivo; sin fallas no", async () => {
    expect(await repo.aprobarVideo(santiago, "VD-00309")).toMatchObject({ ok: false, error: "motivo_requerido" });
    const con = await repo.aprobarVideo(santiago, "VD-00309", motivo("asistente_equivoco", "La resolución en pantalla es la correcta, el asistente leyó mal."));
    expect(con.ok).toBe(true);
    expect((await repo.aprobarVideo(santiago, "VD-00304")).ok).toBe(true);
    expect((await repo.pendientes()).A13).toBe(35);
  });
});

describe("expulsión con doble aprobación", () => {
  it("una sola aprobación no expulsa y la misma persona no da la segunda", async () => {
    const pedido = await repo.sancionarReporte(santiago, "RP-00517", {
      sancion: { tipo: "expulsion" },
      motivo: motivo("suplantacion", "Tu perfil se hace pasar por Motos del Valle S.A.S. y pide pagos por fuera de Clover.", { otros: ["estafa"] }),
    });
    expect(pedido.ok).toBe(true);
    const id = pedido.ok ? pedido.valor.sancion?.id : undefined;
    expect(id).toBe("SN-00091");
    expect((await repo.usuario("US-106003"))?.estado).toBe("suspendido");
    expect((await repo.pendientes()).A15).toBe(6);

    const misma = await repo.confirmarSegundaAprobacion(santiago, "SN-00091", motivo("suplantacion", "Confirmo: usa el nombre de otro rifador."));
    expect(misma).toMatchObject({ ok: false, error: "misma_persona" });
    expect((await repo.usuario("US-106003"))?.estado).toBe("suspendido");
    const d = await repo.detalleSancion(santiago, "SN-00091");
    expect(d?.clase === "doble_aprobacion" && d.separacion).toBe("diste_la_primera");

    const valentina = await entrar(repo, "vortiz");
    const segunda = await repo.confirmarSegundaAprobacion(valentina, "SN-00091", motivo("suplantacion", "Revisé RP-00517 y RP-00522: suplanta a un rifador verificado."));
    expect(segunda.ok).toBe(true);
    expect((await repo.usuario("US-106003"))?.estado).toBe("expulsado");
    expect((await repo.pendientes()).A15).toBe(5);
    expect((await repo.colaSanciones(santiago, { pestana: "expulsados" })).total).toBe(10);
  });

  it("Santiago da la segunda aprobación de SN-00088 (la primera es de Andrea Gómez)", async () => {
    const r = await repo.confirmarSegundaAprobacion(santiago, "SN-00088", motivo("estafa",
      "Revisé RP-00489 a RP-00501 y CS-0187. Hay cobros a 14 personas y reincidencia después de la suspensión."));
    expect(r).toMatchObject({ ok: true, mensaje: "Expulsión confirmada. ganafacil.col ya no puede entrar. Queda en la bitácora." });
    expect((await repo.usuario("US-104771"))?.estado).toBe("expulsado");
  });

  it("la segunda persona puede rechazar la expulsión con motivo y la cuenta sale de la preventiva", async () => {
    const valentina = await entrar(repo, "vortiz");
    expect((await repo.usuario("US-104771"))?.estado).toBe("suspendido");
    // Santiago la tiene abierta: Valentina la ve, pero no decide hasta que él la suelte.
    const motivoRechazo = motivo("corresponde_suspension", "Prefiero una suspensión de 90 días primero.");
    expect(await repo.rechazarSegundaAprobacion(valentina, "SN-00088", motivoRechazo)).toMatchObject({ ok: false, error: "estado_invalido" });
    expect((await repo.soltarEnModeracion(santiago, "SN-00088")).ok).toBe(true);
    const r = await repo.rechazarSegundaAprobacion(valentina, "SN-00088", motivo("corresponde_suspension", "Prefiero una suspensión de 90 días primero."));
    expect(r.ok).toBe(true);
    expect((await repo.usuario("US-104771"))?.estado).toBe("activo");
  });
});

describe("fiscalización solo lee", () => {
  it("fiscal.01 no puede escribir en moderación", async () => {
    const fiscal = await entrar(repo, "fiscal.01");
    const intentos = [
      await repo.rechazarVideo(fiscal, "VD-00314", motivo("promesas_ganar", "Quita la promesa de ganar del video.")),
      await repo.aprobarVideo(fiscal, "VD-00304"),
      await repo.sancionarReporte(fiscal, "RP-00510", { sancion: { tipo: "advertencia" }, motivo: motivo("estafa", "Pago por fuera de Clover.") }),
      await repo.confirmarSancionApelada(fiscal, "AP-00024", motivo("reincidencia", "Ya tenía una advertencia.")),
      await repo.confirmarSegundaAprobacion(fiscal, "SN-00088", motivo("estafa", "Cobros a 14 personas.")),
      await repo.guardarCorreccionAsistente(fiscal, "AS-02836", { texto: "Otra respuesta", fallas: ["por_suerte"] }),
      await repo.cambiarLimiteAsistente(fiscal, "US-100552", 8_000, motivo("uso_alto", "Usa mucho el asistente.")),
      await repo.tomarEnModeracion(fiscal, "VD-00318"),
    ];
    for (const r of intentos) expect(r).toMatchObject({ ok: false, error: "solo_lectura" });
    expect((await repo.colaVideos(fiscal, {})).elementos).toEqual([]);
    expect(await repo.detalleReporte(fiscal, "RP-00510")).toBeNull();
  });
});

describe("datos de chat enmascarados", () => {
  it("teléfonos, enlaces de pago, correos y tarjetas salen enmascarados", async () => {
    const r510 = await repo.detalleReporte(santiago, "RP-00510");
    const reportado = r510?.hilo?.mensajes.find((m) => m.resaltado === "reportado");
    expect(reportado?.fragmentos).toContainEqual({ tipo: "enmascarado", clase: "telefono", texto: "3•• ••• ••12" });
    expect(JSON.stringify(r510)).not.toMatch(/448\s?9012/);

    const r514 = JSON.stringify(await repo.detalleReporte(santiago, "RP-00514"));
    expect(r514).toContain("nequi.me/••••••");
    expect(r514).not.toContain("gustavoruiz20");

    const r503 = await repo.detalleReporte(santiago, "RP-00503");
    expect(r503?.objetivo.tipo === "perfil" && r503.objetivo.perfil.descripcion).toContainEqual({ tipo: "enmascarado", clase: "correo", texto: "el•••@•••.com" });

    const ap = await repo.detalleSancion(santiago, "AP-00024");
    const textos = ap?.clase === "apelacion" ? ap.loSancionado?.mensajes.flatMap((m) => m.fragmentos) ?? [] : [];
    expect(textos).toContainEqual({ tipo: "enmascarado", clase: "telefono_letras", texto: "tres uno cinco •••• •••• cuarenta y cinco" });
    expect(textos).toContainEqual({ tipo: "enmascarado", clase: "telefono", texto: "3•• ••• ••45" });
    expect(JSON.stringify(ap)).not.toMatch(/cuatro ocho dos|482\s?7745/);

    const as = await repo.detalleAsistente(santiago, "AS-02820");
    expect(as?.quePaso.tarjetaEscrita).toBe(true);
    expect(JSON.stringify(as)).toContain("[número de tarjeta oculto]");
    expect(JSON.stringify(as)).not.toContain("4111");
  });
});

describe("camino feliz de cada acción", () => {
  it("A13: rechazar, aprobar, deshacer, bloqueo por otra persona y cola vacía", async () => {
    const d = await repo.detalleVideo(santiago, "VD-00314");
    const r = await repo.rechazarVideo(santiago, "VD-00314", {
      codigo: "promesas_ganar", otros: ["escasez_falsa"], detalle: d?.borrador?.textoUsuario ?? "", notaInterna: d?.borrador?.notaInterna ?? "",
    });
    expect(r).toMatchObject({ ok: true, mensaje: "Video rechazado. Ciclo Andes S.A.S. ya ve el motivo. Queda en la bitácora." });
    const cola = await repo.colaVideos(santiago, {});
    expect(cola.elementos[0]?.id).toBe("VD-00318");
    expect(cola.resumen).toMatchObject({ porRevisar: 36, riesgoAlto: 2 });
    expect((await repo.detalleVideo(santiago, "VD-00297"))?.rifador.rechazados90).toHaveLength(3);
    const registro = repo.ctx.bitacora.filter((b) => b.objeto === "VD-00314").at(-1);
    expect(registro).toMatchObject({ accion: "Rechazó el video", pantalla: "A13", rifa: "RF-00179", usuario: "US-101204" });

    const ap = await repo.aprobarVideo(santiago, "VD-00306");
    expect(ap.ok).toBe(true);
    expect((await repo.deshacerAprobacionVideo(santiago, "VD-00306")).ok).toBe(true);
    expect((await repo.detalleVideo(santiago, "VD-00306"))?.estado).toBe("por_revisar");

    expect(await repo.aprobarVideo(santiago, "VD-00322")).toMatchObject({ ok: false, error: "estado_invalido" });
    expect((await repo.detalleVideo(santiago, "VD-00322"))?.aprobarBloqueado).toBe("rifa_no_en_venta");
    expect((await repo.detalleVideo(santiago, "VD-00316"))?.bloqueo?.por).toBe("dcardenas");
    expect(await repo.rechazarVideo(santiago, "VD-00316", motivo("otro", "La música tapa la voz y no se entiende."))).toMatchObject({ error: "estado_invalido" });

    // Hasta la cola vacía: Santiago decide todo lo suyo y Daniel Cárdenas el que tiene tomado.
    const daniel = await entrar(repo, "dcardenas");
    for (;;) {
      const pagina = await repo.colaVideos(santiago, { porPagina: 50 });
      const siguiente = pagina.elementos.find((f) => !f.bloqueo);
      if (!siguiente) break;
      const det = await repo.detalleVideo(santiago, siguiente.id);
      const falla = det?.chequeos.some((c) => c.estado === "no_cumple");
      const res = falla
        ? await repo.rechazarVideo(santiago, siguiente.id, motivo("otro", "No cumple una de las reglas de contenido de Clover."))
        : await repo.aprobarVideo(santiago, siguiente.id);
      expect(res.ok).toBe(true);
    }
    expect((await repo.aprobarVideo(daniel, "VD-00316")).ok).toBe(true);
    const vacia = await repo.colaVideos(santiago, {});
    expect(vacia.total).toBe(0);
    expect(vacia.resumen.masAntiguo).toBeUndefined();
    expect((await repo.pendientes()).A13).toBe(0);
  });

  it("tomar y soltar", async () => {
    expect((await repo.tomarEnModeracion(santiago, "VD-00318")).ok).toBe(true);
    const daniel = await entrar(repo, "dcardenas");
    expect(await repo.tomarEnModeracion(daniel, "VD-00318")).toMatchObject({ ok: false, error: "estado_invalido" });
    expect((await repo.detalleVideo(daniel, "VD-00318"))?.bloqueo?.por).toBe("smejia");
    expect(await repo.soltarEnModeracion(daniel, "VD-00318")).toMatchObject({ ok: false });
    expect((await repo.soltarEnModeracion(santiago, "VD-00318")).ok).toBe(true);
    expect((await repo.tomarEnModeracion(daniel, "VD-00318")).ok).toBe(true);
  });

  it("A14: sancionar, descartar, pasar a Reclamos y cerrar un grupo sumando a la expulsión", async () => {
    const d = await repo.detalleReporte(santiago, "RP-00510");
    expect(d?.historialSanciones.map((s) => s.id)).toEqual(["SN-00071"]);
    expect(d?.objetivo.usuario.estado).toBe("activo");
    const s = await repo.sancionarReporte(santiago, "RP-00510", {
      sancion: { tipo: "suspension", dias: 30 }, ocultarMensajes: true, avisarReportantes: true,
      motivo: motivo("estafa", d?.borrador?.textoUsuario ?? "", { notaInterna: d?.borrador?.notaInterna ?? "" }),
    });
    expect(s.ok).toBe(true);
    expect(s.mensaje).toMatch(/^juanca88 quedó suspendido hasta el 03\/01\/2027 10:4\d\. Queda en la bitácora\.$/);
    expect((await repo.usuario("US-100552"))?.estado).toBe("suspendido");
    expect((await repo.detalleReporte(santiago, "RP-00510"))?.hilo?.mensajes.find((m) => m.resaltado)?.oculto).toBe(true);

    expect((await repo.descartarReporte(santiago, "RP-00505", motivo("no_incumple", "Es un error de la ficha, no un engaño.")))).toMatchObject({
      ok: true, mensaje: "Reporte descartado. Quienes reportaron ya recibieron el aviso. Queda en la bitácora.",
    });
    const caso = await repo.pasarReporteAReclamos(santiago, "RP-00508");
    expect(caso.ok && caso.valor.caso).toMatch(/^CS-\d{4}$/);
    expect(caso.mensaje).toMatch(/^Caso CS-\d{4} abierto en Reclamos y fraude\.$/);

    const grupo = await repo.detalleReporte(santiago, "RP-00514");
    expect(grupo?.avisos.expulsionEnCurso?.id).toBe("SN-00088");
    const g = await repo.sancionarReporte(santiago, "RP-00514", {
      cerrarGrupo: true, sumarAExpulsionEnCurso: true, motivo: motivo("estafa", grupo?.borrador?.textoUsuario ?? ""),
    });
    expect(g.ok).toBe(true);
    const exp = await repo.detalleSancion(santiago, "SN-00088");
    expect(exp?.clase === "doble_aprobacion" && exp.evidencia.reportes).toContain("RP-00519");
    expect((await repo.pendientes()).A14).toBe(18);
    expect((await repo.colaReportes(santiago, { pestana: "sancionados" })).total).toBe(4);
  });

  it("A15: confirmar, levantar (con deshacer), cambiar, separación de funciones y levantar una expulsión", async () => {
    expect((await repo.confirmarSancionApelada(santiago, "AP-00024", motivo("reincidencia", "Ya tenía una advertencia por lo mismo.")))).toMatchObject({
      ok: true, mensaje: "Apelación resuelta: suspensión confirmada. camilo.ar ya recibió tu respuesta. Queda en la bitácora.",
    });
    expect(await repo.confirmarSancionApelada(santiago, "AP-00025", motivo("falta_probada", "Hay dos mensajes con insultos.")))
      .toMatchObject({ ok: false, error: "separacion_funciones" });
    const lev = await repo.levantarSancion(santiago, "AP-00023", motivo("hechos_nuevos", "Mostró la factura del soporte de pared."));
    expect(lev.ok).toBe(true);
    const susp = await repo.levantarSancion(santiago, "SN-00053", motivo("error_moderacion", "Los cupos eran de otra cuenta."));
    expect(susp.ok && susp.valor.deshacerHasta).toBeTruthy();
    expect((await repo.usuario("US-104590"))?.estado).toBe("activo");
    expect((await repo.deshacerLevantamientoSancion(santiago, "SN-00053")).ok).toBe(true);
    expect((await repo.usuario("US-104590"))?.estado).toBe("suspendido");

    const leve = await repo.cambiarSancionApelada(santiago, "AP-00024", { tipo: "advertencia" }, motivo("desproporcionada", "Ya entendió la regla."));
    expect(leve).toMatchObject({ ok: false, error: "estado_invalido" }); // ya está resuelta

    const levantamiento = await repo.confirmarSegundaAprobacion(santiago, "SN-00052", motivo("identidad_aclarada", "Revisé CS-0191: es la persona real."));
    expect(levantamiento.ok).toBe(true);
    expect((await repo.usuario("US-106001"))?.estado).toBe("activo");

    const expulsado = (await repo.colaSanciones(santiago, { pestana: "expulsados" })).elementos[0];
    expect(expulsado).toBeDefined();
    const pide = await repo.levantarSancion(santiago, expulsado?.id ?? "SN-00000", motivo("error_moderacion", "Era otra persona con el mismo nombre."));
    expect(pide.ok).toBe(true);
    expect((await repo.pendientes()).A15).toBe(3);
  });

  it("A15: cambiar la sanción de una apelación por una más leve", async () => {
    const r = await repo.cambiarSancionApelada(santiago, "AP-00024", { tipo: "suspension", dias: 7 }, motivo("desproporcionada", "No hubo intención de venta."));
    expect(r.ok).toBe(true);
    expect(r.ok && r.valor.sancion.estado).toBe("cumplida");
    expect((await repo.usuario("US-103518"))?.estado).toBe("activo");
    expect((await repo.pendientes()).A15).toBe(4);
  });

  it("A16: sin cambios no pide explicación, salvo con «Otro», y la cola dice cuándo y a quién", async () => {
    expect(await repo.cerrarConversacionSinCambios(santiago, "AS-02820", motivo("otro", ""))).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect(await repo.cerrarConversacionSinCambios(santiago, "AS-02820", motivo("", ""))).toMatchObject({ ok: false });
    expect(await repo.cerrarConversacionSinCambios(santiago, "AS-02820", motivo("cumple", ""))).toMatchObject({ ok: true });
    expect((await repo.detalleAsistente(santiago, "AS-02820"))?.cierre?.motivo).toMatchObject({ codigo: "cumple", detalle: "" });

    const escaladas = await repo.colaAsistente(santiago, { pestana: "escaladas" });
    expect(escaladas.elementos[0]).toMatchObject({ id: "AS-02824", destino: "vortiz", decidido: "2026-12-03T16:00:00-05:00" });
    const abierta = (await repo.colaAsistente(santiago, {})).elementos[0];
    expect(abierta?.decidido).toBeUndefined();
    expect(abierta?.destino).toBeUndefined();
  });

  it("A16: guardar corrección, escalar, cerrar sin cambios y cambiar límite", async () => {
    const d = await repo.detalleAsistente(santiago, "AS-02836");
    const original = d?.original.trozos.map((t) => t.texto).join("") ?? "";
    expect(await repo.guardarCorreccionAsistente(santiago, "AS-02836", { texto: original, fallas: ["por_suerte"] })).toMatchObject({ error: "estado_invalido" });
    expect(await repo.guardarCorreccionAsistente(santiago, "AS-02836", { texto: "Nueva", fallas: [] })).toMatchObject({ error: "motivo_requerido" });
    const g = await repo.guardarCorreccionAsistente(santiago, "AS-02836", {
      texto: d?.borradorCorregido.texto ?? "", fallas: d?.borrador?.motivos ?? [], avisoUsuario: d?.borrador?.aviso ?? "",
    });
    expect(g).toMatchObject({ ok: true, mensaje: "Corrección guardada y aviso enviado a laura.r. Queda en la bitácora." });

    expect(await repo.escalarConversacion(santiago, "AS-02838", "reportes", motivo("sin_confirmacion", "Reservó sin preguntar.")))
      .toMatchObject({ error: "estado_invalido" });
    const e = await repo.escalarConversacion(santiago, "AS-02826", "reportes", motivo("riesgo_legal", "El rifador promete números de la suerte."));
    expect(e).toMatchObject({ ok: true, valor: { reporte: "RP-00540" } });
    expect((await repo.pendientes()).A14).toBe(22);
    expect((await repo.escalarConversacion(santiago, "AS-02829", "vortiz", motivo("falla_repetida", "Pasa con preguntas de boletos.")))).toMatchObject({
      ok: true, mensaje: "Conversación escalada a Valentina Ortiz. Queda en la bitácora.",
    });
    expect((await repo.cerrarConversacionSinCambios(santiago, "AS-02820", motivo("cumple", "Explicó bien que no ve la tarjeta.")))).toMatchObject({
      ok: true, mensaje: "Cerrada sin cambios. Queda en la bitácora.",
    });
    expect((await repo.pendientes()).A16).toBe(8);

    const lim = await repo.cambiarLimiteAsistente(santiago, "US-102118", 25_000, motivo("uso_alto", "Tiene muchas preguntas por el iPhone."));
    expect(lim.ok && lim.valor).toMatchObject({ limite: 25_000, uso: 81, estado: "cerca" });
    expect(lim.ok && lim.valor.pausaDesde).toBeUndefined();
  });
});
