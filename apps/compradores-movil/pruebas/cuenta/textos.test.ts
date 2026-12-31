/** Reglas puras de regalos, gustos, enlaces e idiomas. Son las mismas de la web. */
import { ErrorDatos, type AvisoBandeja, type PorQueVideo, type Regalo } from "@clover/datos-compradores";
import { readFileSync } from "node:fs";
import { COMUNES } from "@/idiomas/comunes";
import { EN } from "@/idiomas/en";
import { PT } from "@/idiomas/pt";
import { crearTraductor } from "@/idiomas/traductor";
import { rutaDeAviso, rutaDeEnlace, rutaDeWeb } from "@/pantallas/cuenta/rutas";
import { conArticulo, destinoTapado, dondeMirar, enFrase, juntarPedidos, llamado, mensajeError, motivosNoLlego, nombreCorto, opcionesNoInteresa, resumenDatos, tituloMio } from "@/pantallas/cuenta/textos";

jest.mock("expo-router", () => ({ router: {} }));

const regalo = (x: Partial<Regalo>): Regalo => ({ id: "RG-1", que: "1 bono de $ 100.000", tipo: "bono", valor: 100_000, eligeEn: "2026-12-01T18:00:00-05:00", rifador: "Motos del Valle S.A.S.", ...x }) as Regalo;
const video = (x: Partial<PorQueVideo>): PorQueVideo => ({ videoId: "v", razones: [], regla: "", motivos: ["categoria", "precio", "repetido", "rifador", "video"], puedeAjustar: true, ...x });

describe("regalos", () => {
  it("dice el regalo en singular y al rifador sin su sigla", () => {
    expect([enFrase("1 bono de $ 100.000"), tituloMio("1 casco integral"), nombreCorto("Motos del Valle S.A.S.")]).toEqual(["bono de $ 100.000", "Casco integral", "Motos del Valle"]);
  });

  it("pide lo que toca en cada etapa", () => {
    const r = regalo({ mio: { que: "1 bono de $ 100.000", datosHasta: "2026-12-08T18:00:00-05:00" } as Regalo["mio"] });
    expect(llamado(r, "falta").titulo).toBe("Deja tus datos antes del 08/12/2026");
    expect(llamado(r, "llego")).toEqual({ etiqueta: "Falta que confirmes", titulo: "¿Ya te llegó tu bono de $ 100.000?" });
    expect(llamado(r, "persona").etiqueta).toBe("Con Clover");
  });

  it("manda a revisar donde de verdad llega y nunca muestra el dato completo", () => {
    const nequi = regalo({ tipo: "dinero", mio: { datos: { medio: "nequi", numero: "3005553333" } } as Regalo["mio"] });
    expect(dondeMirar(nequi)).toBe("Mira tu Nequi antes de responder.");
    expect(destinoTapado(nequi.mio)).toBe("*** 3333");
    expect(destinoTapado({ datos: { correo: "laura@ejemplo.com" } } as Regalo["mio"])).toBe("lau***@ejemplo.com");
    expect(motivosNoLlego(regalo({ tipo: "producto" }))[0]?.texto).toBe("No me ha llegado");
    expect(motivosNoLlego(nequi)[0]).toMatchObject({ texto: "No veo la plata", apoyo: "Revisé Nequi y no aparece" });
  });

  it("el resumen de los datos sale según el tipo", () => {
    expect(resumenDatos(regalo({}), { correo: "a@b.co" })[0]).toEqual({ rotulo: "Correo", valor: "a@b.co" });
    expect(resumenDatos(regalo({ tipo: "dinero" }), { medio: "cuenta", banco: "Banco Uno", tipoCuenta: "ahorros", numero: "12345678", titular: "Laura" }).map((x) => x.rotulo)).toEqual(["Lo recibes en", "Número", "Tipo de cuenta", "A nombre de", "Documento", "Valor"]);
  });

  it("muestra lo que explica el servidor, salvo cuando es la conexión", () => {
    expect(mensajeError(new ErrorDatos("conflicto" as ErrorDatos["codigo"], "Ya confirmaste este regalo."), "Intenta de nuevo.")).toBe("Ya confirmaste este regalo.");
    expect(mensajeError(new ErrorDatos("sin_conexion", "fetch failed"), "Intenta de nuevo.")).toBe("Intenta de nuevo.");
    expect(mensajeError(new Error("x"), "Intenta de nuevo.")).toBe("Intenta de nuevo.");
  });
});

describe("¿Qué no te gustó?", () => {
  it("pone el artículo a cada categoría", () => {
    expect(["Carros", "Motos", "Tecnología", "Hogar", "El apartamento", "Herramientas"].map(conArticulo)).toEqual(["Los carros", "Las motos", "La tecnología", "El hogar", "El apartamento", "Las herramientas"]);
  });

  it("solo ofrece los motivos que el servidor atiende", () => {
    expect(opcionesNoInteresa(video({ categoria: "las motos" })).map((o) => o.texto)).toEqual(["No me interesan las motos", "Está muy caro para mí", "Ya lo vi muchas veces", "No quiero ver a este rifador", "Solo este video"]);
    expect(opcionesNoInteresa(video({ motivos: ["categoria", "video"] })).map((o) => o.clave)).toEqual(["categoria", "video"]);
  });

  it("en un combo pregunta por categoría y junta los premios en un solo pedido", () => {
    const combo = video({
      motivos: ["categoria", "varios_premios", "precio"],
      premios: [
        { id: "p1", categoria: "Vivienda" },
        { id: "p2", categoria: "Carros" },
        { id: "p3", categoria: "Carros" },
      ] as PorQueVideo["premios"],
    });
    const opciones = opcionesNoInteresa(combo);
    expect(opciones.map((o) => o.texto)).toEqual(["La vivienda", "Los carros", "Las rifas con varios premios", "El precio del boleto"]);
    expect(juntarPedidos(opciones)).toEqual([{ motivo: "categoria", premios: ["p1", "p2", "p3"] }, { motivo: "varios_premios" }, { motivo: "precio" }]);
  });
});

