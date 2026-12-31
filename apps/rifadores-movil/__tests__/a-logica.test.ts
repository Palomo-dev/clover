/** Lógica de la segunda tanda (persona A): pasos, inicio, sorteo, pagos, plazos, firma, respaldo y sesión. */
import { ErrorRepositorio, crearRepositorioEjemplo, type EntregaPremio, type Liquidacion, type Respaldo, type ResultadoSorteo, type Rifa } from "@clover/datos-rifadores";
import { campoServidor, codigoServidor, mensajeServidor } from "@/datos/errores";
import { nombreSaludo, pasosDeRifas, textoCupo } from "@/flujos/f4/inicio";
import { olvidarPreferencias } from "@/datos/preferencias";
import { avanceDeBorrador, pasosDe, recordarPaso } from "@/flujos/f5/pasos";
import { plazosPorDia, quedan } from "@/flujos/f6/entregaCombo";
import { faseSorteo, pasosReporte, plazoParaReclamar } from "@/flujos/f6/faseSorteo";
import { codificarPng, firmaSirve, pintarFirma } from "@/flujos/f6/firmaPng";
import { garantiasDe } from "@/flujos/f6/garantias";
import { urlDe } from "@/flujos/f6/logica";
import { pasosCombo, pasosDelPago, type LiquidacionCombo } from "@/flujos/f6/pago";
import { sinCorte } from "@/flujos/f6/partes";
import { pendienteDe, revisarPoliza } from "@/flujos/respaldo/logica";

jest.mock("expo-router", () => ({ router: {}, useFocusEffect: () => undefined, useIsFocused: () => true }));

describe("lo que respondió el servidor", () => {
  it("dice su mensaje y su campo; sin respuesta, nada", () => {
    const e = new ErrorRepositorio("invalido", "El código no coincide. Te quedan 4 intentos.", "CODIGO_INVALIDO", { campo: "codigo" });
    expect([mensajeServidor(e), codigoServidor(e), campoServidor(e)]).toEqual(["El código no coincide. Te quedan 4 intentos.", "CODIGO_INVALIDO", "codigo"]);
    expect(mensajeServidor(new ErrorRepositorio("red", "Failed to fetch"))).toBeNull();
    expect(mensajeServidor(new Error("algo interno"))).toBeNull();
    expect(codigoServidor(null)).toBe("");
  });
});

describe("crear rifa · en qué paso va", () => {
  it("una rifa sencilla sin pago son 6 pasos y termina en «Revisa y envía»", () => {
    const p = pasosDe({ combo: false, sinPago: true });
    expect(p).toHaveLength(6);
    expect(p.at(-1)?.nombre).toBe("Revisa y envía");
    expect(p.map((x) => x.clave)).not.toContain("garantia");
  });
  it("con combo o con pago hay un paso más, el de la garantía", () => {
    expect(pasosDe({ combo: true, sinPago: true })).toHaveLength(7);
    expect(pasosDe({ combo: false, sinPago: false }).at(-1)?.nombre).toBe("Revisa y paga");
  });
  it("el borrador vuelve a donde iba", () => {
    const base = { nivelGarantias: "verificada" as const };
    expect(avanceDeBorrador({ ...base, paso: 1 })).toEqual({ numero: 1, total: 6, ruta: "/crear-rifa/premio" });
    // El servidor guarda «dónde se vende» y «sorteo» con el mismo número.
    expect(avanceDeBorrador({ ...base, paso: 3 }).ruta).toBe("/crear-rifa/donde");
    expect(avanceDeBorrador({ ...base, paso: 3, lugar: { tipo: "pais", codigos: [] } }).ruta).toBe("/crear-rifa/sorteo");
    expect(avanceDeBorrador({ ...base, paso: 5 }).ruta).toBe("/crear-rifa/resumen");
    expect(avanceDeBorrador({ ...base, paso: 99 }).numero).toBe(6);
  });
  it("vuelve al paso en el que se salió, sin pasar de lo que está hecho", () => {
    const b = { id: "RF-1", nivelGarantias: "verificada" as const, paso: 3 };
    recordarPaso("RF-1", "numeros");
    expect(avanceDeBorrador(b)).toEqual({ numero: 2, total: 6, ruta: "/crear-rifa/numeros" });
    expect(avanceDeBorrador({ ...b, id: "RF-2" }).ruta).toBe("/crear-rifa/donde");
    recordarPaso("RF-1", "resumen");
    expect(avanceDeBorrador(b).ruta).toBe("/crear-rifa/donde");
    olvidarPreferencias();
  });
});

