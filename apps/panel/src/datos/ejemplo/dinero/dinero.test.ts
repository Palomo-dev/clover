import { beforeEach, describe, expect, it } from "vitest";
import type { ClavePersona, Motivo, Resultado } from "../../tipos/comun";
import type { ReporteFiscal } from "../../tipos/dinero";
import { TIPO_CONTENIDO } from "../../archivos";
import { crearRepositorioEjemplo } from "../index";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "../equipo";
import { codigoGanadorDe, venceDeclaracion } from "./entregas";
import { cargosDerechos } from "./util";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;

/** Los primeros bytes de un archivo («%PDF», «PK»); vacío si llegó como texto. */
const firma = (c: string | Uint8Array, n: number) => (typeof c === "string" ? "" : String.fromCharCode(...c.slice(0, n)));

let repo: Repo;
const tokens = new Map<ClavePersona, string>();

async function sesion(clave: ClavePersona): Promise<string> {
  const guardado = tokens.get(clave);
  if (guardado) return guardado;
  const i = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!i.ok) throw new Error(i.mensaje);
  const v = await repo.verificarCodigo(i.valor.intento, CODIGO_ENSAYO);
  if (!v.ok) throw new Error(v.mensaje);
  tokens.set(clave, v.valor.token);
  return v.valor.token;
}

function valor<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(`${r.error}: ${r.mensaje}`);
  return r.valor;
}
const error = (r: Resultado<unknown>) => (r.ok ? "ok" : r.error);
const motivo = (codigo: string, detalle = "Revisado con el equipo y con soporte."): Motivo => ({ codigo, detalle });

beforeEach(() => {
  repo = crearRepositorioEjemplo("ensayo");
  tokens.clear();
});

describe("conteos", () => {
  it("A7 = 18, A8 = 6, A9 = 11 al empezar", async () => {
    const p = await repo.pendientes();
    expect([p.A7, p.A8, p.A9]).toEqual([18, 6, 11]);
  });

  it("las pestañas de A7 suman 18 y los segmentos del diseño cuadran", async () => {
    const c = valor(await repo.colaFinanzas(await sesion("crios"), {}));
    expect(c.resumen.pestanas).toEqual({ conciliacion: 3, derechos: 4, comisiones: null, desembolsos: 4, devoluciones: 2, contracargos: 5 });
    expect(c.resumen.segmentos).toMatchObject({ abiertos: 10, por_aprobar: 4, retenidos: 6, pagados: 0 });
    if (c.pestana !== "desembolsos") throw new Error("pestaña");
    expect(c.filas.total).toBe(10);
    expect(c.filas.elementos.map((f) => f.movimiento ?? f.rifa.id)).toEqual([
      "MV-004797", "MV-004812", "MV-004809", "MV-004815", "RF-00146", "RF-00149", "RF-00150", "RF-00153",
    ]);
  });

  it("A8 y A9 en el orden del diseño", async () => {
    const t = await sesion("agomez");
    const e = valor(await repo.colaEntregas(t, {}));
    expect(e.filas.elementos.map((f) => f.rifa.id)).toEqual(["RF-00146", "RF-00149", "RF-00150", "RF-00153", "RF-00143", "RF-00139"]);
    expect(e.resumen.vencidas).toBe(1);
    const c = valor(await repo.colaReclamos(t, {}));
    expect(c.resumen).toMatchObject({ pendientes: 11, pestanas: { casos: 5, alertas: 4, bloqueos: 2 }, asignadosAMi: 3 });
    expect(c.filas.elementos.map((f) => f.id)).toEqual(["CS-0415", "CS-0418", "CS-0417", "CS-0421", "CS-0419"]);
    const a = valor(await repo.colaReclamos(t, { pestana: "alertas" }));
    expect(a.filas.elementos.map((f) => f.id)).toEqual(["CS-0424", "CS-0423", "CS-0425", "CS-0426"]);
  });
});

