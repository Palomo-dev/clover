/** Lo que se decide sin pantalla en la segunda parte de la app: regalos, mensajes, avisos, idioma y asistente. */
import { MINIMO_SUGERIDO, type AvisoRecibido, type DetalleRegalo, type FichaComprador, type GanadorRegalo, type Mensaje } from "@clover/datos-rifadores";
import { ahoraBogota, horaBogota } from "@/datos/reloj";
import { partesDeMensaje, sinMarcas } from "@/flujos/f7/ocultos";
import { traductorDe } from "@/idiomas";
import { partirMoneda } from "@/idiomas/CifraPlata";
import { minimoSugerido, pasoDe, preguntaPorMinimo, textoMinimo } from "@/pantallas/asistente/escena";
import { grupoDeAviso, haceCuanto, rutaDeAviso, rutaDeWeb } from "@/pantallas/avisos/rutas";
import { claveDe, diaDe, juntar, lineaDe, numerosDe, relacion, teToca, yaOculto, type Linea } from "@/pantallas/mensajes/logica";
import { bloqueDe, enLista, falta, filaDe, pasosDe, separarRondas, textoCanal, tituloRegalo, vistaDe } from "@/pantallas/regalos/logica";
import { pasosDe as pasosDeRifa } from "@/flujos/f5/pasos";

