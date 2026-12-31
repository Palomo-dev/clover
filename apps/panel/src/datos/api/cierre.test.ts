/** Lo que el servidor agregó en el cierre del 25/12/2026: giros, cortes, sellos y retiros de video, plazos y nombres. */
import { beforeEach, describe, expect, it } from "vitest";
import { filaCaso } from "./casos";
import { comoFallo, ErrorApi } from "./cliente";
import { boletosDe } from "@/locales/dinero/a7/util";
import { fecha as formatoFecha } from "@/locales/formato";
import { detalleDesembolso, filaContracargo } from "./dinero";
import { crearRepositorioApi, type RepositorioApi } from "./index";
import { accionLegible, fechaDe } from "./mapeo";
import { giroDe, pedidoDe } from "./respaldos";

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
}
const T = "token-de-prueba";
const AHORA = "2026-12-25T10:00:00-05:00";
let llamadas: Llamada[];
let rutas: Map<string, () => { estado?: number; cuerpo: unknown }>;
let repo: RepositorioApi;

const con = (permisos: string[]) =>
  rutas.set("GET /usuarios/yo", () => ({
    cuerpo: { id: "u-1", codigo: "US-200001", nombres: "Camila", apellidos: "Ríos", nombre_publico: "Camila R.", roles: ["finanzas"], permisos, solo_lectura: false, usuario_panel: "crios" },
  }));
const errorDe = (codigo: string, mensaje: string, detalles = {}) => ({ estado: 409, cuerpo: { error: { codigo, mensaje, detalles } } });
const archivo = { nombre: "soporte.pdf", tipo: "application/pdf", bytes: new Uint8Array([1, 2, 3]) };

beforeEach(() => {
  llamadas = [];
  rutas = new Map();
  rutas.set("GET /entorno", () => ({ cuerpo: { entorno: "ensayo", es_ensayo: true, hora_servidor: AHORA } }));
  rutas.set("POST /archivos", () => ({ estado: 201, cuerpo: { referencia: "ARC-1" } }));
  repo = crearRepositorioApi("ensayo", {
    base: "http://api.prueba",
    tokenDeLaPeticion: async () => T,
    fetch: async (entrada, init) => {
      const url = new URL(String(entrada));
      const cuerpo = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body instanceof FormData ? Object.fromEntries([...init.body].filter(([, v]) => typeof v === "string")) : undefined;
      const l: Llamada = { metodo: init?.method ?? "GET", ruta: url.pathname, consulta: Object.fromEntries(url.searchParams), cuerpo };
      llamadas.push(l);
      const x = rutas.get(`${l.metodo} ${l.ruta}`)?.() ?? { estado: 404, cuerpo: { error: { codigo: "NO_ENCONTRADO", mensaje: "No encontramos lo que buscas.", detalles: {} } } };
      return new Response(JSON.stringify(x.cuerpo), { status: x.estado ?? 200, headers: { "Content-Type": "application/json" } });
    },
  });
});