describe("inicio · tu siguiente paso", () => {
  const rifa = (id: string, estado: Rifa["estado"]) => ({ id, estado, titulo: id });
  it("cada rifa pide lo suyo; con el acta en revisión no pide nada", () => {
    const pasos = pasosDeRifas(
      [rifa("A", "Con observaciones"), rifa("B", "Aprobada"), rifa("C", "Sorteada"), rifa("D", "Sorteada"), rifa("E", "Sorteada"), rifa("F", "En revisión")],
      new Map([["C", "corregir"], ["D", "nada"]] as const),
    );
    expect(pasos.map((p) => [p.rifa.id, p.titulo])).toEqual([
      ["A", "Corrige tu rifa"],
      ["B", "Publica tu rifa"],
      ["C", "Corrige el acta"],
      ["E", "Coordina la entrega"],
    ]);
  });
  it("saluda por el nombre a una persona y por el negocio a una empresa", () => {
    expect(nombreSaludo({ nombre: "Marcela Ruiz Prueba", tipoPersona: "natural" })).toBe("Marcela");
    expect(nombreSaludo({ nombre: "Motos del Valle S.A.S.", tipoPersona: "juridica" })).toBe("Motos del Valle");
  });
  it("dice cuántas rifas quedan en el mes", () => {
    expect(textoCupo(1, 2, "enero").titulo).toBe("Te queda 1 rifa en enero");
    expect(textoCupo(2, 2, "enero", "2027-02-01").detalle).toBe("Podrás crear otra desde el 01/02/2027.");
  });
});

describe("sorteo", () => {
  const rifa = { estado: "Ventas cerradas" as const, fechaSorteo: "2027-01-29", horaSorteo: "23:00" };
  const a = (h: string) => Date.parse(`2027-01-29T${h}:00-05:00`);
  it("la fase sale del estado, la hora y el resultado", () => {
    expect(faseSorteo({ ...rifa, estado: "En venta" }, null, a("23:30"))).toBe("abiertas");
    expect(faseSorteo(rifa, null, a("22:59"))).toBe("cerradas");
    expect(faseSorteo(rifa, null, a("23:00"))).toBe("esperando");
    const r = (x: object) => x as ResultadoSorteo;
    expect(faseSorteo(rifa, r({ vendido: false }), 0)).toBe("sin-vender");
    expect(faseSorteo(rifa, r({ vendido: true }), 0)).toBe("resultado");
    expect(faseSorteo(rifa, r({ vendido: true, ganadorEntrega: { verificacionIdentidad: "verificada" } }), 0)).toBe("verificado");
    expect(faseSorteo(rifa, r({ vendido: true, ganadorEntrega: { verificacionIdentidad: "rechazada" } }), 0)).toBe("rechazada");
  });
  it("con la API la lista solo se dice sellada si lo está", () => {
    const base = { vendidos: 13, sinVender: 987, ejemplo: false };
    expect(pasosReporte({ ...base, sello: { sellados: 5, vendidos: 13 } })[2]).toMatchObject({ titulo: "Estamos sellando la lista", texto: "5 de 13 boletos", estado: "actual" });
    expect(pasosReporte({ ...base, sello: { sellados: 13, vendidos: 13 } })[2]).toMatchObject({ titulo: "Se selló la lista", estado: "hecho" });
    expect(pasosReporte({ ...base, sello: null })[3]?.estado).toBe("pendiente");
  });
  it("el plazo para reclamar sale de las reglas, también en un 29 de febrero", () => {
    expect(plazoParaReclamar({ fechaSorteo: "2027-01-15" }, { plazoReclamoPremio: { meses: 12, origen: "ley" } })).toBe("Tiene hasta el 15/01/2028 para reclamar el premio.");
    expect(plazoParaReclamar({ fechaSorteo: "2028-02-29" }, { plazoReclamoPremio: { meses: 12, origen: "ley" } })).toContain("28/02/2029");
    expect(plazoParaReclamar({ fechaSorteo: "2027-01-15" }, {})).toBeNull();
  });
});

describe("entrega de un combo", () => {
  const premio = (nombre: string, estado: EntregaPremio["estado"], vence: string) => ({ id: nombre, orden: 1, nombre, tipo: nombre.startsWith("Moto") ? "vehiculo" : "articulo", categoria: nombre.startsWith("Moto") ? "Motos" : "Celulares", valor: 1, estado, estadoTexto: "", vence }) as EntregaPremio;
  it("cuenta desde hoy lo que queda", () => {
    expect(quedan("2027-01-31", "2027-03-02")).toBe("quedan 30 días");
    expect(quedan("2027-03-01", "2027-03-02")).toBe("queda 1 día");
    expect(quedan("2027-03-02", "2027-03-02T23:59:00-05:00")).toBe("vence hoy");
    expect(quedan("2027-03-03", "2027-03-02")).toBe("venció");
  });
  it("lo que ya tiene acta no corre contra ningún plazo", () => {
    const l = plazosPorDia([premio("Celular Samsung", "validada", "2027-03-02"), premio("Moto Yamaha", "por_coordinar", "2027-03-02")], "2027-01-31");
    expect(l).toEqual([{ titulo: "Moto: quedan 30 días", detalle: "Hasta el 02/03/2027" }]);
  });
});

