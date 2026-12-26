import { describe, it, expect } from "vitest";
import { crearRepositorioEjemplo } from "../index";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "../equipo";
import type { ClavePersona, Entorno, Motivo } from "../../tipos/comun";
import { motivosDevolverRifa, type DatosCaptura } from "../../tipos/operacion";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;

async function entrar(repo: Repo, clave: ClavePersona): Promise<string> {
  const paso1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!paso1.ok) throw new Error(paso1.mensaje);
  const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
  if (!paso2.ok) throw new Error(paso2.mensaje);
  return paso2.valor.token;
}

async function preparar(entorno: Entorno = "ensayo") {
  const repo = crearRepositorioEjemplo(entorno);
  const t = {
    andrea: await entrar(repo, "agomez"),
    julian: await entrar(repo, "jtorres"),
    valentina: await entrar(repo, "vortiz"),
    daniel: await entrar(repo, "dcardenas"),
    fiscal: await entrar(repo, "fiscal.01"),
  };
  return { repo, t };
}

const motivo = (codigo: string, detalle = "Explicación suficiente para la bitácora del panel."): Motivo => ({ codigo, detalle });

const captura = (numero: string, serie = "112"): DatosCaptura => ({
  tipo: "Grabación de la transmisión en vivo del sorteo",
  premio: { numero, serie },
  numeroSorteo: "2867",
  fechaSorteo: "2026-12-03",
  evidencia: { nombre: "transmision-2867.mp4", peso: "38 MB" },
});

describe("pendientes y colas del diseño", () => {
  it("cuenta A3 = 23, A4 = 14, A5 = 9 y A6 = 3 con filas reales", async () => {
    const { repo, t } = await preparar();
    const p = await repo.pendientes();
    expect([p.A3, p.A4, p.A5, p.A6]).toEqual([23, 14, 9, 3]);
    expect((await repo.colaPerfiles(t.andrea, { pagina: 3 })).total).toBe(23);
    expect((await repo.colaRevision(t.andrea, {})).total).toBe(14);
    expect((await repo.colaAutorizaciones(t.andrea, {})).total).toBe(9);
    expect((await repo.colaSorteos(t.andrea, {})).total).toBe(3);
  });

  it("la primera página de cada cola es la del diseño", async () => {
    const { repo, t } = await preparar();
    const a3 = await repo.colaPerfiles(t.andrea, {});
    expect(a3.elementos.map((f) => f.id)).toEqual([
      "US-100745", "US-409552", "US-377190", "US-410037", "US-398744", "US-355901", "US-416203", "US-417730",
    ]);
    expect(a3.resumen).toEqual({ porRevisar: 23, riesgoAlto: 3, vencenHoy: 4, plazoHoras: 24 });
    const a4 = await repo.colaRevision(t.andrea, {});
    expect(a4.elementos.map((f) => f.id)).toEqual([
      "RF-00170", "RF-00173", "RF-00169", "RF-00175", "RF-00172", "RF-00174", "RF-00177", "RF-00171",
    ]);
    expect(a4.resumen).toMatchObject({ porRevisar: 14, riesgoAlto: 3, vencenHoy: 3 });
    expect(a4.pestanas).toMatchObject({ devueltas: 5, rechazadas: 3 });
    const a5 = await repo.colaAutorizaciones(t.andrea, {});
    expect(a5.elementos.map((f) => f.id)).toEqual(["RF-00167", "RF-00161", "RF-00165", "RF-00166", "RF-00176", "RF-00162", "RF-00164"]);
    expect(a5.resumen).toEqual({ pendientes: 9, porRegistrar: 2, porRadicar: 3, esperando: 4, vencenHoy: 3 });
    const a6 = await repo.colaSorteos(t.andrea, {});
    expect(a6.elementos.map((f) => f.id)).toEqual(["RF-00139", "RF-00163", "RF-00168"]);
    expect(a6.resumen).toEqual({ pendientes: 3, porConfirmar: 1, hoy: 1, correcciones: 1 });
  });

  it("el tablero suma 159 pendientes, 37 vencen hoy y 5 alertas", async () => {
    const { repo, t } = await preparar();
    const tab = await repo.tablero(t.andrea);
    expect(tab?.cifras).toMatchObject({ pendientes: 159, vencenHoy: 37, sorteosHoy: 1, alertasAbiertas: 5, alertasDelAsistente: 1 });
    expect(tab?.cifras.primeroQueVence).toEqual({ vence: "2026-12-04T10:55:00-05:00", cola: "A3" });
    expect(tab?.colas.find((c) => c.cola === "A6")).toMatchObject({ pendientes: 3, vencenHoy: 2, masAntiguo: "2026-12-03T23:16:00-05:00", riesgoAlto: null });
    expect(tab?.colas.find((c) => c.cola === "A5")?.masAntiguo).toBe("2026-11-19T09:30:00-05:00");
    expect(tab?.sorteosDelDia.hoy.map((s) => s.rifa)).toEqual(["RF-00163"]);
    expect(tab?.sorteosDelDia.anoche[0]).toMatchObject({ rifa: "RF-00139", fuentesCapturadas: 2, coinciden: true });
    expect(tab?.sorteosDelDia.manana).toMatchObject({ fecha: "2026-12-05", loteria: "boyaca", cantidad: 2 });
  });

  it("el historial del detalle sale de la bitácora, como en el diseño", async () => {
    const { repo, t } = await preparar();
    const d = await repo.detalleSorteo(t.andrea, "RF-00139");
    expect(d?.historial.map((h) => `${h.quien} · ${h.accion}`)).toEqual([
      "Valentina Ortiz · Capturó la fuente 2: 7341, serie 112",
      "Julián Torres · Capturó la fuente 1: 7341, serie 112",
      "Julián Torres · Envió el reporte previo al operador",
      "Sistema · Cerró las ventas: 100 de 100 boletos",
      "Andrea Gómez · Aprobó la rifa",
    ]);
    const p = await repo.detallePerfil(t.andrea, "US-100745");
    expect(p?.historial[2]?.quien).toBe("Proveedor de identidad");
  });
});