describe("giro de derechos", () => {
  const giro = { valor: 840_000, fecha: "2026-12-24", referencia: "BR-1", soporte: archivo } as never;

  it("sube el soporte con su propósito y registra el giro; no lo aprueba", async () => {
    con(["finanzas.ver", "finanzas.pedir"]);
    rutas.set("POST /admin/finanzas/derechos/RF-00206/giro", () => ({ estado: 201, cuerpo: {} }));
    expect(await repo.registrarGiro(T, "RF-00206" as never, giro)).toMatchObject({ ok: true, mensaje: "Registraste el giro. Falta que otra persona lo apruebe." });
    const escritas = llamadas.filter((l) => l.metodo === "POST");
    expect(escritas.map((l) => l.ruta)).toEqual(["/archivos", "/admin/finanzas/derechos/RF-00206/giro"]);
    expect(escritas[0]?.cuerpo).toMatchObject({ proposito: "soporte_giro" });
    expect(escritas[1]?.cuerpo).toEqual({ valor: 840_000, fecha: "2026-12-24", referencia: "BR-1", soporte_ref: "ARC-1" });
  });

  it("el error dice en qué campo va", async () => {
    con(["finanzas.ver", "finanzas.pedir"]);
    rutas.set("POST /admin/finanzas/derechos/RF-00206/giro", () => errorDe("REFERENCIA_REPETIDA", "Esa referencia ya está en otro giro."));
    expect(await repo.registrarGiro(T, "RF-00206" as never, giro)).toMatchObject({ ok: false, campo: "referencia", mensaje: "Esa referencia ya está en otro giro." });
    rutas.set("POST /admin/finanzas/derechos/RF-00206/giro", () => errorDe("DATOS_INVALIDOS", "No coincide.", { campo: "valor" }));
    expect(await repo.registrarGiro(T, "RF-00206" as never, giro)).toMatchObject({ ok: false, campo: "valor" });
  });

  it("el libro trae el giro hecho o el que falta aprobar", async () => {
    con(["finanzas.ver"]);
    const base = { rifa: { codigo: "RF-1", nombre: "Moto", rifador: "Motos" }, estado: "girado", total_emitido: 100, pagado: 14, por_girar: 0 };
    rutas.set("GET /admin/finanzas/derechos", () => ({
      cuerpo: { items: [{ ...base, giro: { valor: 14, girado_en: "2026-12-24", referencia: "BR-1", soporte_ref: "ARC-1" } }, { ...base, giro: null, giro_pedido: { codigo: "DA-1", en: AHORA } }], total: 2 },
    }));
    const d = await repo.derechosFinanzas(T, { segmento: "girados" } as never);
    if (!d.ok) throw new Error(d.mensaje);
    expect(llamadas.at(-1)?.consulta).toMatchObject({ segmento: "girados" });
    const [hecho, pedido] = d.valor.filas.elementos;
    expect(hecho).toMatchObject({ giro: { valor: 14, fecha: "2026-12-24", referencia: "BR-1", soporte: "ARC-1" } });
    expect(hecho).not.toHaveProperty("giroPedido");
    expect(pedido).toMatchObject({ giroPedido: { codigo: "DA-1" } });
    expect(pedido).not.toHaveProperty("giro");
  });

  it("quien aprueba ve los datos del giro en el pedido", () => {
    const p = pedidoDe({ codigo: "DA-1", accion: "derechos.registrar_giro", objeto_id: "RF-00206", datos: { valor: 840_000, fecha: "2026-12-24", referencia: "BR-1", soporte_ref: "ARC-1" } });
    expect(p).toMatchObject({ giro: { valor: 840_000, fecha: "2026-12-24", referencia: "BR-1", soporte: "ARC-1" } });
    expect(p.cambio).toContain("BR-1");
    expect(giroDe(null)).toBeUndefined();
    expect(pedidoDe({ codigo: "DA-2", accion: "otra.cosa", datos: { fecha: "2026-12-24" } })).not.toHaveProperty("giro");
  });
});

describe("cortes leídos", () => {
  it("manda el rango y suma cada parte", async () => {
    con(["finanzas.ver"]);
    rutas.set("GET /admin/finanzas/cortes", () => ({
      cuerpo: { items: [{ fecha: "2026-12-25", corte_en: AHORA, leido_en: AHORA, leido_por: null, rifas: 3, cobros: { cantidad: 180, valor: 6_900_000 }, devoluciones: { cantidad: 0, valor: 0 }, contracargos: null, neto: 6_900_000 }], total: 1 },
    }));
    const c = await repo.cortesLeidos(T, { desde: "2026-12-20" as never, hasta: "2026-12-26" as never });
    if (!c.ok) throw new Error(c.mensaje);
    expect(llamadas.at(-1)?.consulta).toMatchObject({ desde: "2026-12-20", hasta: "2026-12-26" });
    expect(c.valor.elementos[0]).toMatchObject({ fecha: "2026-12-25", rifas: 3, cobros: { cantidad: 180, valor: 6_900_000 }, contracargos: { cantidad: 0, valor: 0 }, neto: 6_900_000 });
    expect(c.valor.elementos[0]).not.toHaveProperty("quien");
  });

  it("sin permiso no consulta; si el servidor falla, lo dice", async () => {
    con([]);
    expect(await repo.cortesLeidos(T)).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(llamadas.some((l) => l.ruta.endsWith("/cortes"))).toBe(false);
  });
});