describe("el pago", () => {
  const l = { linea: [{ estado: "Entrega registrada", fecha: "2027-01-31" }], textoDobleAprobacion: "Los desembolsos mayores que $ 20.000.000 los aprueban dos personas de Clover." } as unknown as Liquidacion;
  const reglas = { umbralDobleAprobacion: 20_000_000, pagoDiasHabiles: 3 };
  it("la regla de las dos personas solo se dice cuando aplica", () => {
    const uno = pasosDelPago({ ...l, dobleAprobacion: false }, "revision", reglas);
    expect(uno[1]?.texto).toBe("La revisa una persona de Clover");
    expect(uno.at(-1)?.texto).toBe("Llega en máximo 3 días hábiles");
    expect(pasosDelPago({ ...l, dobleAprobacion: true }, "revision", reglas)[1]?.texto).toMatch(/dos personas/);
  });
  it("si el banco la devuelve, el paso lo dice y el último queda pendiente", () => {
    const p = pasosDelPago({ ...l, dobleAprobacion: false, cuentaTerminaEn: "8901" } as Liquidacion, "devuelto", reglas);
    expect(p.map((x) => x.estado)).toEqual(["hecho", "hecho", "hecho", "observacion", "pendiente"]);
    expect(p[3]?.texto).toBe("La cuenta terminada en 8901 no la recibió.");
  });
  it("el combo promete el mismo plazo de las reglas", () => {
    const c = { ...l, dobleAprobacion: false, combo: { total: 2, entregados: 2 } } as unknown as LiquidacionCombo;
    expect(pasosCombo(c, "revision", 20_000_000, 3).at(-1)?.texto).toBe("En máximo 3 días hábiles");
    expect(pasosCombo(c, "revision", 20_000_000).at(-1)?.texto).toBe("Al día hábil siguiente");
  });
});

describe("garantías del panel", () => {
  it("los derechos son los que dice el servidor, y solo en rifas autorizadas", async () => {
    const [rifa, rifador, reglas] = await (async () => {
      const r = crearRepositorioEjemplo({ cincoGarantias: true });
      return Promise.all([r.obtenerRifa("RF-00142"), r.obtenerRifador(), r.obtenerReglas()]);
    })();
    const derechos = (x: Rifa) => garantiasDe(x, rifador, reglas).find((f) => f.nombre === "Derechos pagados")?.detalle;
    expect(derechos({ ...rifa, derechosPagados: 560_000, comprobanteDerechos: "Comprobante N.º 000123" })).toBe("$\u00a0560.000 · N.º 000123");
    expect(derechos({ ...rifa, autorizacion: undefined })).toBeUndefined();
  });
});

describe("la firma", () => {
  const trazo = "M10 20 L40 60 L80 10 L120 70";
  it("un toque no es una firma", () => {
    expect(firmaSirve(["M10 10"])).toBe(false);
    expect(firmaSirve(["M10 10 L20 12"])).toBe(false);
    expect(firmaSirve([trazo])).toBe(true);
  });
  it("sale en un PNG con tinta sobre blanco", () => {
    const hoja = pintarFirma({ trazos: [trazo] });
    expect(hoja.grises).toHaveLength(hoja.ancho * hoja.alto);
    expect(hoja.grises.reduce((m, x) => Math.min(m, x), 255)).toBe(0);
    expect(hoja.grises[0]).toBe(255);
    const png = codificarPng(hoja);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.length).toBeLessThan(400_000);
    const vista = new DataView(png.buffer, png.byteOffset);
    expect([vista.getUint32(16), vista.getUint32(20)]).toEqual([hoja.ancho, hoja.alto]);
  });
});

describe("respaldo", () => {
  const r = (x: object) => ({ topeSuperado: false, ...x }) as Respaldo;
  it("dice qué falta para publicar", () => {
    expect(pendienteDe(r({}))).toBe("firma");
    expect(pendienteDe(r({ cumple: "compromiso" }))).toBeNull();
    expect(pendienteDe(r({ topeSuperado: true }))).toBe("tope");
    expect(pendienteDe(r({ poliza: { estado: "En revisión" } }))).toBe("poliza");
    expect(pendienteDe(r({ poliza: { estado: "Rechazada" } }))).toBe("firma");
  });
  it("la póliza debe cubrir el premio y durar lo necesario", () => {
    const f = { aseguradora: "Aseguradora", numero: "1", valor: "1000000", vigencia: "01/02/2027" };
    const e = revisarPoliza(f, "lista", 3_200_000, "2027-05-29");
    expect(e.valor).toBe("Cubre $\u00a01.000.000. Debe cubrir al menos $\u00a03.200.000.");
    expect(e.vigencia).toBe("Debe estar vigente al menos hasta el 29/05/2027.");
    expect(revisarPoliza({ ...f, valor: "3200000", vigencia: "30/05/2027" }, "lista", 3_200_000, "2027-05-29")).toEqual({});
  });
});

describe("textos que no se parten y enlaces", () => {
  it("el código de la rifa y la cifra van enteros; un enlace no cambia", () => {
    expect(sinCorte("Rifa RF-00208 por $ 5")).toBe("Rifa RF\u201100208 por $\u00a05");
    expect(sinCorte("goclover.app/v/RF-00208")).toBe("goclover.app/v/RF-00208");
  });
  it("el enlace sale con un solo https", () => {
    expect(urlDe("goclover.app/r/x")).toBe("https://goclover.app/r/x");
    expect(urlDe("https://goclover.app/r/x")).toBe("https://goclover.app/r/x");
  });
});