describe("reglas de control", () => {
  it("un rechazo sin motivo falla con motivo_requerido", async () => {
    const { repo, t } = await preparar();
    const r = await repo.rechazarPerfil(t.andrea, "US-100745", { codigo: "", detalle: "" }, { permitirNuevoIntento: true });
    expect(r).toMatchObject({ ok: false, error: "motivo_requerido" });
    const r2 = await repo.rechazarRifa(t.andrea, "RF-00173", motivo("maximo_rifas_mes", "corto"));
    expect(r2).toMatchObject({ ok: false, error: "motivo_requerido" });
    const r3 = await repo.descartarAlerta(t.andrea, "AL-0101", { codigo: "", detalle: "" });
    expect(r3).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect((await repo.pendientes()).A3).toBe(23);
  });

  it("fiscal.01 no puede escribir (solo_lectura) ni ver las colas", async () => {
    const { repo, t } = await preparar();
    expect(await repo.rechazarPerfil(t.fiscal, "US-100745", motivo("selfie_no_en_vivo"), { permitirNuevoIntento: true })).toMatchObject({ ok: false, error: "solo_lectura" });
    expect(await repo.aprobarRifa(t.fiscal, "RF-00177")).toMatchObject({ ok: false, error: "solo_lectura" });
    expect(await repo.confirmarResultado(t.fiscal, "RF-00139", { revisoEvidencias: true })).toMatchObject({ ok: false, error: "solo_lectura" });
    expect(await repo.descartarAlerta(t.fiscal, "AL-0101", motivo("ya_atendida"))).toMatchObject({ ok: false, error: "solo_lectura" });
    expect((await repo.colaPerfiles(t.fiscal, {})).elementos).toHaveLength(0);
    expect(await repo.tablero(t.fiscal)).toBeNull();
  });

  it("la misma persona no da la segunda aprobación (misma_persona)", async () => {
    const { repo, t } = await preparar();
    expect(await repo.aprobarReapertura(t.valentina, "RF-00160", "Revisé la certificación del emisor.")).toMatchObject({ ok: false, error: "misma_persona" });
    expect(
      await repo.aprobarCorreccionResultado(t.julian, "RF-00168", { nota: "Revisé la fe de erratas y el video.", revisoEvidencias: true }),
    ).toMatchObject({ ok: false, error: "misma_persona" });
  });

  it("quien aprobó la rifa no confirma su sorteo (separacion_funciones) y el detalle dice por qué", async () => {
    const { repo, t } = await preparar();
    const r = await repo.confirmarResultado(t.andrea, "RF-00139", { revisoEvidencias: true });
    expect(r).toMatchObject({ ok: false, error: "separacion_funciones" });
    const d = await repo.detalleSorteo(t.andrea, "RF-00139");
    const confirmar = d?.acciones.find((a) => a.accion === "confirmar");
    expect(confirmar?.bloqueo).toEqual({
      razon: "aprobo_la_rifa",
      texto: "No puedes confirmar este sorteo: aprobaste esta rifa el 28/10/2026. Lo confirma alguien que no la aprobó ni capturó una fuente: Daniel Cárdenas.",
    });
    expect(d?.acciones.some((a) => a.accion === "pedir_confirmacion")).toBe(true);
    // Quien capturó una fuente tampoco confirma.
    expect(await repo.confirmarResultado(t.julian, "RF-00139", { revisoEvidencias: true })).toMatchObject({ ok: false, error: "separacion_funciones" });
  });

  it("si las fuentes no coinciden, nadie confirma", async () => {
    const { repo, t } = await preparar();
    expect((await repo.pedirNuevaCaptura(t.daniel, "RF-00139", 2, "Revisa el minuto 00:14:32 del video.")).ok).toBe(true);
    const c = await repo.capturarFuente(t.valentina, "RF-00139", 2, captura("7314"));
    expect(c.ok).toBe(true);
    const r = await repo.confirmarResultado(t.daniel, "RF-00139", { revisoEvidencias: true });
    expect(r).toMatchObject({ ok: false, error: "estado_invalido" });
    const d = await repo.detalleSorteo(t.daniel, "RF-00139");
    expect(d?.coinciden).toBe(false);
    expect(d?.resultado).toBeNull();
    expect(d?.acciones.find((a) => a.accion === "confirmar")?.bloqueo?.razon).toBe("fuentes_no_coinciden");
    expect(d?.anteriores).toHaveLength(1);
    expect(d?.comparacion.find((f) => f.campo === "numero")).toMatchObject({ fuente1: "7341", fuente2: "7314", coinciden: false });
  });

  it("la serie también cuenta para que coincidan, y la captura valida 4 + 3 cifras", async () => {
    const { repo, t } = await preparar();
    await repo.pedirNuevaCaptura(t.daniel, "RF-00139", 2, "Revisa la serie en el video del sorteo.");
    expect(await repo.capturarFuente(t.valentina, "RF-00139", 2, captura("734"))).toMatchObject({ ok: false, error: "dato_invalido" });
    expect((await repo.capturarFuente(t.valentina, "RF-00139", 2, captura("7341", "113"))).ok).toBe(true);
    expect((await repo.detalleSorteo(t.daniel, "RF-00139"))?.coinciden).toBe(false);
  });
});