describe("lo que está por revisar", () => {
  it("junta pagos sin confirmar, saldos de rifadores y órdenes que no salen", async () => {
    con(["finanzas.ver"]);
    rutas.set("GET /admin/finanzas/pagos-por-revisar", () => ({
      cuerpo: { items: [{ referencia: "CL-1", referencia_pasarela: null, valor: 80_000, rifa: "RF-00151", usuario: { alias: "lauram", nombre: "Laura M." }, desde: AHORA, motivo: { codigo: "sin_respuesta", texto: "La pasarela no contesta" } }], total: 1 },
    }));
    rutas.set("GET /admin/finanzas/deudas-rifadores", () => ({
      cuerpo: { items: [{ id: "MV-000009", rifador: { nombre: "Rifas del Norte" }, rifa: "RF-00150", concepto: "Devolución MV-000008 a compradores", valor: 80_000, saldo: 30_000, desde: AHORA }], total: 1 },
    }));
    rutas.set("GET /admin/finanzas/resumen", () => ({ cuerpo: { deudas_rifadores: { cantidad: 1, saldo: 30_000 }, ordenes_sin_salir: 2 } }));
    const x = await repo.porRevisarFinanzas(T);
    if (!x.ok) throw new Error(x.mensaje);
    expect(x.valor).toMatchObject({ saldoDeudas: 30_000, ordenesSinSalir: 2 });
    expect(x.valor.pagos.elementos[0]).toMatchObject({ usuario: "Laura M.", motivo: "La pasarela no contesta", valor: 80_000 });
    expect(x.valor.deudas.elementos[0]).toMatchObject({ rifador: "Rifas del Norte", saldo: 30_000, valor: 80_000 });
    expect(llamadas.find((l) => l.ruta.endsWith("/deudas-rifadores"))?.consulta).toMatchObject({ pendientes: "true" });
  });

  it("deja la nota de quien revisó un contracargo", async () => {
    con(["finanzas.ver", "finanzas.aprobar"]);
    rutas.set("POST /admin/finanzas/contracargos/MV-000010/revision", () => ({ cuerpo: {} }));
    expect(await repo.revisarContracargo(T, "MV-000010" as never, "Era el boleto 0427, según el banco.")).toMatchObject({ ok: true });
    expect(llamadas.at(-1)?.cuerpo).toEqual({ nota: "Era el boleto 0427, según el banco." });
  });
});

describe("contracargo de una compra con varios boletos", () => {
  const base = { id: "MV-000010", rifa: { codigo: "RF-00151", boletos: 1000 }, usuario: {}, valor: 240_000, estado: "por_responder" };
  it("los nombra todos, no el cero", () => {
    const f = filaContracargo({ ...base, boleto: null, boletos: [427, 431, 440], revision: "parcial_sin_numero" });
    expect(f).toMatchObject({ boleto: 427, boletos: [427, 431, 440], revision: "parcial_sin_numero" });
    expect(boletosDe({ ...f, rifa: { ...f.rifa, boletos: 1000 } })).toMatch(/427, .*431 y .*440$/);
    expect(boletosDe({ ...f, boletos: [1, 2, 3, 4], rifa: { ...f.rifa, boletos: 1000 } })).toMatch(/y 2 más$/);
  });
  it("con uno solo sigue igual", () => {
    expect(filaContracargo({ ...base, boleto: 427, boletos: [427], revision: null })).not.toHaveProperty("boletos");
  });
});