jest.mock("expo-router", () => ({ router: {} }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const AHORA = "2026-12-26T10:00:00-05:00";
const persona = (alias: string, c: Partial<GanadorRegalo> = {}): GanadorRegalo => ({
  id: alias, alias, puesto: 1, suplente: false, estado: "por_entregar", elegido: "2026-12-25T18:00:00-05:00", avisos: 0, pruebas: [], puede: { verDatos: true, subirPrueba: true, responder: false }, ...c,
});
const regalo = (c: Partial<DetalleRegalo> = {}): DetalleRegalo => ({
  codigo: "RG-1", nombre: "2 bonos", tipo: "bono", que: "2 bonos de $ 100.000", valor: 100_000, cantidad: 2, total: 200_000, estado: "elegido" as DetalleRegalo["estado"], estadoTexto: "Por entregar",
  elegirEn: "2026-12-25T18:00:00-05:00", participan: 40, conPrueba: true, puede: { cambiarFecha: false, elegirAhora: false, cancelar: false }, ganadores: [], ...c,
});

describe("regalos", () => {
  it("nombra el regalo según lo que se entrega", () => {
    expect(tituloRegalo("bono", 2, 100_000, "")).toMatch(/^2 bonos de \$.100\.000$/);
    expect(tituloRegalo("bono", 1, 0, "")).toBe("1 bono de compra");
    expect(tituloRegalo("producto", 1, 0, "casco integral")).toBe("Casco integral");
    expect(tituloRegalo("producto", 3, 0, "casco integral")).toBe("3 × casco integral");
  });
  it("cuenta lo que falta y arma listas de alias", () => {
    expect(falta("2026-12-28T18:00:00-05:00", AHORA)).toBe("2 días 8 horas");
    expect(falta("2026-12-26T10:00:20-05:00", AHORA)).toBe("Menos de 1 minuto");
    expect(falta("2026-12-26T09:00:00-05:00", AHORA)).toBe("Menos de 1 minuto");
    expect([enLista(["a"]), enLista(["a", "b"]), enLista(["a", "b", "c"]), enLista(["a", "b", "c", "d"])]).toEqual(["a", "a y b", "a, b y c", "a, b y 2 más"]);
  });
  it("lo atrasado manda sobre lo demás, y quien dejó vencer el plazo ya no cuenta", () => {
    expect(vistaDe(regalo())).toBe("eligiendo");
    expect(vistaDe(regalo({ ganadores: [persona("diana.s")] }))).toBe("ganadores");
    expect(vistaDe(regalo({ ganadores: [persona("diana.s", { estado: "enviado" }), persona("pao.v")] }))).toBe("espera");
    expect(vistaDe(regalo({ ganadores: [persona("diana.s", { estado: "en_revision" }), persona("pao.v", { estado: "atrasado" })] }))).toBe("vencido");
    expect(vistaDe(regalo({ ganadores: [persona("diana.s", { estado: "por_datos", avisos: 3 })] }))).toBe("sin-datos");
    expect(bloqueDe(regalo({ ganadores: [persona("juan", { estado: "vencido" }), persona("diana.s")] })).titulo).toBe("Salió diana.s");
  });
  it("distingue «no le llegó» de una prueba que no coincide", () => {
    const sin = persona("pao.v", { estado: "en_revision" });
    expect(filaDe(sin, AHORA)).toMatchObject({ estado: "En revisión", accion: "subir-otra" });
    expect(filaDe({ ...sin, reclamo: { cuando: AHORA } as GanadorRegalo["reclamo"] }, AHORA)).toMatchObject({ estado: "No le llegó", apoyo: "Avisó hoy, 10:00" });
  });
  it("los pasos avanzan con el estado y lo cancelado no tiene paso actual", () => {
    const estados = (r: DetalleRegalo) => pasosDe(r).map((p) => p.estado);
    expect(estados(regalo({ estado: "programado" }))).toEqual(["hecho", "actual", "pendiente", "pendiente", "pendiente"]);
    expect(estados(regalo({ estado: "cumplido", ganadores: [persona("a", { estado: "cumplido" })] }))).toEqual(Array(5).fill("hecho"));
    expect(estados(regalo({ estado: "cancelado" }))).not.toContain("actual");
  });
  it("la novedad del canal dice alias, nunca nombres completos, y el próximo va aparte", () => {
    expect(textoCanal(regalo({ ganadores: [persona("diana.s"), persona("pao.v")] }))).toMatch(/^diana\.s y pao\.v ya recibieron su bono de \$.100\.000\./);
    const [proximo, siguen, anteriores] = separarRondas([regalo({ codigo: "A", estado: "cumplido" }), regalo({ codigo: "B", estado: "programado", elegirEn: "2027-01-02T10:00:00-05:00" }), regalo({ codigo: "C", estado: "programado", elegirEn: "2027-01-01T10:00:00-05:00" })]);
    expect([proximo?.codigo, siguen.map((r) => r.codigo), anteriores.map((r) => r.codigo)]).toEqual(["C", ["B"], ["A"]]);
  });
});

const mensaje = (c: Partial<Mensaje>): Mensaje => ({ id: "1", conversacionId: "CV-1", autor: "comprador", texto: "Hola", instante: AHORA, ...c }) as Mensaje;

describe("mensajes", () => {
  it("las marcas del servidor salen como dato oculto y no entre corchetes", () => {
    expect(sinMarcas("Escríbeme al [teléfono oculto] o a [correo oculto]")).toBe("Escríbeme al Teléfono oculto o a Correo oculto");
    const partes = partesDeMensaje("Paga en [enlace de pago oculto]");
    expect(partes[1]).toEqual({ tipo: "oculto", aviso: "enlace-pago" });
    expect(yaOculto(partes, "enlace-pago", "laura.r")).toBe("Ocultamos el enlace. laura.r no lo ve.");
    expect(yaOculto(partesDeMensaje("A [correo oculto]"), "telefono", "laura.r")).toBe("Ocultamos el correo. laura.r no lo ve.");
  });
  it("en un grupo se dice quién habla; en un chat no", () => {
    expect(lineaDe(mensaje({ alias: "diana.s" }), true).autor).toBe("diana.s");
    expect(lineaDe(mensaje({ texto: "andres.m: ¿Cuándo es?" }), true)).toMatchObject({ autor: "andres.m", partes: [{ tipo: "texto", texto: "¿Cuándo es?" }] });
    expect(lineaDe(mensaje({ alias: "diana.s" })).autor).toBeUndefined();
  });
  it("lo que va saliendo no se repite cuando ya llegó al servidor", () => {
    const l = (id: string, estado?: Linea["estado"]): Linea => ({ id, tipo: "propia", partes: [], instante: AHORA, ...(estado ? { estado } : {}) });
    expect(juntar([l("1"), l("2")], [{ ...l("2", "enviado"), fotoLocal: "blob:x" }, l("tmp", "enviando")]).map((x) => [x.id, x.estado, x.fotoLocal])).toEqual([["1", undefined, undefined], ["2", "enviado", "blob:x"], ["tmp", "enviando", undefined]]);
  });
  it("la burbuja es la misma desde que sale hasta que el servidor la devuelve, aunque el aviso llegue antes que la respuesta", () => {
    const sale: Linea = { id: "local-1", tipo: "propia", partes: [], instante: AHORA, estado: "enviando" };
    const guardada: Linea = { id: "m-2", idCliente: "local-1", tipo: "propia", partes: [], instante: AHORA };
    for (const locales of [[sale], [{ ...sale, id: "m-2", idCliente: "local-1", estado: "enviado" as const }]]) {
      expect(juntar([], locales).map(claveDe)).toEqual(["local-1"]);
      const juntas = juntar([guardada], locales);
      expect(juntas.map((x) => [x.id, claveDe(x), x.estado])).toEqual([["m-2", "local-1", "enviado"]]);
    }
  });
  it("días, números y relación con quien compró", () => {
    expect([diaDe("2026-12-26", "2026-12-26"), diaDe("2026-12-31", "2027-01-01"), diaDe("2026-11-30", "2026-12-26")]).toEqual(["Hoy", "Ayer", "30/11/2026"]);
    expect(numerosDe([423, 424, 425], 4)).toBe("0423 al 0425");
    expect(numerosDe([427, 428, 491], 4)).toBe("0427, 0428 y 0491");
    expect(numerosDe([])).toBe("");
    expect(numerosDe(Array.from({ length: 20 }, (_, i) => i * 3), 4, 1500)).toMatch(/0033 y 1\.488 más$/);
    const ficha = { compras: [{ rifaId: "RF-1", boletos: 1 }] } as unknown as FichaComprador;
    expect([relacion(ficha, "RF-1"), relacion(ficha, "RF-2"), relacion(null)]).toEqual(["Compró 1 boleto", "Compró en 1 rifa tuya", undefined]);
  });
  it("sabe cuándo el asistente le pasó la pregunta a quien rifa", () => {
    expect(teToca(lineaDe(mensaje({ autor: "automatica", texto: "Le pasé tu pregunta a Motos del Valle." })))).toBe(true);
    expect(teToca(lineaDe(mensaje({ autor: "automatica", texto: "Cuesta $ 80.000." })))).toBe(false);
  });
});

describe("avisos", () => {
  it("lleva las rutas de la web a pantallas de la app y no sale de ella", () => {
    expect(rutaDeWeb("/rifas/RF-00142/regalos/RG-1?x=1")).toBe("/rifa/RF-00142/regalos/RG-1");
    expect(rutaDeWeb("/rifas/RF-00142/otra")).toBe("/rifa/RF-00142/panel");
    expect(rutaDeWeb("/mensajes/CV-000001")).toBe("/mensajes/CV-000001");
    expect(rutaDeWeb("/historial?seccion=documentos")).toBe("/cuenta/historial?segmento=documentos");
    expect(rutaDeWeb("/historial")).toBe("/cuenta/historial");
    for (const mala of ["https://otro.example/x", "//otro.example", "/\\otro.example", "/%E0%A4%A", "/nada"]) expect(rutaDeWeb(mala)).toBeNull();
  });
  it("un caso de Soporte abre el caso", () => {
    const a = { enlace: { pantalla: "reclamo", ruta: "/ayuda", datos: { reclamo: "SP-0002" } } } as unknown as AvisoRecibido;
    expect(rutaDeAviso(a)).toBe("/cuenta/historial?vista=caso&caso=SP-0002");
    expect(rutaDeAviso({} as AvisoRecibido)).toBeNull();
  });
  it("agrupa por el día de Bogotá, también cerca de la medianoche", () => {
    const ahora = Date.parse("2026-12-26T00:30:00-05:00");
    expect(grupoDeAviso("2026-12-26T00:10:00-05:00", ahora)).toBe("hoy");
    expect(grupoDeAviso("2026-12-25T23:50:00-05:00", ahora)).toBe("ayer");
    expect(haceCuanto("2026-12-26T00:10:00-05:00", ahora)).toBe("hace 20 min");
    expect(ahoraBogota(ahora)).toBe("2026-12-26T00:30:00-05:00");
    expect(horaBogota(ahora)).toBe("00:30");
  });
});

describe("idioma", () => {
  it("traduce frases con datos y pasa plata, fechas y horas al formato de cada idioma", () => {
    const [en, pt] = [traductorDe("en"), traductorDe("pt")];
    expect(en("Mis rifas")).toBe("My raffles");
    expect(pt("Mis rifas")).toBe("Minhas rifas");
    expect(en("640 de 1.000 vendidos")).toMatch(/640 of 1,000/);
    expect(en("$ 51.200.000").replace(/\s/g, " ")).toBe("COP 51,200,000");
    expect(pt("$ 51.200.000").replace(/\s/g, " ")).toBe("COP 51.200.000");
    expect(en("Ver los 6")).toBe("See all 6");
  });
  it("lo que falta por traducir sale en español, no en blanco", () => {
    expect(traductorDe("en")("Una frase que nadie tradujo")).toBe("Una frase que nadie tradujo");
    expect(traductorDe("es")("Mis rifas")).toBe("Mis rifas");
  });
  it("separa la moneda del número grande", () => {
    expect(partirMoneda("COP\u00A051,200,000")).toEqual({ moneda: "COP", numero: "51,200,000" });
    expect(partirMoneda("$ 51.200.000")).toBeNull();
  });
});

describe("asistente", () => {
  const topes = { topeBoletos: 100, topePesos: 100_000 };
  it("reconoce la compra mínima sin confundirla con el valor mínimo del premio", () => {
    expect(preguntaPorMinimo("¿Me conviene poner un mínimo de compra?")).toBe(true);
    expect(preguntaPorMinimo("¿Cuál es el valor mínimo del premio?")).toBe(false);
    expect(preguntaPorMinimo("¿Qué me falta?")).toBe(false);
  });
  it("nunca propone un mínimo que pase del tope", () => {
    expect(minimoSugerido(1_000, topes)).toBe(MINIMO_SUGERIDO);
    for (const precio of [1_000, 15_000, 30_000, 50_000, 80_000]) expect(minimoSugerido(precio, topes) * precio).toBeLessThanOrEqual(topes.topePesos);
    expect(minimoSugerido(80_000, topes)).toBe(0);
    expect(textoMinimo(80_000, topes)).toMatch(/no se puede/);
    expect(textoMinimo(undefined, topes)).toMatch(/Depende del precio/);
  });
  it("el paso que falta lleva a su pantalla, haya o no póliza", () => {
    const con = { pasos: pasosDeRifa({ combo: false, sinPago: false }) };
    expect(pasoDe(con, "evidencias")).toMatchObject({ ruta: "/crear-rifa/evidencias", nombre: expect.stringMatching(/^Paso \d · Evidencias$/) });
    expect(pasoDe(con, "premio").nombre).toMatch(/^Paso 1 · /);
  });
});