describe("A2 · Tablero", () => {
  it("descarta una alerta con motivo (detalle opcional) y la reabre", async () => {
    const { repo, t } = await preparar();
    const r = await repo.descartarAlerta(t.andrea, "AL-0101", { codigo: "ya_atendida", detalle: "" });
    expect(r).toMatchObject({ ok: true, mensaje: "Alerta descartada. Queda en la bitácora." });
    expect((await repo.tablero(t.andrea))?.alertas).toHaveLength(4);
    expect(await repo.descartarAlerta(t.andrea, "AL-0102", { codigo: "otro", detalle: "" })).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect((await repo.reabrirAlerta(t.andrea, "AL-0101")).ok).toBe(true);
    expect((await repo.tablero(t.andrea))?.alertas).toHaveLength(5);
  });
});

describe("A3 · Perfiles", () => {
  it("aprobar bajo el umbral pide casilla y nota; luego aprueba y baja el conteo", async () => {
    const { repo, t } = await preparar();
    expect(await repo.aprobarPerfil(t.andrea, "US-100745")).toMatchObject({ ok: false, error: "motivo_requerido" });
    const r = await repo.aprobarPerfil(t.andrea, "US-100745", {
      revisionConfirmada: true,
      nota: "Comparé la selfie con la cédula en escala de grises: es la misma persona.",
    });
    expect(r).toMatchObject({ ok: true, mensaje: "Perfil aprobado. Queda en la bitácora." });
    expect((await repo.usuario("US-100745"))?.verificado).toBe(true);
    expect((await repo.pendientes()).A3).toBe(22);
    expect((await repo.colaPerfiles(t.andrea, { pestana: "aprobados" })).total).toBe(1);
  });

  it("rechaza con motivo; los motivos graves no permiten nuevo intento", async () => {
    const { repo, t } = await preparar();
    const r = await repo.rechazarPerfil(
      t.andrea, "US-100745",
      motivo("selfie_no_en_vivo", "En la selfie se ve el borde de un celular y el reflejo de una lámpara. No es una toma en vivo."),
      { permitirNuevoIntento: true },
    );
    expect(r).toMatchObject({ ok: true, mensaje: "Perfil rechazado. Queda en la bitácora." });
    expect((await repo.detallePerfil(t.andrea, "US-100745"))?.decision?.permitirNuevoIntento).toBe(true);
    await repo.rechazarPerfil(t.andrea, "US-409552", motivo("cedula_alterada", "La fuente del número no corresponde a la cédula oficial."), { permitirNuevoIntento: true });
    expect((await repo.detallePerfil(t.andrea, "US-409552"))?.decision?.permitirNuevoIntento).toBe(false);
    expect((await repo.pendientes()).A3).toBe(21);
  });

  it("muestra el detalle de Andrés Muñoz con sus pruebas y deja en la bitácora ver el documento", async () => {
    const { repo, t } = await preparar();
    const d = await repo.detallePerfil(t.andrea, "US-100745");
    expect(d?.pruebas.map((p) => p.estado)).toEqual(["bajo_umbral", "bajo_umbral", "supera_umbral", "coinciden", "cumple", "cumple"]);
    expect(d?.pruebas.find((p) => p.codigo === "edad")?.resultadoTexto).toBe("34 años");
    expect(d?.datos.documentoFinal).toBe("4821");
    const doc = await repo.verDocumento(t.andrea, "US-100745");
    expect(doc).toMatchObject({ ok: true, valor: { documento: "C.C. 1.144.054.821" } });
    const b = await repo.bitacora({ usuario: "US-100745" });
    expect(b.elementos[0]?.accion).toBe("Vio el documento completo");
  });

  it("pasa un perfil a otra persona", async () => {
    const { repo, t } = await preparar();
    expect((await repo.pasarAOtraPersona(t.andrea, { pantalla: "A3", id: "US-417730" }, "jtorres")).ok).toBe(true);
    expect((await repo.colaPerfiles(t.andrea, { responsable: "jtorres" })).elementos.map((f) => f.id)).toEqual(["US-417730"]);
    expect(await repo.pasarAOtraPersona(t.andrea, { pantalla: "A3", id: "US-417730" }, "crios")).toMatchObject({ ok: false, error: "sin_permiso" });
  });
});