describe("errores junto a su campo", () => {
  it.each([
    ["EQUIVALENTE_VALE_MENOS", "valor_comercial"],
    ["EXPLICA_EL_EQUIVALENTE", "por_que"],
    ["COTIZACION_SUPERA_RESPALDO", "valor"],
    ["REVISION_FRENADA", "explicacion"],
    ["ACTO_REQUERIDO", "acto"],
  ])("%s va en %s", (codigo, campo) => {
    expect(comoFallo(new ErrorApi(422, "dato_invalido", "Mensaje del servidor.", codigo))).toMatchObject({ ok: false, campo, mensaje: "Mensaje del servidor." });
  });

  it("un error sin campo conocido no inventa uno", () => {
    expect(comoFallo(new ErrorApi(409, "estado_invalido", "No se puede.", "OTRO"))).not.toHaveProperty("campo");
  });

  it("la cotización de un equivalente manda su valor comercial y el porqué", async () => {
    con(["respaldos.ver", "respaldos.gestionar"]);
    rutas.set("PUT /admin/respaldos/casos/RC-1/cotizacion", () => errorDe("EXPLICA_EL_EQUIVALENTE", "Explica por qué."));
    const r = await repo.cotizarRespaldo(T, "RC-1", { proveedor: "Almacén", descripcion: "Nevera", valor: 2_000_000, mismoPremio: false, porQue: "Mismo tamaño.", valorComercial: 2_300_000, archivo } as never);
    expect(r).toMatchObject({ ok: false, campo: "por_que" });
    expect(llamadas.find((l) => l.metodo === "PUT")?.cuerpo).toMatchObject({ mismo_premio: false, por_que: "Mismo tamaño.", valor_comercial: 2_300_000, archivo_ref: "ARC-1" });
  });
});

describe("desembolso", () => {
  const pct = { comision: 8, derechos: 14 };
  const con = (liquidacion: Record<string, unknown>) => detalleDesembolso({ rifa: { codigo: "RF-1", nombre: "Moto" }, valor: 0, liquidacion } as never, pct).liquidacion;

  it("una Verificada por Clover no lleva derechos", () => {
    expect(con({ aplica_derechos: false, comision_causada: 72_000, comision_pagada: 0 })).toMatchObject({ aplicaDerechos: false, comision: 72_000 });
    expect(con({ aplica_derechos: true })).not.toHaveProperty("aplicaDerechos");
  });

  it("con lo pagado por adelantado, el desglose suma lo que se desembolsa", () => {
    const l = con({
      aplica_derechos: true, vendido: 6_000_000, pasarela: 174_000, neto: 8_906_000, contracargos_y_devoluciones: 0,
      derechos_pagados: 2_800_000, derechos_causados: 840_000, devolucion_derechos: 1_960_000,
      comision_pagada: 1_600_000, comision_causada: 480_000, devolucion_comision: 1_120_000,
    });
    expect(l).toMatchObject({ comision: 0, devolucionComision: 1_120_000, devolucionDerechos: 1_960_000, derechos: { valor: 2_800_000 } });
    expect(l.vendido - l.comision - l.pasarela - l.contracargosYDevoluciones + (l.devolucionComision ?? 0) + (l.devolucionDerechos ?? 0)).toBe(l.neto);
  });
});