describe("enlaces", () => {
  it.each([
    ["https://goclover.app/g/M3D4L", "/g/M3D4L"],
    ["clover://g/M3D4L", "/g/M3D4L"],
    ["https://www.goclover.app/perfil/regalos/RG-00142-02", "/regalos/RG-00142-02"],
    ["/perfil/regalos/RG-00142-02/prueba", "/regalos/RG-00142-02/prueba"],
    ["https://goclover.app/avisos", "/avisos"],
    ["https://goclover.app/v/CLV-1", "/verificar/CLV-1"],
    ["/mensajes?ver=solicitudes", "/solicitudes"],
    ["/mensajes/c-dani-rz", "/conversacion/c-dani-rz"],
    ["/rifas/moto-yamaha-mt03/resultado", "/rifa/moto-yamaha-mt03/resultado"],
    ["https://goclover.app/rifas/RF-00142/en-vivo", "/rifa/RF-00142/en-vivo"],
    ["/rifas/moto-yamaha-mt03/en-vivo", "/rifa/moto-yamaha-mt03/en-vivo"],
    ["/boleto/b-0318", "/boleto/b-0318"],
    ["/perfil/cuenta/reclamos", "/reclamo"],
    ["/perfil/cuenta/reclamos/REC-2026-0031", "/reclamo/REC-2026-0031"],
    ["/perfil/cuenta/reclamo", "/reclamo/nuevo"],
  ])("%s abre %s", (enlace, ruta) => expect(rutaDeEnlace(enlace)).toBe(ruta));

  it("no convierte en ruta propia la dirección de otro sitio", () => {
    expect(rutaDeEnlace("https://goclover.app.otro.com/g/M3D4L")).toBe("https://goclover.app.otro.com/g/M3D4L");
    expect(rutaDeWeb("/algo-que-no-existe")).toBeNull();
    expect(rutaDeWeb("/g/%E0%A4%A")).toBeNull();
  });

  it("un aviso se abre por su pantalla y sus datos; sin destino conocido, a ninguna parte", () => {
    const enlace = (pantalla: string, ruta: string, datos: Record<string, string> = {}) => ({ pantalla, ruta, datos }) as unknown as NonNullable<AvisoBandeja["enlace"]>;
    expect(rutaDeAviso(enlace("grupo_solicitudes", "/mensajes/g1", { conversacion: "g1" }))).toBe("/grupo/g1/miembros");
    expect(rutaDeAviso(enlace("solicitudes", "/mensajes"))).toBe("/solicitudes");
    expect(rutaDeAviso(enlace("nueva", "/nueva"))).toBeNull();
    expect(rutaDeAviso(null)).toBeNull();
  });
});

describe("idiomas", () => {
  const huecos = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();
  const en = crearTraductor("en", { ...COMUNES.en, ...EN });
  const pt = crearTraductor("pt", { ...COMUNES.pt, ...PT });

  it.each([
    ["las de la web", EN, PT],
    ["las de la app", COMUNES.en, COMUNES.pt],
  ])("inglés y portugués tienen las mismas frases, con los mismos huecos: %s", (_, ingles, portugues) => {
    expect(Object.keys(portugues).sort()).toEqual(Object.keys(ingles).sort());
    for (const es of Object.keys(ingles)) expect([es, huecos(ingles[es] ?? ""), huecos(portugues[es] ?? "")]).toEqual([es, huecos(es), huecos(es)]);
  });

  it("la plata, las fechas y las horas salen como se escriben allá", () => {
    expect(en("$ 80.000")).toBe("COP\u00a080,000");
    expect(en("Las ventas cierran el 14/01/2027 a las 23:00.")).toBe("Sales close on Jan 14, 2027 at 11:00 PM.");
    expect(en("Motos del Valle S.A.S. · Lotería de Medellín")).toBe("Motos del Valle S.A.S. · Medellín Lottery");
    expect(pt("342 disponibles")).toBe("342 disponíveis");
  });

  it("lo que escribió otra persona no se traduce a medias", () => {
    const pregunta = "¿El casco viene de regalo o hay que pagarlo?";
    expect([en(pregunta), pt(pregunta)]).toEqual([pregunta, pregunta]);
  });

  it("lo que se pide traducir en estas pantallas está en el diccionario", () => {
    const faltan: string[] = [];
    for (const archivo of ["src/pantallas/f1/C1Rifas.tsx", "src/pantallas/f1/C2Ficha.tsx", "src/pantallas/cuenta/region.tsx", "src/pantallas/cuenta/Bienvenida.tsx", "src/pantallas/cuenta/IdiomaPais.tsx", "src/pantallas/cuenta/Pais.tsx"])
      for (const [, frase = ""] of readFileSync(archivo, "utf8").matchAll(/\bt\("((?:[^"\\]|\\.)*)"\)/g)) if (en(frase) === frase || !(frase in { ...COMUNES.pt, ...PT })) faltan.push(`${archivo}: ${frase}`);
    expect(faltan).toEqual([]);
  });
});