describe("A4 · Revisión de rifas", () => {
  it("no aprueba si una regla no se cumple; el detalle dice por qué", async () => {
    const { repo, t } = await preparar();
    const d = await repo.detalleRevision(t.andrea, "RF-00170");
    expect(d?.chequeo.filter((c) => c.cumple)).toHaveLength(4);
    expect(d?.chequeo[0]?.dato).toBe("$ 3.450.000 de $ 9.000.000 = 38,3 % · mínimo $ 3.600.000");
    expect(d?.acciones.find((a) => a.accion === "aprobar")?.bloqueo?.texto).toBe(
      "No puedes aprobar: 2 reglas no se cumplen. Devuélvela para que Sergio las corrija o recházala.",
    );
    expect(d?.motivosDelChequeo).toEqual(["premio_menor_40", "factura_no_rifador"]);
    expect(await repo.aprobarRifa(t.andrea, "RF-00170")).toMatchObject({ ok: false, error: "estado_invalido" });
  });

  it("el piso del premio depende del nivel: 40 % con 5 garantías, 30 % Verificada por Clover", async () => {
    const { repo, t } = await preparar();
    const autorizada = await repo.detalleRevision(t.andrea, "RF-00177");
    expect(autorizada?.nivel).toBeUndefined();
    expect(autorizada?.chequeo[0]?.dato).toBe("$ 1.899.000 de $ 3.500.000 = 54,3 % · mínimo $ 1.400.000");
    const verificada = await repo.detalleRevision(t.andrea, "RF-00172");
    expect(verificada?.nivel).toBe("verificada");
    expect(verificada?.chequeo[0]?.dato).toBe("$ 2.399.000 de $ 4.000.000 = 60,0 % · mínimo $ 1.200.000");
    expect(verificada?.chequeo.map((c) => c.codigo)).not.toContain("poliza");
    expect(verificada?.chequeo.map((c) => c.codigo)).not.toContain("derechos");
    expect(verificada?.poliza).toBeUndefined();
    const p = await repo.parametros();
    expect([p.premio_minimo_pb?.texto, p.premio_minimo_verificada_pb?.texto]).toEqual(["40 %", "30 %"]);
    expect((await repo.colaRevision(t.andrea, { nivel: "verificada" })).elementos.map((f) => f.id)).toEqual(["RF-00172"]);
  });

  it("una Verificada por Clover aprobada no pasa por Autorizaciones y no se devuelve por póliza", async () => {
    const { repo, t } = await preparar();
    expect(motivosDevolverRifa("verificada", "30 %").map((m) => m.codigo)).not.toContain("poliza_vence");
    expect(motivosDevolverRifa("verificada", "30 %").find((m) => m.codigo === "premio_menor_40")?.texto).toContain("30 %");
    expect(await repo.aprobarRifa(t.andrea, "RF-00172", "Llamé al rifador.")).toMatchObject({ ok: true });
    expect(await repo.detalleTramite(t.andrea, "RF-00172")).toBeNull();
    expect((await repo.colaAutorizaciones(t.andrea, {})).total).toBe(9);
    expect((await repo.detalleRevision(t.andrea, "RF-00172"))?.historial[0]?.detalle).toContain("Llamé al rifador.");
  });

  it("aprueba la RF-00177: pasa a Autorizaciones y quien aprobó queda fuera del sorteo", async () => {
    const { repo, t } = await preparar("produccion");
    const r = await repo.aprobarRifa(t.andrea, "RF-00177");
    expect(r).toMatchObject({ ok: true, mensaje: "Rifa aprobada. Queda en la bitácora." });
    const p = await repo.pendientes();
    expect([p.A4, p.A5]).toEqual([13, 10]);
    const tr = await repo.detalleTramite(t.andrea, "RF-00177");
    expect(tr).toMatchObject({ paso: "por_radicar", modo: "propio", vence: "2026-12-09T18:00:00-05:00" });
  });

  it("devuelve y rechaza con motivo", async () => {
    const { repo, t } = await preparar();
    const dev = await repo.devolverRifa(t.andrea, "RF-00170", {
      motivos: ["premio_menor_40", "factura_no_rifador"],
      mensaje: "Hola, Sergio. Para aprobar tu rifa faltan dos cambios.",
      partioDelAsistente: true,
    });
    expect(dev).toMatchObject({ ok: true, mensaje: "Rifa devuelta. Queda en la bitácora." });
    expect(await repo.devolverRifa(t.andrea, "RF-00169", { motivos: [], mensaje: "Falta algo importante." })).toMatchObject({ ok: false, error: "motivo_requerido" });
    const rec = await repo.rechazarRifa(t.andrea, "RF-00173", motivo("maximo_rifas_mes", "Tercera rifa del rifador en diciembre de 2026."));
    expect(rec.ok).toBe(true);
    expect((await repo.rifa("RF-00173"))?.estado).toBe("rechazada");
    expect((await repo.colaRevision(t.andrea, { pestana: "devueltas" })).total).toBe(6);
    expect((await repo.pendientes()).A4).toBe(12);
  });

  it("reabre la RF-00160 con la segunda aprobación de otra persona que no la rechazó", async () => {
    const { repo, t } = await preparar();
    expect(await repo.aprobarReapertura(t.julian, "RF-00160", "Revisé la certificación del emisor.")).toMatchObject({ ok: false, error: "separacion_funciones" });
    const d = await repo.detalleRevision(t.andrea, "RF-00160");
    expect(d?.acciones.find((a) => a.accion === "aprobar_reapertura")?.bloqueo).toBeUndefined();
    const r = await repo.aprobarReapertura(t.andrea, "RF-00160", "Revisé la certificación del emisor del 03/12/2026.");
    expect(r.ok).toBe(true);
    expect((await repo.pendientes()).A4).toBe(15);
    expect(await repo.rechazarRifa(t.julian, "RF-00160", motivo("documentos_falsos"))).toMatchObject({ ok: false, error: "separacion_funciones" });
  });

  it("pide y rechaza una reapertura con doble aprobación", async () => {
    const { repo, t } = await preparar();
    expect(await repo.pedirReapertura(t.andrea, "RF-00140", motivo("rechazo_por_error"))).toMatchObject({ ok: false, error: "separacion_funciones" });
    expect((await repo.pedirReapertura(t.julian, "RF-00140", motivo("rechazo_por_error"))).ok).toBe(true);
    expect(await repo.aprobarReapertura(t.julian, "RF-00140", "Nota de la misma persona.")).toMatchObject({ ok: false, error: "misma_persona" });
    const r = await repo.rechazarReapertura(t.daniel, "RF-00140", motivo("rechazo_correcto", "La moto sigue siendo usada: modelo 2019."));
    expect(r).toMatchObject({ ok: true });
    expect((await repo.rifa("RF-00140"))?.estado).toBe("rechazada");
  });

  it("la rifa de 100.000 boletos marca el tamaño por validar como punto de riesgo", async () => {
    const { repo, t } = await preparar();
    const d = await repo.detalleRevision(t.andrea, "RF-00306");
    expect(d?.rifa.tamano).toMatchObject({ boletos: 100_000, cifras: 5, porValidar: true });
    expect(d?.chequeo[0]).toMatchObject({ codigo: "tamano", tipo: "riesgo", cumple: false });
    expect(d?.reglasQueFallan).toEqual([]);
    expect(d?.acciones.find((a) => a.accion === "aprobar")?.bloqueo).toBeUndefined();
  });
});