describe("videos", () => {
  const video = (x: object) => ({ codigo: "VD-00001", rifa: { codigo: "RF-00151", nombre: "iPhone" }, rifador: { nombre: "Celulares" }, subido_en: AHORA, chequeos: [], historial: [], ...x });

  it("el sello es un chequeo y el estado de la rifa se lee sin guiones bajos", async () => {
    con(["videos.ver"]);
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "en_revision", chequeos: [{ clave: "sello", resultado: "cumple" }, { clave: "rifa_en_venta", resultado: "no_cumple", evidencia: "RF-00151 está en «ventas_cerradas»." }] }) }));
    const d = await repo.detalleVideo(T, "VD-00001" as never);
    expect(d?.chequeos.map((c) => c.codigo)).toEqual(["sello", "rifa_en_venta"]);
    expect(d?.chequeos[1]?.evidencia).toBe("RF-00151 está en «ventas cerradas».");
  });

  it("muestra lo que se dijo por segundos, con lo que hay que mirar marcado", async () => {
    con(["videos.ver"]);
    const dijo = {
      voz: { habla: true, claro_pb: 6240, se_entiende: false },
      transcripcion: "Compra hoy y ganas seguro",
      transcripcion_lineas: [
        { inicio: 0, trozos: [{ texto: "Hola, mi gente.", hallazgo: null }] },
        { inicio: 3, trozos: [{ texto: "Compra hoy y ", hallazgo: null }, { texto: "ganas seguro", hallazgo: "promesa" }] },
      ],
      letreros: [{ inicio: 2, fin: 5, texto: "300 123 45 67", hallazgo: "contacto" }],
    };
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "en_revision", ...dijo }) }));
    const d = await repo.detalleVideo(T, "VD-00001" as never);
    expect(d?.transcripcion).toEqual([
      { inicio: 0, trozos: [{ texto: "Hola, mi gente." }] },
      { inicio: 3, trozos: [{ texto: "Compra hoy y " }, { texto: "ganas seguro", hallazgo: true }], etiqueta: "promesa_ganar" },
    ]);
    expect(d?.textoEnPantalla).toEqual([{ inicio: 2, fin: 5, texto: "300 123 45 67", etiqueta: "contacto_fuera" }]);
    expect(d?.transcripcionIncompleta).toBe(62);
    expect(d?.sinVoz).toBeUndefined();
  });

  it("los rechazos anteriores salen con su fecha", async () => {
    con(["videos.ver"]);
    const rifador = { nombre: "Celulares", rechazos_recientes: [{ codigo: "VD-00007", fecha: "05/12/2026", motivos: ["promesas_ganar"] }] };
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "en_revision", rifador }) }));
    const d = await repo.detalleVideo(T, "VD-00001" as never);
    expect(d?.rifador.rechazados90).toMatchObject([{ id: "VD-00007", motivo: "promesas_ganar" }]);
    expect(formatoFecha(d?.rifador.rechazados90[0]?.cuando ?? "")).toBe("05/12/2026");
  });

  it("dice cuándo no habla nadie", async () => {
    con(["videos.ver"]);
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "en_revision", voz: { habla: false, claro_pb: null, se_entiende: true } }) }));
    const d = await repo.detalleVideo(T, "VD-00001" as never);
    expect(d?.sinVoz).toBe(true);
    expect(d?.transcripcionIncompleta).toBeUndefined();
  });

  it("no se aprueba mientras se prepara", async () => {
    con(["videos.ver"]);
    for (const [preparacion, espera] of [["pendiente", "en_preparacion"], ["fallida", "no_preparado"], ["lista", undefined], ["ninguna", undefined]]) {
      rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "en_revision", preparacion }) }));
      expect((await repo.detalleVideo(T, "VD-00001" as never))?.aprobarBloqueado).toBe(espera);
    }
  });

  it("un video retirado dice por qué, cuándo y quién", async () => {
    con(["videos.ver"]);
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "retirado", retiro: { motivo: "Cerraron las ventas.", en: AHORA, por: null, automatico: true } }) }));
    expect((await repo.detalleVideo(T, "VD-00001" as never))?.retiro).toBeDefined();
    rutas.set("GET /admin/videos/VD-00001", () => ({ cuerpo: video({ estado: "publicado", retiro: null }) }));
    expect(await repo.detalleVideo(T, "VD-00001" as never)).not.toHaveProperty("retiro");
  });

  it("solo filtra por los chequeos que el servidor conoce", async () => {
    con(["videos.ver"]);
    const vacia = { items: [], total: 0, pagina: 1, por_pagina: 20, paginas: 0 };
    rutas.set("GET /admin/videos", () => ({ cuerpo: vacia }));
    await repo.colaVideos(T, { pestana: "todos", chequeo: "sello" } as never);
    expect(llamadas.filter((l) => l.ruta === "/admin/videos").at(-1)?.consulta).toMatchObject({ chequeo: "sello" });
    await repo.colaVideos(T, { pestana: "todos", chequeo: "adultos" } as never);
    expect(llamadas.filter((l) => l.ruta === "/admin/videos").at(-1)?.consulta).toMatchObject({ chequeo: "solo_adultos" });
    await repo.colaVideos(T, { pestana: "todos", chequeo: "inventado" } as never);
    expect(llamadas.filter((l) => l.ruta === "/admin/videos").at(-1)?.consulta).not.toHaveProperty("chequeo");
  });
});