describe("reglas de dinero", () => {
  it("quien pide un desembolso no lo aprueba (separacion_funciones) y el detalle da la razón", async () => {
    const t = await sesion("crios");
    const d = valor(await repo.detalleDesembolso(t, "MV-004797"));
    expect(d.acciones.aprobar).toMatchObject({ razon: "pidio_el_desembolso", quien: "crios", cuando: "2026-12-01T11:30:00-05:00" });
    expect(error(await repo.aprobarDesembolso(t, "MV-004797", { revisado: true }))).toBe("separacion_funciones");
  });

  it("un desembolso de más de $ 20.000.000 con una sola aprobación no se paga", async () => {
    const t = await sesion("crios");
    const d = valor(await repo.detalleDesembolso(t, "MV-004812"));
    expect(d.valor).toBe(22_275_000);
    expect(d.aprobacionesRequeridas).toBe(2);
    expect(d.estado).toBe("aprobacion_1");
    expect(d.pagado).toBeUndefined();
    expect(error(await repo.aprobarDesembolso(t, "MV-004812", { revisado: true }))).toBe("motivo_requerido");
    const f = valor(await repo.aprobarDesembolso(t, "MV-004812", { revisado: true, motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" } }));
    expect(f.estado).toBe("pagado");
  });

  it("la segunda aprobación no puede ser de la misma persona (misma_persona)", async () => {
    const t = await sesion("dcardenas");
    const r = await repo.aprobarDesembolso(t, "MV-004812", { revisado: true, motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" } });
    expect(error(r)).toBe("misma_persona");
    const d = valor(await repo.detalleDesembolso(t, "MV-004812"));
    expect(d.acciones.aprobar).toMatchObject({ razon: "ya_aprobaste" });
  });

  it("una decisión negativa sin motivo se rechaza (motivo_requerido)", async () => {
    const crios = await sesion("crios");
    expect(error(await repo.retenerDesembolso(crios, "MV-004809", { codigo: "", detalle: "" }))).toBe("motivo_requerido");
    expect(error(await repo.retenerDesembolso(crios, "MV-004809", { codigo: "cuenta_sin_verificar", detalle: "corto" }))).toBe("motivo_requerido");
    const ag = await sesion("agomez");
    expect(error(await repo.pedirCorreccion(ag, "RF-00149", { codigo: "declaracion_incompleta", detalle: "" }))).toBe("motivo_requerido");
    expect(error(await repo.decidirAlerta(ag, "CS-0423", { decision: "bloquear_una", cuenta: "US-104512", motivo: { codigo: "", detalle: "" } }))).toBe("motivo_requerido");
    const dc = await sesion("dcardenas");
    expect(error(await repo.rechazarCambioConfiguracion(dc, "CF-0007", { codigo: "tarifa_proveedor", detalle: "" }))).toBe("motivo_requerido");
  });

  it("los pagos al rifador solo salen con la entrega cerrada", async () => {
    const t = await sesion("crios");
    expect(error(await repo.pedirDesembolso(t, "RF-00143"))).toBe("estado_invalido");
    const d = valor(await repo.detalleDesembolso(t, "RF-00143"));
    expect(d.acciones.pedir).toMatchObject({ razon: "entrega_abierta" });
  });

  it("toda devolución pide dos personas distintas y quien la pide no la aprueba", async () => {
    const ag = await sesion("agomez");
    const crios = await sesion("crios");
    const dc = await sesion("dcardenas");
    const nueva = valor(await repo.pedirDevolucion(crios, {
      rifa: "RF-00142", destinatarios: [{ usuario: "US-100318", valor: 80_000 }], motivo: motivo("pago_sin_boleto"), partida: "MV-004804",
    }));
    expect(error(await repo.aprobarDevolucion(crios, nueva.id, motivo("pago_sin_boleto")))).toBe("separacion_funciones");
    expect(valor(await repo.aprobarDevolucion(dc, "MV-004819", motivo("cobro_duplicado"))).estado).toBe("aprobacion_1");
    expect(error(await repo.aprobarDevolucion(dc, "MV-004819", motivo("cobro_duplicado")))).toBe("misma_persona");
    expect(valor(await repo.aprobarDevolucion(crios, "MV-004819", motivo("cobro_duplicado"))).estado).toBe("devuelta");
    // El caso que esperaba a Finanzas se cierra con la devolución.
    expect((await repo.colaReclamos(ag, {})).ok && (await repo.pendientes()).A9).toBe(10);
  });
});

describe("fiscalización (fiscal.01)", () => {
  it("lee y exporta A12, y la exportación queda en la bitácora", async () => {
    const t = await sesion("fiscal.01");
    const res = valor(await repo.resumenFiscalizacion(t));
    expect(res).toMatchObject({ rifasAutorizadas: 13, derechosPagados: 23_100_000 });
    const rifas = valor(await repo.fiscalRifas(t, {}));
    expect(rifas.filas.total).toBe(13);
    expect(rifas.filas.elementos.map((f) => f.rifa.id)).toEqual(["RF-00142", "RF-00151", "RF-00139", "RF-00143", "RF-00144", "RF-00147", "RF-00145", "RF-00148"]);
    const ventas = valor(await repo.fiscalVentas(t, {}));
    expect(ventas.totalesPagina).toMatchObject({ valor: 114_650_000, pasarela: 114_480_000, diferencia: -170_000 });
    const derechos = valor(await repo.fiscalDerechos(t, {}));
    expect(derechos.totalesPagina).toMatchObject({ totalEmitido: 147_500_000, derechos: 20_650_000 });
    expect(valor(await repo.fiscalResultados(t, {})).filas.total).toBe(10);
    const ficha = valor(await repo.fichaFiscal(t, "RF-00144"));
    expect(ficha.legales.premioPorcentaje).toBe(43.96);
    expect(ficha.liquidacion?.neto).toBe(22_275_000);
    expect(valor(await repo.comprobanteFiscal(t, "RF-00139", "acta_resultado")).disponible).toBe(false);
    const acta = valor(await repo.comprobanteFiscal(t, "RF-00144", "acta_resultado"));
    expect(acta.descripcion).toBe("Lotería de Medellín · 27/11/2026 23:00 · Premio mayor 5381 · Boleto ganador N.º 0381");
    const antes = repo.ctx.bitacora.length;
    const archivo = valor(await repo.exportarFiscalizacion(t, { reporte: "rifas", formato: "csv", desde: "2026-10-01", hasta: "2026-12-04" }));
    expect(archivo.nombre).toBe("clover-reporte-rifas-2026-10-01-2026-12-04.csv");
    expect(archivo.registros).toBe(13);
    const lineas = String(archivo.contenido).split("\r\n");
    expect(lineas[0]).toBe("\ufeffcodigo,nombre,rifador,autorizacion,loteria,fecha_sorteo,emitidos,vendidos,total_emitido,estado_texto");
    expect(lineas).toHaveLength(1 + 13 + 1);
    expect(lineas.find((l) => l.startsWith("RF-00144,"))).toMatch(/,Lotería de Medellín,2026-11-27T23:00:00-05:00,1000,\d+,\d+,/);
    expect(repo.ctx.bitacora.length).toBe(antes + 1);
    expect(repo.ctx.bitacora.at(-1)).toMatchObject({ accion: "Exportó un reporte", actor: { tipo: "persona", clave: "fiscal.01" } });
    const pdf = valor(await repo.exportarFiscalizacion(t, { reporte: "ficha", formato: "pdf", desde: "2026-10-01", hasta: "2026-12-04", rifa: "RF-00144" }));
    expect(pdf).toMatchObject({ nombre: "clover-ficha-rf-00144-2026-12-04.pdf", tipoContenido: "application/pdf", registros: 1 });
    expect(firma(pdf.contenido, 4)).toBe("%PDF");
    const ficha2 = await repo.exportarFiscalizacion(t, { reporte: "ficha", formato: "xlsx", desde: "2026-10-01", hasta: "2026-12-04", rifa: "RF-00144" });
    expect(ficha2).toMatchObject({ ok: false, mensaje: "La ficha completa se exporta en PDF." });
    const bit = valor(await repo.bitacoraTabla(t, { desde: "2026-12-01", hasta: "2026-12-04" }));
    expect(bit.filas.total).toBeGreaterThan(8);
  });

  it("no puede escribir nada (solo_lectura)", async () => {
    const t = await sesion("fiscal.01");
    const m = motivo("otro");
    const intentos: Resultado<unknown>[] = [
      await repo.aprobarDesembolso(t, "MV-004812", { revisado: true, motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" } }),
      await repo.retenerDesembolso(t, "MV-004809", m),
      await repo.pedirDesembolso(t, "RF-00143"),
      await repo.pedirDevolucion(t, { rifa: "RF-00151", destinatarios: [{ usuario: "US-100552", valor: 150_000 }], motivo: m }),
      await repo.aprobarDevolucion(t, "MV-004820", m),
      await repo.anularBoleto(t, "RF-00151", "MV-004803", m),
      await repo.verificarPagoDerechos(t, "RF-00157"),
      await repo.responderContracargo(t, "MV-004611", ["boleto_nominativo"]),
      await repo.cerrarEntrega(t, "RF-00143", { revisado: true, revision: {} }),
      await repo.pedirCorreccion(t, "RF-00149", m),
      await repo.resolverCaso(t, "CS-0418", { resolucion: "emitir_boleto", respuesta: "Hola" }),
      await repo.decidirAlerta(t, "CS-0423", { decision: "descartar", motivo: m }),
      await repo.resolverBloqueoChat(t, "CS-0428", { levantar: false, proponerAdvertencia: true }),
      await repo.abrirCaso(t, { asunto: "Prueba", usuario: "US-100214", motivo: m }),
      await repo.proponerCambioConfiguracion(t, { objeto: { tipo: "ajuste", clave: "comision" }, nuevo: 9, vigenteDesde: "2027-01-01", motivo: m }),
      await repo.aprobarCambioConfiguracion(t, "CF-0007", { leido: true }),
      await repo.guardarConfiguracion(t, { categorias: [{ codigo: "deportes", habilitada: true }], motivo: m }),
    ];
    expect(intentos.map(error)).toEqual(intentos.map(() => "solo_lectura"));
  });

  it("no puede leer las colas del equipo (sin_permiso)", async () => {
    const t = await sesion("fiscal.01");
    expect(error(await repo.colaFinanzas(t, {}))).toBe("sin_permiso");
    expect(error(await repo.detalleDesembolso(t, "MV-004812"))).toBe("sin_permiso");
    expect(error(await repo.colaEntregas(t, {}))).toBe("sin_permiso");
    expect(error(await repo.colaReclamos(t, {}))).toBe("sin_permiso");
    expect(error(await repo.configuracion(t))).toBe("sin_permiso");
    expect(error(await repo.exportarBitacora(t, { formato: "csv", desde: "2026-12-01", hasta: "2026-12-04" }))).toBe("sin_permiso");
  });

  it("el equipo no lee A12", async () => {
    expect(error(await repo.fiscalRifas(await sesion("agomez"), {}))).toBe("sin_permiso");
  });
});

describe("bitácora", () => {
  it("el repositorio no tiene operaciones que la cambien", () => {
    const conBitacora = Object.keys(repo).filter((k) => /bit[aá]cora/i.test(k)).sort();
    expect(conBitacora).toEqual(["bitacora", "bitacoraTabla", "exportarBitacora", "registroBitacora"]);
    const escriben = Object.keys(repo).filter((k) => /^(borrar|editar|eliminar|corregir|cambiar|actualizar|guardar)/i.test(k) && /bit[aá]cora|registro/i.test(k));
    expect(escriben).toEqual([]);
  });

  it("exportar agrega un registro y no toca los anteriores", async () => {
    const t = await sesion("crios");
    const copia = structuredClone(repo.ctx.bitacora);
    const a = valor(await repo.exportarBitacora(t, { formato: "csv", desde: "2026-12-01", hasta: "2026-12-04" }));
    expect(a.nombre).toBe("clover-bitacora-2026-12-01-2026-12-04.csv");
    const lineas = String(a.contenido).split("\r\n");
    expect(lineas[0]).toBe("\ufeffcodigo,ocurrido_en,responsable,accion,rifa_codigo,detalle,huella");
    expect(lineas).toHaveLength(a.registros + 2);
    expect(lineas.slice(1, -1).every((l) => /^BT-\d{7},2026-12-0[1-4]T/.test(l))).toBe(true);
    expect(repo.ctx.bitacora.slice(0, copia.length)).toEqual(copia);
    expect(repo.ctx.bitacora.at(-1)?.accion).toBe("Exportó la bitácora");
    expect(error(await repo.exportarBitacora(t, { formato: "csv", desde: "2025-01-01", hasta: "2026-12-04" }))).toBe("estado_invalido");
  });

  it("en PDF y Excel entrega la muestra aprobada, en bytes", async () => {
    const t = await sesion("crios");
    const rango = { desde: "2026-12-01", hasta: "2026-12-04" };
    const pdf = valor(await repo.exportarBitacora(t, { formato: "pdf", ...rango }));
    expect([pdf.nombre, pdf.tipoContenido, firma(pdf.contenido, 4)]).toEqual(["clover-bitacora-2026-12-01-2026-12-04.pdf", TIPO_CONTENIDO.pdf, "%PDF"]);
    const xlsx = valor(await repo.exportarBitacora(t, { formato: "xlsx", ...rango }));
    expect([xlsx.nombre, xlsx.tipoContenido, firma(xlsx.contenido, 2)]).toEqual(["clover-bitacora-2026-12-01-2026-12-04.xlsx", TIPO_CONTENIDO.xlsx, "PK"]);
  });

  it("Operaciones lee pero no exporta", async () => {
    const t = await sesion("agomez");
    expect(valor(await repo.bitacoraTabla(t, {})).filas.total).toBeGreaterThan(0);
    expect(error(await repo.exportarBitacora(t, { formato: "csv", desde: "2026-12-01", hasta: "2026-12-04" }))).toBe("sin_permiso");
  });

  it("el registro del 04/12/2026 09:15 tiene su detalle y su huella", async () => {
    const t = await sesion("agomez");
    const tabla = valor(await repo.bitacoraTabla(t, { busqueda: "MV-004812", tipos: ["desembolso"] }));
    const fila = tabla.filas.elementos.find((f) => f.cuando === "2026-12-04T09:15:22-05:00");
    expect(fila).toMatchObject({ responsable: "Daniel Cárdenas", responsableDetalle: "Superadministrador", origen: "persona", motivo: "Entrega cerrada y conciliación sin diferencias" });
    const d = valor(await repo.registroBitacora(t, fila?.id ?? ""));
    expect(d).toMatchObject({ antes: "Estado: Por aprobar · 0 de 2", despues: "Estado: Aprobación 1 de 2", ip: "190.0.0.0", responsableCompleto: "Daniel Cárdenas · dcardenas · Superadministrador" });
    expect(d.huella).toMatch(/^[0-9a-f]{64}$/);
    expect(d.enlaces.map((e) => e.texto)).toEqual(["Ver la rifa", "Ver el desembolso"]);
    const regla = valor(await repo.bitacoraTabla(t, { origenes: ["regla"] }));
    expect(regla.filas.elementos.some((f) => f.responsable === "Regla automática" && f.responsableDetalle === "Compras")).toBe(true);
  });
});

describe("camino feliz · A7 Finanzas", () => {
  it("aprueba un desembolso de una sola aprobación y el conteo baja", async () => {
    const t = await sesion("crios");
    const f = valor(await repo.aprobarDesembolso(t, "MV-004809", { revisado: true }));
    expect(f.estado).toBe("pagado");
    expect((await repo.pendientes()).A7).toBe(17);
    const c = valor(await repo.colaFinanzas(t, { segmento: "pagados" }));
    if (c.pestana !== "desembolsos") throw new Error("pestaña");
    expect(c.filas.total).toBe(1);
  });

  it("retiene y libera con motivo", async () => {
    const t = await sesion("crios");
    expect(valor(await repo.retenerDesembolso(t, "MV-004815", motivo("cuenta_sin_verificar"))).estado).toBe("retenido");
    expect((await repo.pendientes()).A7).toBe(17);
    expect(valor(await repo.liberarDesembolso(t, "MV-004815", motivo("cuenta_verificada"))).estado).toBe("por_aprobar");
  });

  it("aprueba la devolución de RF-00148 (2 de 2) y los boletos quedan anulados", async () => {
    const t = await sesion("crios");
    expect(valor(await repo.aprobarDevolucion(t, "MV-004820", motivo("rifa_suspendida"))).estado).toBe("devuelta");
    expect((await repo.rifa("RF-00148"))?.vendidos).toBe(0);
  });

  it("concilia RF-00151 y RF-00142 resolviendo sus partidas", async () => {
    const t = await sesion("crios");
    const d = valor(await repo.detalleConciliacion(t, "RF-00151"));
    expect(d).toMatchObject({ diferencia: 150_000, partidasAbiertas: 2, clover: { boletos: 88, valor: 13_200_000 } });
    expect(d.acciones.conciliar).toMatchObject({ razon: "partidas_abiertas", cantidad: 2 });
    valor(await repo.anularBoleto(t, "RF-00151", "MV-004803", motivo("pasarela_rechazo")));
    expect((await repo.rifa("RF-00151"))?.vendidos).toBe(87);
    valor(await repo.pedirDevolucion(t, { rifa: "RF-00151", destinatarios: [{ usuario: "US-100552", valor: 150_000 }], motivo: motivo("pago_sin_boleto"), partida: "MV-004801" }));
    expect(valor(await repo.conciliarRifa(t, "RF-00151")).estado).toBe("conciliado");
    valor(await repo.marcarPartidaExplicada(t, "RF-00142", "MV-004804", motivo("devolucion_en_tramite")));
    expect(valor(await repo.conciliarRifa(t, "RF-00142")).partidasAbiertas).toBe(0);
    // 3 partidas menos y 1 devolución más.
    expect((await repo.pendientes()).A7).toBe(16);
  });

  it("derechos: pide el saldo y verifica un pago", async () => {
    const t = await sesion("crios");
    const d = valor(await repo.detalleDerechos(t, "RF-00158"));
    expect(d).toMatchObject({ valor: 350_000, consignado: 300_000, falta: 50_000, proximoGiro: "2026-12-15" });
    expect(d.acciones.verificar).toMatchObject({ razon: "pago_incompleto", cantidad: 50_000 });
    valor(await repo.pedirSaldoDerechos(t, "RF-00158", motivo("pago_incompleto")));
    expect(valor(await repo.verificarPagoDerechos(t, "RF-00157")).estado).toBe("verificado");
    expect((await repo.pendientes()).A7).toBe(17);
  });

  it("contracargos: responde con evidencia y acepta otro", async () => {
    const t = await sesion("crios");
    expect(valor(await repo.responderContracargo(t, "MV-004611", ["boleto_nominativo", "identidad_verificada"])).estado).toBe("respondido");
    expect(valor(await repo.aceptarContracargo(t, "MV-004612", motivo("sin_evidencia"))).estado).toBe("aceptado");
    expect((await repo.rifa("RF-00142"))?.vendidos).toBe(639);
    expect((await repo.pendientes()).A7).toBe(16);
  });

  it("comisiones de noviembre como en el diseño, y descargas", async () => {
    const t = await sesion("crios");
    const c = valor(await repo.colaFinanzas(t, { pestana: "comisiones" }));
    if (c.pestana !== "comisiones") throw new Error("pestaña");
    expect(c.informe.periodo).toBe("2026-11");
    expect(c.informe.totales).toEqual({ rifas: 8, vendido: 58_440_000, comision: 4_675_200, pasarela: 1_694_760, neto: 52_070_040 });
    expect(c.informe.filas.map((f) => f.rifa.id)).toEqual(["RF-00149", "RF-00150", "RF-00152", "RF-00145", "RF-00147", "RF-00144", "RF-00153", "RF-00143"]);
    expect(valor(await repo.descargarCortePasarela(t)).nombre).toBe("clover-corte-pasarela-2026-12-04.csv");
    const partidas = valor(await repo.exportarPartidas(t, "RF-00151"));
    expect(partidas).toMatchObject({ nombre: "clover-partidas-rf-00151-2026-12-04.csv", registros: 3 });
    expect(String(partidas.contenido).split("\r\n")[0]).toBe("\ufeffcodigo,usuario,detalle,valor,estado,nota");
  });
});

describe("camino feliz · A8 Entregas", () => {
  it("cierra la entrega de RF-00143 y el desembolso queda listo para pedirse", async () => {
    const ag = await sesion("agomez");
    const d = valor(await repo.detalleEntrega(ag, "RF-00143"));
    expect(d.ganador?.alias).toBe("pao.v");
    expect(d.desembolso.valor).toBe(4_009_500);
    expect(error(await repo.cerrarEntrega(ag, "RF-00146", { revisado: true, revision: {} }))).toBe("estado_invalido");
    const r = valor(await repo.cerrarEntrega(ag, "RF-00143", { revisado: true, revision: {} }));
    expect(r.sinMarcar).toEqual(["serial_factura"]);
    expect((await repo.rifa("RF-00143"))?.estado).toBe("premio_entregado");
    expect((await repo.pendientes()).A8).toBe(5);
    const crios = await sesion("crios");
    const f = valor(await repo.pedirDesembolso(crios, "RF-00143"));
    expect(f).toMatchObject({ estado: "por_aprobar", valor: 4_009_500, vence: "2026-12-10" });
    expect(error(await repo.aprobarDesembolso(crios, f.movimiento ?? "MV-000000", { revisado: true }))).toBe("separacion_funciones");
    expect(valor(await repo.aprobarDesembolso(await sesion("dcardenas"), f.movimiento ?? "MV-000000", { revisado: true })).estado).toBe("pagado");
  });

  it("pide corrección, abre caso de incumplimiento y escribe al rifador", async () => {
    const ag = await sesion("agomez");
    expect(valor(await repo.pedirCorreccion(ag, "RF-00149", motivo("declaracion_incompleta"))).estado).toBe("correccion_pedida");
    const caso = valor(await repo.abrirCasoIncumplimiento(ag, "RF-00146", motivo("entrega_vencida")));
    expect(caso.id).toBe("CS-0429");
    expect((await repo.pendientes()).A9).toBe(12);
    expect((await repo.escribirAlRifador(ag, "RF-00150", "Recuerda que la entrega no tiene costo para el ganador.")).ok).toBe(true);
    const h = valor(await repo.detalleEntrega(ag, "RF-00146")).historial;
    expect(h[0]?.accion).toBe("Abrió el caso CS-0429");
  });
});

describe("camino feliz · A9 Reclamos y fraude", () => {
  it("resuelve CS-0418 emitiendo el boleto y cierra la partida en Finanzas", async () => {
    const ag = await sesion("agomez");
    const d = valor(await repo.detalleCaso(ag, "CS-0418"));
    if (d.tipo !== "soporte") throw new Error("tipo");
    expect(d.resolucionSugerida).toBe("emitir_boleto");
    expect(d.sugerencia?.confianza).toBe(88);
    valor(await repo.resolverCaso(ag, "CS-0418", { resolucion: "emitir_boleto", respuesta: d.respuestaSugerida }));
    const p = await repo.pendientes();
    expect([p.A7, p.A9]).toEqual([17, 10]);
    expect((await repo.rifa("RF-00151"))?.vendidos).toBe(89);
  });

  it("devuelve desde un caso (va a Finanzas) y responde otro", async () => {
    const ag = await sesion("agomez");
    expect(valor(await repo.resolverCaso(ag, "CS-0417", { resolucion: "devolver", respuesta: "", motivo: motivo("pago_sin_boleto") })).estado).toBe("esperando_finanzas");
    expect(valor(await repo.resolverCaso(ag, "CS-0419", { resolucion: "responder", respuesta: "El ganador sale de la Lotería de Medellín." })).estado).toBe("cerrado");
    const p = await repo.pendientes();
    expect([p.A7, p.A9]).toEqual([18, 10]);
  });

  it("decide la alerta CS-0423: bloquea k.hoyos22 y pausa la entrega de RF-00153; luego levanta el bloqueo", async () => {
    const ag = await sesion("agomez");
    valor(await repo.decidirAlerta(ag, "CS-0423", { decision: "bloquear_una", cuenta: "US-104512", pausarEntrega: "RF-00153", motivo: motivo("cuentas_duplicadas") }));
    expect((await repo.usuario("US-104512"))?.estado).toBe("suspendido");
    expect(valor(await repo.detalleEntrega(ag, "RF-00153")).pausada).toBe(true);
    expect((await repo.pendientes()).A9).toBe(10);
    valor(await repo.levantarBloqueoCuenta(ag, "US-104512", motivo("bloqueo_por_error")));
    expect((await repo.usuario("US-104512"))?.estado).toBe("activo");
  });

  it("resuelve el bloqueo de CS-0428, escala, reasigna y abre un caso", async () => {
    const ag = await sesion("agomez");
    const d = valor(await repo.detalleCaso(ag, "CS-0428"));
    if (d.tipo !== "bloqueo") throw new Error("tipo");
    expect(d.conversacion[1]?.partes[1]).toEqual({ tipo: "bloqueado", dato: "enlace_pago" });
    valor(await repo.resolverBloqueoChat(ag, "CS-0428", { levantar: false, mensajeGanador: d.mensajeSugerido, proponerAdvertencia: true }));
    expect(error(await repo.resolverBloqueoChat(ag, "CS-0427", { levantar: true, proponerAdvertencia: false }))).toBe("motivo_requerido");
    expect(valor(await repo.escalarCaso(ag, "CS-0421", "cumplimiento")).responsable).toBe("vortiz");
    expect(valor(await repo.reasignarCaso(ag, "CS-0425", "agomez")).responsable).toBe("agomez");
    expect(valor(await repo.abrirCaso(ag, { asunto: "Revisar compra", usuario: "US-104871", rifa: "RF-00142", motivo: motivo("otro") })).id).toBe("CS-0429");
  });
});

describe("camino feliz · A11 Configuración", () => {
  it("aprueba el cambio pendiente de la pasarela con otra persona", async () => {
    const crios = await sesion("crios");
    const c = valor(await repo.configuracion(crios));
    expect(c.acciones.cambios["CF-0007"]?.aprobar).toMatchObject({ razon: "sin_permiso" });
    const dc = await sesion("dcardenas");
    const cfg = valor(await repo.configuracion(dc));
    expect(cfg.acciones.cambios["CF-0007"]?.aprobar).toBe(true);
    expect(cfg.tamanos.map((t) => [t.boletos, t.estado])).toEqual([[100, "habilitado"], [1000, "habilitado"], [10000, "habilitado"], [100000, "por_validar"]]);
    expect(error(await repo.aprobarCambioConfiguracion(dc, "CF-0007", { leido: false as unknown as true }))).toBe("estado_invalido");
    const r = await repo.aprobarCambioConfiguracion(dc, "CF-0007", { leido: true });
    expect(r.ok && r.mensaje).toBe("Cambio aprobado. Costo de la pasarela: 3,1 % desde el 01/01/2027. Queda en la bitácora.");
    const pasarela = valor(await repo.configuracion(dc)).ajustes.find((a) => a.clave === "pasarela");
    expect(pasarela).toMatchObject({ valor: 2.9, programado: { valor: 3.1, desde: "2027-01-01" } });
  });

  it("habilitar un tamaño de rifa pide segunda aprobación de otra persona", async () => {
    const dc = await sesion("dcardenas");
    const cambio = valor(await repo.proponerCambioConfiguracion(dc, {
      objeto: { tipo: "tamano", boletos: 100_000 }, nuevo: "habilitado", vigenteDesde: "2026-12-04", motivo: motivo("norma_autoridad", "La autoridad validó la regla de 5 cifras."),
    }));
    expect(cambio.doble.accion).toBe("habilitar_tamano");
    expect(error(await repo.aprobarCambioConfiguracion(dc, cambio.id, { leido: true }))).toBe("misma_persona");
    const t = valor(await repo.tamanosRifa(await sesion("agomez")));
    expect(t.find((x) => x.boletos === 100_000)).toMatchObject({ estado: "por_validar", pendiente: cambio.id });
  });

  it("Finanzas propone un porcentaje y el superadministrador lo rechaza con motivo", async () => {
    const crios = await sesion("crios");
    const c = valor(await repo.proponerCambioConfiguracion(crios, { objeto: { tipo: "ajuste", clave: "comision" }, nuevo: 8.5, vigenteDesde: "2027-02-01", motivo: motivo("comite_producto") }));
    expect(c.efecto).toEqual({ vendido: 25_000_000, netoActual: 22_275_000, netoNuevo: 22_150_000 });
    expect(error(await repo.proponerCambioConfiguracion(crios, { objeto: { tipo: "loteria", loteria: "boyaca", campo: "habilitada" }, nuevo: false, vigenteDesde: "2027-01-01", motivo: motivo("otro") }))).toBe("sin_permiso");
    expect(error(await repo.proponerCambioConfiguracion(await sesion("dcardenas"), { objeto: { tipo: "ajuste", clave: "premio_minimo" }, nuevo: 35, vigenteDesde: "2027-01-01", motivo: motivo("comite_producto") }))).toBe("estado_invalido");
    // Dos pisos: 40 % las autorizadas y 30 % las verificadas por Clover.
    const pisos = valor(await repo.configuracion(crios)).ajustes.filter((a) => a.clave.startsWith("premio_minimo"));
    expect(pisos.map((a) => [a.clave, a.valor])).toEqual([["premio_minimo", 40], ["premio_minimo_verificada", 30]]);
    const verificada = { objeto: { tipo: "ajuste", clave: "premio_minimo_verificada" }, vigenteDesde: "2027-01-01", motivo: motivo("comite_producto") } as const;
    expect(error(await repo.proponerCambioConfiguracion(crios, { ...verificada, nuevo: 101 }))).toBe("estado_invalido");
    expect(valor(await repo.proponerCambioConfiguracion(crios, { ...verificada, nuevo: 25 })).estado).toBe("pendiente");
    expect(valor(await repo.rechazarCambioConfiguracion(await sesion("dcardenas"), c.id, motivo("comite_producto"))).estado).toBe("rechazado");
  });

  it("guarda la categoría Deportes con motivo y sin doble aprobación", async () => {
    const dc = await sesion("dcardenas");
    expect(valor(await repo.guardarConfiguracion(dc, { categorias: [{ codigo: "deportes", habilitada: true }], motivo: motivo("comite_producto", "Comité del 02/12/2026: premios deportivos nuevos con factura.") })).cambios).toBe(1);
    expect(error(await repo.guardarConfiguracion(dc, { categorias: [{ codigo: "deportes", habilitada: true }], motivo: motivo("comite_producto") }))).toBe("estado_invalido");
    expect(error(await repo.guardarConfiguracion(await sesion("crios"), { categorias: [], motivo: motivo("otro") }))).toBe("sin_permiso");
  });
});

describe("enlaces con lo común", () => {
  it("el registro del diseño conserva su id y no hay ids repetidos", () => {
    const ids = repo.ctx.bitacora.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const r = repo.ctx.bitacora.find((x) => x.id === "BT-0048213");
    expect(r).toMatchObject({ accion: "Aprobó un desembolso (1 de 2)", objeto: "MV-004812", motivo: "Entrega cerrada y conciliación sin diferencias", ip: "190.0.0.0" });
    const regla = repo.ctx.bitacora.find((x) => x.accion === "Abrió una alerta de fraude" && x.detalle?.startsWith("CS-0425"));
    expect(regla?.actor).toEqual({ tipo: "regla", nombre: "Compras" });
  });

  it("RF-00143 usa el resultado corregido de Boyacá (4985) y su ganadora tiene el N.º 0085", async () => {
    expect((await repo.rifa("RF-00143"))?.resultado).toMatchObject({ premioMayor: { numero: "4985", serie: "087" }, numero: "85", ganadorId: "US-100318" });
    const d = valor(await repo.detalleEntrega(await sesion("agomez"), "RF-00143"));
    expect(d).toMatchObject({ boleto: 85, resultado: { premioMayor: "4985", numero: "85", cifras: 2 } });
  });

  it("si A6 confirma RF-00139, A8 la pasa a «Por agendar» con su plazo", async () => {
    const r = repo.ctx.rifas.get("RF-00139");
    if (!r) throw new Error("rifa");
    r.resultado = { premioMayor: { numero: "7341", serie: "112" }, numero: "41", confirmado: "2026-12-04T10:30:00-05:00", confirmadoPor: "dcardenas", ganadorId: "US-100318" };
    const d = valor(await repo.detalleEntrega(await sesion("agomez"), "RF-00139"));
    expect(d).toMatchObject({ estado: "por_agendar", vence: "2027-01-03", boleto: 41, ganador: { alias: "pao.v" } });
  });

  it("moderación abre un caso real en A9 con ctx.enlaces.crearCaso", async () => {
    const id = repo.ctx.enlaces.crearCaso?.({ usuario: "US-104871", titulo: "Reporte de compra sospechosa", origen: "Reportes", rifa: "RF-00142", detalle: "Pasado desde RP-00537.", quien: "smejia" });
    expect(id).toBe("CS-0429");
    expect((await repo.pendientes()).A9).toBe(12);
    const d = valor(await repo.detalleCaso(await sesion("agomez"), "CS-0429"));
    expect(d).toMatchObject({ asunto: "Reporte de compra sospechosa", canal: "Reportes", estado: "abierto" });
  });
});

describe("Coljuegos · A-14 interruptor general de ventas", () => {
  it("suspender es inmediato, pide motivo y queda en la bitácora; reanudar pide dos personas distintas", async () => {
    const dc = await sesion("dcardenas");
    const crios = await sesion("crios");
    expect(error(await repo.suspenderVentas(crios, { codigo: "falla_pasarela", detalle: "" }))).toBe("motivo_requerido");
    expect(error(await repo.suspenderVentas(await sesion("agomez"), motivo("falla_pasarela")))).toBe("sin_permiso");
    expect(error(await repo.suspenderVentas(await sesion("fiscal.01"), motivo("falla_pasarela")))).toBe("solo_lectura");
    valor(await repo.suspenderVentas(crios, motivo("falla_pasarela", "La pasarela no confirma pagos desde las 10:30.")));
    const p = (await repo.parametros()).ventas_suspendidas;
    expect(p).toMatchObject({ valor: true, cambio: { quien: "crios", motivo: { codigo: "falla_pasarela" } } });
    expect(repo.ctx.bitacora.at(-1)).toMatchObject({ accion: "Suspendió todas las ventas", motivo: expect.stringContaining("Falla de la pasarela") });
    expect(error(await repo.suspenderVentas(dc, motivo("falla_pasarela")))).toBe("estado_invalido");
    // Reanudar: lo pide una persona y lo aprueba otra.
    const cfg = valor(await repo.configuracion(crios));
    expect(cfg.ventas).toMatchObject({ suspendidas: true });
    expect(cfg.acciones.reanudar).toBe(true);
    const cambio = valor(await repo.proponerCambioConfiguracion(crios, { objeto: { tipo: "ventas" }, nuevo: false, vigenteDesde: "2026-12-04", motivo: motivo("otro", "La pasarela volvió a confirmar los pagos.") }));
    expect(cambio.doble.accion).toBe("reanudar_ventas");
    expect((await repo.parametros()).ventas_suspendidas?.valor).toBe(true);
    expect(error(await repo.aprobarCambioConfiguracion(crios, cambio.id, { leido: true }))).toBe("sin_permiso");
    valor(await repo.aprobarCambioConfiguracion(dc, cambio.id, { leido: true }));
    expect((await repo.parametros()).ventas_suspendidas).toMatchObject({ valor: false, cambio: { quien: "dcardenas" } });
  });

  it("quien pide la reanudación no la aprueba (misma_persona)", async () => {
    const dc = await sesion("dcardenas");
    valor(await repo.suspenderVentas(dc, motivo("orden_autoridad", "Orden de la autoridad por revisión del operador.")));
    const cambio = valor(await repo.proponerCambioConfiguracion(dc, { objeto: { tipo: "ventas" }, nuevo: false, vigenteDesde: "2026-12-04", motivo: motivo("norma_autoridad", "La autoridad levantó la orden.") }));
    expect(error(await repo.aprobarCambioConfiguracion(dc, cambio.id, { leido: true }))).toBe("misma_persona");
    expect(error(await repo.proponerCambioConfiguracion(dc, { objeto: { tipo: "ventas" }, nuevo: true, vigenteDesde: "2026-12-04", motivo: motivo("otro") }))).toBe("estado_invalido");
  });
});

describe("Coljuegos · A-21 gastos de administración y timbre", () => {
  it("gastos de 1 % sobre los derechos; el timbre queda pendiente sin el valor de la UVT", async () => {
    const d = valor(await repo.detalleDesembolso(await sesion("crios"), "MV-004812"));
    expect(d.liquidacion.derechos.cargos).toMatchObject({
      gastosAdministracion: { pb: 100, valor: 35_000 }, timbre: { pb: 100, umbralUvt: 6000, estado: "pendiente_uvt" }, total: 3_535_000,
    });
    expect(d.liquidacion.derechos.cargos?.timbre.valor).toBeUndefined();
  });

  it("el timbre aplica solo si los derechos superan el umbral en UVT", async () => {
    const p = structuredClone(await repo.parametros());
    p.uvt_valor = { clave: "uvt_valor", valor: 1_000, fuente: "supuesto" };
    expect(cargosDerechos(p, 11_200_000).timbre).toMatchObject({ estado: "aplica", umbral: 6_000_000, valor: 112_000 });
    expect(cargosDerechos(p, 3_500_000).timbre).toMatchObject({ estado: "no_aplica", umbral: 6_000_000 });
    expect(cargosDerechos(p, 3_500_000).timbre.valor).toBeUndefined();
    expect(cargosDerechos(p, 11_200_000).total).toBe(11_200_000 + 112_000 + 112_000);
  });
});

describe("Coljuegos · A-17, A-18 y A-19 en A8", () => {
  it("la declaración jurada vence 5 días hábiles después del acta, sin contar el festivo del 08/12", () => {
    expect(venceDeclaracion("2026-12-02T10:15:00-05:00", 5)).toBe("2026-12-10");
    expect(venceDeclaracion("2026-12-04T16:00:00-05:00", 5)).toBe("2026-12-14");
  });

  it("estados del premio, código enmascarado y plazo de la declaración", async () => {
    const ag = await sesion("agomez");
    const e = valor(await repo.detalleEntrega(ag, "RF-00149"));
    expect(e).toMatchObject({ estadoPremio: "pendiente_por_reclamar", prescribe: "2027-11-19" });
    expect(e.plazoDeclaracion).toMatchObject({ dias: 5, vence: "2026-12-10", vencida: false, rifaMarcada: false });
    const conf = (await repo.rifa("RF-00149"))?.resultado?.confirmado ?? "";
    expect(e.codigo).toMatchObject({ visible: codigoGanadorDe("RF-00149", conf), completo: true, vigenteHasta: "2027-11-19" });
    const cr = valor(await repo.detalleEntrega(await sesion("crios"), "RF-00149"));
    expect(cr.codigo?.completo).toBe(false);
    expect(cr.codigo?.visible).toMatch(/^••••-[A-Z0-9]{4}$/);
    expect(valor(await repo.detalleEntrega(ag, "RF-00144")).estadoPremio).toBe("entregado");
    expect(valor(await repo.detalleEntrega(ag, "RF-00139")).estadoPremio).toBeUndefined();
  });

  it("un premio sin reclamar al cumplir el plazo prescribe y queda en la bitácora", async () => {
    const r = repo.ctx.rifas.get("RF-00153");
    if (!r?.resultado) throw new Error("resultado");
    r.resultado.confirmado = "2025-11-28T09:35:00-05:00";
    const e = valor(await repo.detalleEntrega(await sesion("agomez"), "RF-00153"));
    expect(e).toMatchObject({ estadoPremio: "prescrito", prescribe: "2026-11-28" });
    expect(repo.ctx.bitacora.some((x) => x.accion === "Prescribió un premio" && x.rifa === "RF-00153")).toBe(true);
  });
});

describe("Coljuegos · A-05, A-07, A-10 y A-25", () => {
  it("A-05: el panel ve el registro del jugador con el documento en 4 dígitos y sin dirección", async () => {
    const d = valor(await repo.detalleCaso(await sesion("agomez"), "CS-0418"));
    const datos = d.participantes[0]?.datos;
    expect(datos).toMatchObject({ primerNombre: "Juan", segundoNombre: "Carlos", primerApellido: "Pineda", genero: "masculino", municipio: "Medellín", direccionRegistrada: true });
    expect(datos?.documento).toMatch(/^•••• \d{4}$/);
    expect(JSON.stringify(datos)).not.toMatch(/direccion"\s*:\s*"/);
    const f = valor(await repo.fichaFiscal(await sesion("fiscal.01"), "RF-00143"));
    expect(f.ganador?.datos?.documento).toBe("•••• 5530");
  });

  it("A-07: la alerta de ingreso bloqueado aparece en las alertas de A9", async () => {
    const enlace = repo.ctx.enlaces.alertaIngresoBloqueado!;
    expect(enlace({ usuario: "US-104871", canal: "app", motivo: "Códigos de ingreso fallidos", intentos: 3 })).toBe("CS-0429");
    const c = valor(await repo.colaReclamos(await sesion("agomez"), { pestana: "alertas" }));
    expect(c.filas.elementos.find((x) => x.id === "CS-0429")).toMatchObject({ clase: "ingreso_bloqueado", asunto: "Ingreso bloqueado" });
    const cerrada = valor(await repo.colaReclamos(await sesion("agomez"), { pestana: "alertas", segmento: "cerrados" }));
    expect(cerrada.filas.elementos.some((x) => x.id === "CS-0414" && x.clase === "ingreso_bloqueado")).toBe(true);
  });

  it("A-10: estados de los números con el vocabulario de la norma", async () => {
    const t = await sesion("fiscal.01");
    const rifas = valor(await repo.fiscalRifas(t, {})).filas.elementos;
    expect(rifas.find((x) => x.rifa.id === "RF-00142")?.numeros).toMatchObject({ vendido: 640, disponible: 360, no_vendido: 0, ganador: 0 });
    expect(valor(await repo.fichaFiscal(t, "RF-00144")).numeros).toMatchObject({ ganador: 1, vendido: 999, no_vendido: 0 });
    expect(valor(await repo.fichaFiscal(t, "RF-00153")).numeros).toMatchObject({ ganador: 1, vendido: 91, no_vendido: 8 });
  });

  it("A-25: eventos por usuario con código y filtro por el código de usuario", async () => {
    const t = await sesion("agomez");
    const b = valor(await repo.bitacoraTabla(t, { codigoUsuario: "US-104871", eventos: ["compra"], porPagina: 100 }));
    expect(b.filas.total).toBe(40);
    expect(b.filas.elementos.every((f) => f.evento?.codigo === "compra" && f.evento.usuario === "US-104871")).toBe(true);
    const reservas = valor(await repo.bitacoraTabla(t, { codigoUsuario: "US-100552", eventos: ["reserva"] }));
    expect(reservas.filas.elementos.map((f) => f.accion)).toContain("Reservó un boleto");
  });
});

describe("A12 · archivos de fiscalización", () => {
  const reportes: ReporteFiscal[] = ["rifas", "ventas", "resultados", "derechos", "bitacora", "sorteos", "sellos", "transmisiones"];
  it.each(reportes)("%s sale en PDF, Excel y CSV limpio", async (reporte) => {
    const t = await sesion("fiscal.01");
    const e = { reporte, desde: "2026-10-01", hasta: "2026-12-04" };
    expect(firma(valor(await repo.exportarFiscalizacion(t, { ...e, formato: "pdf" })).contenido, 4)).toBe("%PDF");
    expect(firma(valor(await repo.exportarFiscalizacion(t, { ...e, formato: "xlsx" })).contenido, 2)).toBe("PK");
    const csv = valor(await repo.exportarFiscalizacion(t, { ...e, formato: "csv" }));
    expect(String(csv.contenido).split("\r\n")[0]).toMatch(/^\ufeff[a-z0-9_]+(,[a-z0-9_]+)+$/);
    expect(csv.registros).toBeGreaterThan(0);
  });

  it("descarga los comprobantes que dibuja Clover y no inventa los de terceros ni los que no existen", async () => {
    const t = await sesion("fiscal.01");
    const acta = valor(await repo.descargarComprobante(t, "RF-00144", "acta_resultado"));
    expect([acta.nombre, firma(acta.contenido, 4)]).toEqual(["clover-acta-resultado-rf-00144.pdf", "%PDF"]);
    expect(repo.ctx.bitacora.at(-1)?.accion).toBe("Consultó un comprobante");
    expect(error(await repo.descargarComprobante(t, "RF-00144", "factura"))).toBe("no_encontrado");
    expect(error(await repo.descargarComprobante(t, "RF-00139", "acta_resultado"))).toBe("no_encontrado");
  });
});

describe("Coljuegos · exportar la bitácora de A12 con filtros (A-25)", () => {
  it("la autoridad exporta solo los eventos del código de usuario pedido", async () => {
    const t = await sesion("fiscal.01");
    const a = valor(await repo.exportarFiscalizacion(t, {
      reporte: "bitacora", formato: "csv", desde: "2026-12-01", hasta: "2026-12-04", filtrosBitacora: { codigoUsuario: "US-104871", eventos: ["compra"] },
    }));
    expect(a.registros).toBe(40);
  });
});

describe("Transparencia · TA3 cola de sellado", () => {
  it("una sola ancla: OpenTimestamps, sin ancla rápida", async () => {
    const t = await sesion("vortiz");
    const c = valor(await repo.colaSellado(t, {}));
    expect(c.ancla).toBe("opentimestamps");
    expect(c.filas.elementos.every((f) => f.ancla === "opentimestamps")).toBe(true);
    expect(c.resumen).toMatchObject({ hoySellados: 3412, enCamino: 1290, conFalla: 4, pestanas: { lotes: 38, falla: 1, sellados: null } });
    const d = valor(await repo.detalleLote(t, "L-0951"));
    expect(d.pasos.map((p) => p.texto).join(" ")).not.toMatch(/rápida|transacción/i);
    expect(d).toMatchObject({ estado: "esperando_bloque", boletosValidos: 412, calendarios: { respondieron: 4, total: 4 } });
  });

  it("reintentar pide sellado.reintentar y queda en la bitácora", async () => {
    expect(error(await repo.reintentarLote(await sesion("crios"), "L-0953"))).toBe("sin_permiso");
    expect(error(await repo.reintentarLote(await sesion("agomez"), "L-0953"))).toBe("sin_permiso");
    const t = await sesion("vortiz");
    const d = valor(await repo.detalleLote(t, "L-0953"));
    expect(d).toMatchObject({ estado: "falla", intentos: 3, maxIntentos: 6, proximo: "2026-12-04T11:00:00-05:00", acciones: { reintentar: true } });
    expect(d.boletosPorRifa.map((b) => b.numeros)).toEqual([[611, 612], [7, 52]]);
    const f = valor(await repo.reintentarLote(t, "L-0953"));
    expect(f).toMatchObject({ estado: "esperando_bloque", intentos: 4 });
    expect(repo.ctx.bitacora.at(-1)).toMatchObject({ accion: "Reintentó el sellado de un lote", actor: { tipo: "persona", clave: "vortiz" } });
    expect(error(await repo.reintentarLote(t, "L-0953"))).toBe("estado_invalido");
    expect(error(await repo.marcarLoteRevision(t, "L-0952", { codigo: "", detalle: "" }))).toBe("motivo_requerido");
    expect(valor(await repo.marcarLoteRevision(t, "L-0952", motivo("calendarios_caidos"))).enRevision).toBe(true);
  });
});

describe("Transparencia · TA4 autoridad, solo lectura", () => {
  it("la autoridad consulta sorteos, sellos y transmisiones, y exporta §15.2.11", async () => {
    const t = await sesion("fiscal.01");
    const s = valor(await repo.fiscalSorteos(t, {}));
    expect(s.filas.elementos.map((x) => x.rifa.id)).toEqual(expect.arrayContaining(["RF-00154", "RF-00155", "RF-00231", "RF-00232", "RF-00233", "RF-00234"]));
    expect(s.filas.elementos.find((x) => x.rifa.id === "RF-00231")).toMatchObject({ tipo: "aleatorio", resultado: "por_confirmar" });
    expect(valor(await repo.fiscalSorteos(t, { pestana: "reprogramados" })).filas.elementos.map((x) => x.numero)).toEqual(["86203"]);
    expect(valor(await repo.fiscalSorteos(t, { pestana: "loteria" })).filas.total).toBe(10);
    const d = valor(await repo.detalleSorteoFiscal(t, "RF-00155"));
    expect(d).toMatchObject({ numero: "04471", comprobacion: { coincide: true }, acta: { firmadaPor: ["agomez", "vortiz"] } });
    const sellos = valor(await repo.fiscalSellos(t, { busqueda: "RF-00142" }));
    expect(sellos.resumen).toMatchObject({ enCamino: 17 });
    const laura = valor(await repo.detalleSelloFiscal(t, "RF-00142", 427));
    expect(laura).toMatchObject({ estado: "confirmado", titular: "Laura R.", coincide: true, registro: { idBlockchain: "Bitcoin (OpenTimestamps)", registroAnchor: "L-0938", alturaBlock: 978416, estadoAnchor: "confirmado" } });
    expect(valor(await repo.detalleSelloFiscal(t, "RF-00142", 611)).estado).toBe("demorado");
    expect(valor(await repo.fiscalTransmisiones(t, {})).filas.total).toBe(2);
    expect(valor(await repo.detalleTransmision(t, "RF-00154")).fallas).toEqual({ cantidad: 1, segundos: 5 });
    const a = valor(await repo.exportarFiscalizacion(t, { reporte: "sellos", formato: "csv", desde: "2026-10-01", hasta: "2026-12-04" }));
    expect(a.contenido).toContain("altura_block");
    expect(a.contenido).toContain("ruta_ots");
    expect(repo.ctx.bitacora.at(-1)?.accion).toBe("Exportó un reporte");
  });

  it("la autoridad no escribe nada en sellado (solo_lectura) y el equipo no ve TA4", async () => {
    const t = await sesion("fiscal.01");
    expect(error(await repo.reintentarLote(t, "L-0953"))).toBe("solo_lectura");
    expect(error(await repo.marcarLoteRevision(t, "L-0953", motivo("calendarios_caidos")))).toBe("solo_lectura");
    expect(error(await repo.fiscalSellos(await sesion("agomez"), {}))).toBe("sin_permiso");
  });
});