describe("A5 · Autorizaciones", () => {
  it("en producción radica en modo Aliado y Propio; en ensayo, Simulado", async () => {
    const prod = await preparar("produccion");
    const rad = await prod.repo.radicar(prod.t.andrea, "RF-00165");
    expect(rad).toMatchObject({ ok: true, valor: { numero: "RAD-2026-00452", ante: "operador_aliado" }, mensaje: "Trámite radicado: RAD-2026-00452. Queda en la bitácora." });
    expect(await prod.repo.radicar(prod.t.andrea, "RF-00176")).toMatchObject({ ok: false, error: "dato_invalido" });
    const propio = await prod.repo.radicar(prod.t.andrea, "RF-00176", {
      radicado: "RAD-2026-00453", fecha: "2026-12-04T10:30:00-05:00", comprobante: { nombre: "radicacion.pdf", peso: "90 KB" },
    });
    expect(propio).toMatchObject({ ok: true, valor: { ante: "autoridad" } });
    expect((await prod.repo.colaAutorizaciones(prod.t.andrea, {})).resumen).toMatchObject({ porRadicar: 1, esperando: 6 });

    const ensayo = await preparar("ensayo");
    const sim = await ensayo.repo.radicar(ensayo.t.andrea, "RF-00165");
    expect(sim).toMatchObject({ ok: true, valor: { numero: "RAD-2026-90012", simulado: true } });
    const resp = await ensayo.repo.simularRespuesta(ensayo.t.andrea, "RF-00165", { tipo: "autorizada", demoraDias: 0 });
    expect(resp).toMatchObject({ ok: true, valor: { paso: "respuesta_por_registrar", modo: "simulado" } });
    expect(await prod.repo.simularRespuesta(prod.t.andrea, "RF-00165", { tipo: "autorizada", demoraDias: 0 })).toMatchObject({ ok: false, error: "estado_invalido" });
  });

  it("muestra los plazos en días hábiles (con el festivo del 08/12/2026)", async () => {
    const { repo, t } = await preparar("produccion");
    const d162 = await repo.detalleTramite(t.andrea, "RF-00162");
    expect(d162).toMatchObject({ modo: "propio", diasHabiles: { transcurridos: 11, total: 15 }, vence: "2026-12-11T18:00:00-05:00" });
    const d164 = await repo.detalleTramite(t.andrea, "RF-00164");
    expect(d164).toMatchObject({ modo: "aliado", diasHabiles: { transcurridos: 7, total: 15 }, vence: "2026-12-17T18:00:00-05:00" });
    const d167 = await repo.detalleTramite(t.andrea, "RF-00167");
    expect(d167?.radicadoDatos?.venceRespuesta).toBe("2026-12-16T18:00:00-05:00");
    expect(d167?.pasos[2]?.detalle).toBe("04/12/2026 08:05 · 8 de 15 días hábiles");
  });

  it("registra la autorización, las observaciones (con motivo) y desiste", async () => {
    const { repo, t } = await preparar();
    const a = await repo.registrarRespuesta(t.andrea, "RF-00167", {
      tipo: "autorizada", numero: "Res. 0000 de 2026", fechaResolucion: "2026-12-03", vigenteHasta: "2027-01-23",
    });
    // Coljuegos A-15: la fecha pedida (02/12) ya pasó, así que la venta empieza sola al cargar el acto.
    expect(a).toMatchObject({ ok: true, mensaje: "Autorización registrada. La venta empezó sola. Queda en la bitácora." });
    expect((await repo.rifa("RF-00167"))).toMatchObject({ estado: "en_venta", autorizacion: "Res. 0000 de 2026" });
    const sinMotivo = await repo.registrarRespuesta(t.andrea, "RF-00161", { tipo: "con_observaciones", observacion: "La póliza debe cubrir más días.", motivo: { codigo: "", detalle: "" } });
    expect(sinMotivo).toMatchObject({ ok: false, error: "motivo_requerido" });
    const obs = await repo.registrarRespuesta(t.andrea, "RF-00161", {
      tipo: "con_observaciones",
      observacion: "La póliza debe cubrir hasta 30 días después del sorteo (21/02/2027). La actual vence el 31/01/2027.",
      motivo: motivo("poliza_plazo"),
    });
    expect(obs.ok).toBe(true);
    expect((await repo.rifa("RF-00161"))?.estado).toBe("devuelta");
    expect((await repo.desistirTramite(t.andrea, "RF-00166", motivo("rifador_retiro"))).ok).toBe(true);
    expect((await repo.pendientes()).A5).toBe(6);
  });
});