describe("calidad del asistente", () => {
  it("las respuestas salen sin asteriscos y la frase dudosa sigue marcada", async () => {
    con(["asistente.ver"]);
    rutas.set("GET /admin/asistente/casos/AS-1", () => ({
      cuerpo: {
        codigo: "AS-1", estado: "por_revisar", usuario: { codigo: "US-200009", nombre: "Laura" }, recibido_en: AHORA, historial: [],
        conversacion: [
          { id: "m-1", rol: "usuario", creado_en: AHORA, texto: "¿Es 2 * 3 * 4?" },
          { id: "m-2", rol: "asistente", creado_en: AHORA, texto: "Tienes **24 horas** para\n**pagar tu boleto**.", en_revision: true },
        ],
        original: "Tienes **24 horas** para\n**pagar tu boleto**.",
        que_paso: { hallazgos: [{ numero: 1, fragmento: "Tienes **24 horas**" }] },
        borrador: { texto: "Tienes **48 horas**." },
      },
    }));
    const d = await repo.detalleAsistente(T, "AS-1" as never);
    expect(d?.hilo.mensajes.map((m) => m.fragmentos[0]?.texto)).toEqual(["¿Es 2 * 3 * 4?", "Tienes 24 horas para\npagar tu boleto."]);
    expect(d?.original.trozos).toEqual([{ texto: "Tienes 24 horas", marca: 1 }, { texto: " para\npagar tu boleto." }]);
    expect(d?.quePaso.hallazgos[0]?.texto).toBe("Tienes 24 horas");
    expect(d?.borradorCorregido.texto).toBe("Tienes 48 horas.");
  });
});

describe("plazos y nombres", () => {
  it("un caso trae la meta del equipo y lo que espera la persona, cada una aparte", () => {
    const c = filaCaso({ codigo: "CS-1", asunto: "x", vence_en: "2026-12-29T19:06:00-05:00", respuesta_antes_de: "2027-01-19T19:06:00-05:00" }, false);
    expect(c.vence).toContain("2026-12-29");
    expect(c.respuestaAntes).toContain("2027-01-19");
    expect(filaCaso({ codigo: "CS-2", asunto: "x" }, false)).not.toHaveProperty("respuestaAntes");
  });

  it("una expulsión por aprobar trae su vencimiento y la suspensión preventiva", async () => {
    con(["sanciones.ver", "sanciones.expulsar"]);
    const usuario = { codigo: "US-1", nombre: "juanca88", estado: { tipo: "suspension_preventiva", hasta: "2026-12-26T10:00:00-05:00" } };
    rutas.set("GET /admin/sanciones/SN-00002", () => ({
      cuerpo: {
        usuario, sancion: { codigo: "SN-00002", tipo: "expulsion", estado: "por_aprobar", desde: AHORA, motivo: { codigo: "estafa" } }, vence_en: "2026-12-26T10:00:00-05:00",
        doble_aprobacion: { codigo: "DA-1", accion: "sancion.expulsar", aprobacion_1: { quien: { clave: "smejia" }, cuando: AHORA }, motivo: { codigo: "estafa", detalle: "x" }, puedes_aprobar: true }, antecedentes: [], historial: [],
      },
    }));
    const d = await repo.detalleSancion(T, "SN-00002" as never);
    expect(d).toMatchObject({ clase: "doble_aprobacion", usuario: { estado: "suspendido" } });
    expect((d as { vence: string }).vence).toContain("2026-12-26");
    expect((d as { usuario: { preventivaDesde?: string } }).usuario.preventivaDesde).toContain("2026-12-25");
  });

  it("una fecha sin hora no se corre de día", () => {
    expect(fechaDe("2026-12-24")).toBe("2026-12-24");
    expect(fechaDe("2026-12-25T02:00:00+00:00")).toBe("2026-12-24");
  });

  it("los hechos nuevos se leen en español", () => {
    for (const a of ["derechos.giro_registrado", "sorteo.confirmacion_pedida", "sancion.expulsion_pedida", "transparencia.reprogramacion_registrada", "transparencia.sorteo_armado"])
      expect(accionLegible(a), a).not.toMatch(/[:_]/);
  });
});