describe("A6 · Sorteos", () => {
  it("Daniel Cárdenas confirma el resultado: gana el boleto 41 de Paola Vargas", async () => {
    const { repo, t } = await preparar();
    const d = await repo.detalleSorteo(t.daniel, "RF-00139");
    expect(d?.resultado).toEqual({ premio: { numero: "7341", serie: "112" }, cifras: 2, numero: "41" });
    expect(d?.ganador).toMatchObject({ numero: "41", comprador: { alias: "pao.v" }, confirmado: false });
    expect(await repo.confirmarResultado(t.daniel, "RF-00139", { revisoEvidencias: false })).toMatchObject({ ok: false, error: "motivo_requerido" });
    const r = await repo.confirmarResultado(t.daniel, "RF-00139", { revisoEvidencias: true });
    expect(r).toMatchObject({
      ok: true, valor: { numero: "41", confirmado: true },
      mensaje: "Resultado confirmado. Avisamos a Paola Vargas y a los 63 compradores. Queda en la bitácora.",
    });
    expect((await repo.rifa("RF-00139"))?.estado).toBe("sorteada");
    expect((await repo.pendientes()).A6).toBe(2);
    const cal = await repo.calendarioSorteos(t.daniel, "2026-12");
    expect(cal?.semanas.flat().find((x) => x.fecha === "2026-12-03")?.porConfirmar).toBe(false);
  });

  it("la corrección de la RF-00168 la aprueba alguien que no pidió, no aprobó la rifa ni capturó", async () => {
    const { repo, t } = await preparar();
    const nota = { nota: "Revisé la fe de erratas y el minuto 00:11:05 de la transmisión: 4985.", revisoEvidencias: true };
    expect(await repo.aprobarCorreccionResultado(t.valentina, "RF-00168", nota)).toMatchObject({ ok: false, error: "separacion_funciones" });
    expect(await repo.aprobarCorreccionResultado(t.daniel, "RF-00168", nota)).toMatchObject({ ok: false, error: "separacion_funciones" });
    const d = await repo.detalleSorteo(t.andrea, "RF-00168");
    expect(d?.correccion?.despues).toMatchObject({ numero: "85", ganador: { alias: "karen.h" } });
    expect(d?.acciones.find((a) => a.accion === "aprobar_correccion")?.bloqueo).toBeUndefined();
    const r = await repo.aprobarCorreccionResultado(t.andrea, "RF-00168", nota);
    expect(r).toMatchObject({ ok: true, mensaje: "Resultado corregido. Avisamos a Diana Salazar, a Karen Hoyos y a los compradores. Queda en la bitácora." });
    const despues = await repo.detalleSorteo(t.andrea, "RF-00168");
    expect(despues?.ganador).toMatchObject({ numero: "85", confirmado: true });
    expect((await repo.pendientes()).A6).toBe(2);
  });

  it("rechaza la corrección con motivo", async () => {
    const { repo, t } = await preparar();
    expect(await repo.rechazarCorreccionResultado(t.andrea, "RF-00168", { codigo: "otro", detalle: "" })).toMatchObject({ ok: false, error: "motivo_requerido" });
    const r = await repo.rechazarCorreccionResultado(t.andrea, "RF-00168", motivo("evidencia_no_muestra"));
    expect(r.ok).toBe(true);
    expect((await repo.pendientes()).A6).toBe(2);
  });

  it("pide una corrección de un resultado ya confirmado (aprobación 1 de 2)", async () => {
    const { repo, t } = await preparar();
    await repo.confirmarResultado(t.daniel, "RF-00139", { revisoEvidencias: true });
    const nueva = (quien: ClavePersona) => ({ ...captura("7348"), quien });
    expect(await repo.pedirCorreccionResultado(t.andrea, "RF-00139", motivo("error_transcripcion"), [nueva("jtorres"), nueva("vortiz")])).toMatchObject({
      ok: false, error: "separacion_funciones",
    });
    expect(await repo.pedirCorreccionResultado(t.julian, "RF-00139", motivo("error_transcripcion"), [nueva("jtorres"), nueva("jtorres")])).toMatchObject({
      ok: false, error: "separacion_funciones",
    });
    const r = await repo.pedirCorreccionResultado(t.julian, "RF-00139", motivo("error_transcripcion"), [nueva("jtorres"), nueva("vortiz")]);
    expect(r).toMatchObject({ ok: true, valor: { accion: "corregir_resultado", primera: { quien: "jtorres" } } });
    expect((await repo.pendientes()).A6).toBe(3);
    expect((await repo.aprobarCorreccionResultado(t.daniel, "RF-00139", { nota: "Revisé las dos nuevas evidencias.", revisoEvidencias: true })).ok).toBe(true);
  });

  it("el sorteo de hoy no se captura antes de las 23:00; el reporte previo ya se puede (las ventas cerraron ayer)", async () => {
    const { repo, t } = await preparar();
    expect(await repo.capturarFuente(t.andrea, "RF-00163", 1, captura("1234"))).toMatchObject({ ok: false, error: "estado_invalido" });
    expect(await repo.enviarReportePrevio(t.julian, "RF-00163")).toMatchObject({ ok: false, error: "separacion_funciones" });
    const d = await repo.detalleSorteo(t.andrea, "RF-00163");
    expect(d?.acciones.find((a) => a.accion === "enviar_reporte_previo")?.bloqueo).toBeUndefined();
    expect(await repo.enviarReportePrevio(t.andrea, "RF-00163")).toMatchObject({ ok: true });
    expect(d?.separacion.puedenConfirmar).toEqual(["dcardenas"]);
    expect(d?.tamano).toMatchObject({ cifras: 3, regla: "Las 3 últimas cifras del premio mayor" });
  });

  it("pide confirmar a quien puede y arma el calendario de diciembre", async () => {
    const { repo, t } = await preparar();
    expect(await repo.pedirConfirmacion(t.andrea, "RF-00139", "dcardenas")).toMatchObject({ ok: true, mensaje: "Le avisamos a Daniel Cárdenas. Queda en la bitácora." });
    expect(await repo.pedirConfirmacion(t.andrea, "RF-00139", "jtorres")).toMatchObject({ ok: false, error: "separacion_funciones" });
    const cal = await repo.calendarioSorteos(t.andrea, "2026-12");
    const dias = cal?.semanas.flat() ?? [];
    expect(cal?.semanas).toHaveLength(5);
    expect(dias[0]).toMatchObject({ fecha: "2026-11-30", delMes: false });
    expect(dias.find((x) => x.fecha === "2026-12-03")).toMatchObject({ sorteos: 1, porConfirmar: true });
    expect(dias.find((x) => x.fecha === "2026-12-04")).toMatchObject({ sorteos: 1, esHoy: true });
    const porDia = Object.fromEntries(dias.filter((x) => x.delMes && x.sorteos > 0).map((x) => [x.fecha.slice(8), x.sorteos]));
    expect(porDia).toEqual({ "02": 1, "03": 1, "04": 1, "05": 2, "09": 1, "10": 1, "11": 2, "12": 1, "16": 1, "17": 1, "18": 3, "19": 1, "23": 2, "26": 1, "30": 1 });
  });
});
