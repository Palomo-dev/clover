import { crearRepositorioEjemplo, tamanoDe, explicarGanador, REGLAS } from "@clover/datos-rifadores";
import { ENLACES, ESCENA } from "@/flujos/f6/complementos";
import {
  cierreDeVentas,
  desglosarLiquidacion,
  detalleCierre,
  faltantesActa,
  formatearCuenta,
  leerNumeroBuscado,
  mensajeCompartir,
  mimeDe,
  nivelesMapa,
  nombreParcial,
  partirPremioMayor,
  reglaCorta,
  resumenFaltantes,
  rutaDeRifa,
  segundosEntre,
  textoCierre,
  textoCuentan,
  textoDiasHabiles,
  textoPlazoReclamo,
  tramosDe,
  validarPropuesta,
} from "@/flujos/f6/logica";
import { RECORRIDO_F6 } from "@/flujos/f6/recorrido";

// La máquina de revisión corre varias suites a la vez: más margen que los 5 s por defecto.
jest.setTimeout(60_000);

describe("flujo 6 · lógica", () => {
  it("abre cada rifa de Mis rifas en la pantalla de su estado", () => {
    expect(rutaDeRifa("RF-1", "En revisión")).toBe("/rifa/RF-1/revision");
    expect(rutaDeRifa("RF-1", "En venta")).toBe("/rifa/RF-1/panel");
    expect(rutaDeRifa("RF-1", "Ventas cerradas")).toBe("/rifa/RF-1/sorteo?variante=cerradas");
    expect(rutaDeRifa("RF-1", "Sorteada")).toBe("/rifa/RF-1/sorteo");
    expect(rutaDeRifa("RF-1", "Premio entregado")).toBe("/rifa/RF-1/entrega");
    expect(rutaDeRifa("RF-1", "Liquidada")).toBe("/rifa/RF-1/liquidacion");
  });

  it("cuenta hacia el cierre de ventas (el que da la rifa) y el sorteo", async () => {
    const repo = crearRepositorioEjemplo();
    const [rifa, reglas] = await Promise.all([repo.obtenerRifa("RF-00142"), repo.obtenerReglas()]);
    const cierre = cierreDeVentas(rifa, reglas);
    expect(cierre?.instante).toBe("2027-01-14T23:00:00-05:00");
    expect(formatearCuenta(segundosEntre(ESCENA.hoy, cierre!.instante))).toBe("45 días 13:19:00");
    expect(formatearCuenta(segundosEntre(ESCENA.sinVentas, cierre!.instante))).toBe("54 días 13:19:00");
    expect(formatearCuenta(segundosEntre(ESCENA.cierre, "2027-01-15T23:00:00-05:00"))).toBe("02:48:00");
  });

  it("A-01 · el cierre se lee de la rifa; solo la regla vieja calcula por horas", () => {
    const rifa = { fechaSorteo: "2027-01-15", horaSorteo: "23:00", cierreVentas: "2027-01-14T23:00:00-05:00" };
    const nueva = { ...REGLAS, cierreVentas: { regla: "dia_habil_anterior" as const, origen: "ley" as const } };
    const c = cierreDeVentas(rifa, nueva)!;
    expect(textoCierre(c)).toBe("Las ventas cierran el día hábil anterior al sorteo: el 14/01/2027 a las 23:00. Después ya no se puede comprar.");
    expect(textoCierre(c)).not.toMatch(/horas antes/);
    // Sin fecha de la API y con la regla nueva, la app no la inventa.
    expect(cierreDeVentas({ ...rifa, cierreVentas: undefined }, nueva)).toBeNull();
    // Del resultado, si la rifa no la trae.
    expect(cierreDeVentas({ ...rifa, cierreVentas: undefined }, nueva, { cierreVentas: "2027-01-14T23:00:00-05:00" })?.fecha).toBe("2027-01-14");
    // API vieja: «horas_antes» sí calcula con las horas de las reglas.
    const vieja = { ...REGLAS, cierreVentas: { regla: "horas_antes" as const, origen: "supuesto" as const }, horasCierreAntesDelSorteo: 3 };
    const v = cierreDeVentas({ ...rifa, cierreVentas: undefined }, vieja)!;
    expect(v.instante).toBe("2027-01-15T20:00:00-05:00");
    expect(textoCierre(v)).toBe("Las ventas cierran el 15/01/2027 a las 20:00, tres horas antes del sorteo. Después ya no se puede comprar.");
  });

  it("A-02 y A-19 · plazos leídos de las reglas", () => {
    expect(textoPlazoReclamo(REGLAS.plazoReclamoPremio)).toEqual({ texto: "12 meses", origen: "ley" });
    expect(textoPlazoReclamo({ dias: 365, origen: "ley" })?.texto).toBe("365 días");
    expect(textoPlazoReclamo(undefined)).toBeNull();
    expect(textoDiasHabiles(REGLAS.plazoDeclaracionDiasHabiles)).toBe("5 días hábiles");
    expect(textoDiasHabiles(undefined)).toBeNull();
  });

  it("A-13 · el selector pide los tipos de LIMITES_ARCHIVO", () => {
    expect(mimeDe("declaracion_jurada")).toEqual(["application/pdf"]);
    expect(mimeDe("acta_entrega")).toEqual(["application/pdf"]);
    expect(mimeDe("foto_entrega")).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });

  it("parte el mapa en niveles de bloques según el tamaño de la rifa", () => {
    expect(nivelesMapa(100)).toEqual([10]);
    expect(nivelesMapa(1000)).toEqual([100]);
    expect(nivelesMapa(10_000)).toEqual([1000, 100]);
    expect(nivelesMapa(100_000)).toEqual([10_000, 1000, 100]);
  });

  it("valida el buscador del mapa con las cifras del tamaño", () => {
    expect(leerNumeroBuscado("0427", 1000, 4)).toEqual({ numero: 427 });
    expect(leerNumeroBuscado("1500", 1000, 4)).toEqual({ error: "Escribe un número entre 0000 y 0999." });
    expect(leerNumeroBuscado("35427", 100_000, 5)).toEqual({ numero: 35427 });
    expect(leerNumeroBuscado("abc", 100_000, 5)).toEqual({ error: "Escribe un número entre 00000 y 99999." });
  });

  it("marca las cifras que cuentan del premio mayor", () => {
    const mil = tamanoDe(1000, REGLAS.tamanos);
    const p = partirPremioMayor("5427", undefined, mil);
    expect(p).toMatchObject({ gris: "5", cuentan: "427" });
    expect(textoCuentan(mil, p.cuentan)).toBe("Cuentan las últimas tres cifras: 427");
    const grande = tamanoDe(100_000, REGLAS.tamanos);
    const g = partirPremioMayor("5427", "123", grande);
    expect(g.ganador).toBe("35427");
    expect(g.serie).toEqual({ gris: "12", cuentan: "3" });
    expect(explicarGanador({ numero: "5427", serie: "123" }, grande)).toContain("35427");
    expect(reglaCorta(mil)).toBe("Ganan las últimas tres cifras del premio mayor.");
    expect(nombreParcial("Laura Restrepo")).toBe("Laura R.");
  });

  it("junta los números seguidos en la vista de lista", () => {
    expect(tramosDe([401, 402, 404], 4)).toBe("0401 a 0402, 0404");
    expect(tramosDe([], 4)).toBe("");
  });

  it("dice el cierre en una fila, con la regla que traiga la rifa", () => {
    expect(detalleCierre({ instante: "2027-01-14T23:00:00-05:00", fecha: "2027-01-14", hora: "23:00", regla: "dia_habil_anterior" })).toBe("14/01/2027 · 23:00, el día hábil anterior al sorteo. Después ya no se puede comprar.");
  });

  it("«Verificada por Clover»: la comisión se descuenta y no hay derechos, adelanto ni póliza", async () => {
    const repo = crearRepositorioEjemplo();
    const [rifa, reglas, l] = await Promise.all([repo.obtenerRifa("RF-00142"), repo.obtenerReglas(), repo.obtenerLiquidacion("RF-00142")]);
    const d = desglosarLiquidacion(l!, rifa, reglas.porcentajes);
    expect(d.cuadra).toBe(true);
    expect(d.total.valor).toBe("$\u00a064.152.000");
    expect(d.poliza.valor).toBe(0);
    expect(d.grupos.map((g) => g.titulo)).not.toContain("Derechos de explotación");
  });

  it("desglosa la liquidación con las cifras del cierre real", async () => {
    const repo = crearRepositorioEjemplo({ cincoGarantias: true });
    const [rifa, reglas, l] = await Promise.all([repo.obtenerRifa("RF-00142"), repo.obtenerReglas(), repo.obtenerLiquidacion("RF-00142")]);
    expect(l).not.toBeNull();
    const d = desglosarLiquidacion(l!, rifa, reglas.porcentajes);
    expect(d.cuadra).toBe(true);
    expect(d.total.valor).toBe("$\u00a071.672.000");
    expect(d.total.formula).toBe("$\u00a072.000.000 −\u00a0$\u00a02.088.000 +\u00a0$\u00a01.120.000 +\u00a0$\u00a0640.000");
    expect(d.grupos[0]!.filas.map((f) => [f.formula, f.valor])).toEqual([
      ["900 × $\u00a080.000", "$\u00a072.000.000"],
      ["2,9 % de lo vendido", "−\u00a0$\u00a02.088.000"],
    ]);
    expect(d.grupos[1]!.filas.map((f) => f.valor)).toEqual(["$\u00a011.200.000", "$\u00a010.080.000", "+\u00a0$\u00a01.120.000"]);
    expect(d.grupos[2]!.filas.map((f) => f.valor)).toEqual(["$\u00a06.400.000", "$\u00a05.760.000", "+\u00a0$\u00a0640.000"]);
    expect(d.resultado.map((f) => f.valor)).toEqual(["$\u00a071.672.000", "−\u00a0$\u00a018.240.000", "$\u00a053.432.000", "−\u00a0$\u00a032.000.000", "$\u00a021.432.000"]);
    expect(d.resultado[1]!.formula).toBe("Derechos $\u00a011.200.000 + comisión $\u00a06.400.000 + póliza $\u00a0640.000");
    expect(d.poliza.porcentaje).toBe("2 %");
    expect(d.grupos).toHaveLength(3);
    // Lo que se ve con cada grupo cerrado suma el desembolso.
    expect(d.grupos.map((g) => g.neto)).toEqual(["$\u00a069.912.000", "+\u00a0$\u00a01.120.000", "+\u00a0$\u00a0640.000"]);
  });

  it("A-21 · con gastos de administración y timbre, el desglose suma esas líneas", async () => {
    const repo = crearRepositorioEjemplo({ cincoGarantias: true });
    const [rifa, l] = await Promise.all([repo.obtenerRifa("RF-00142"), repo.obtenerLiquidacion("RF-00142")]);
    const p = { ...REGLAS.porcentajes, gastosAdministracion: { valor: 1, origen: "ley" as const }, timbre: { valor: 1, origen: "ley" as const, umbral: 6000 * 49_799 } };
    // Lo que daría la API: adelanto + 1 % de $ 11.200.000 y la devolución de los gastos (112.000 − 100.800).
    const conGastos = { ...l!, adelanto: l!.adelanto + 112_000, desembolso: l!.desembolso + 11_200 };
    const d = desglosarLiquidacion(conGastos, rifa, p);
    expect(d.cuadra).toBe(true);
    expect(d.grupos.map((g) => [g.titulo, g.origen])).toEqual([
      ["Ventas", undefined],
      ["Derechos de explotación", "ley"],
      ["Comisión de Clover", "supuesto"],
      ["Gastos de administración", "ley"],
      ["Impuesto de timbre", "ley"],
    ]);
    expect(d.grupos[3]!.filas.map((f) => [f.formula, f.valor])).toEqual([
      ["1 % de $\u00a011.200.000 de derechos", "$\u00a0112.000"],
      ["1 % de $\u00a010.080.000 de derechos", "$\u00a0100.800"],
      [undefined, "+\u00a0$\u00a011.200"],
    ]);
    expect(d.grupos[4]!.filas[0]!.formula).toBe("No aplica: los derechos no pasan de $\u00a0298.794.000");
    expect(d.total.formula).toBe("$\u00a072.000.000 −\u00a0$\u00a02.088.000 +\u00a0$\u00a01.120.000 +\u00a0$\u00a0640.000 +\u00a0$\u00a011.200");
    expect(d.total.valor).toBe("$\u00a071.683.200");
    expect(d.resultado[1]!.formula).toBe("Derechos $\u00a011.200.000 + comisión $\u00a06.400.000 + gastos de administración $\u00a0112.000 + póliza $\u00a0640.000");
  });

  it("valida la propuesta de entrega con los textos del diseño", () => {
    const bien = { fecha: "22/01/2027", hora: "10:00", lugar: "Sede Motos del Valle · Calle 0 # 0-00, Cali", quien: "Andrés Gómez", telefono: "602 000 0000" };
    expect(validarPropuesta(bien, "2027-01-18", "2027-02-14")).toEqual({});
    expect(validarPropuesta({ ...bien, fecha: "10/01/2027" }, "2027-01-18", "2027-02-14").fecha).toBe("Elige una fecha a partir de hoy.");
    expect(validarPropuesta({ ...bien, fecha: "20/02/2027" }, "2027-01-18", "2027-02-14").fecha).toBe("La fecha debe ser antes del 14/02/2027.");
    expect(validarPropuesta({ ...bien, lugar: "Cali" }, "2027-01-18", "2027-02-14").lugar).toBe("Escribe la dirección completa, con ciudad.");
    expect(validarPropuesta({ ...bien, quien: "" }, "2027-01-18", "2027-02-14").quien).toBe("Escribe quién va a entregar el premio.");
    expect(validarPropuesta({ ...bien, telefono: "123" }, "2027-01-18", "2027-02-14").telefono).toBe("Escribe un teléfono de 10 cifras.");
  });

  it("cuenta lo que le falta al acta", () => {
    const f = faltantesActa({ fotoPremio: true, tarjeta: true, firmaEntrega: true, firmaRecibe: false, declaracion: false });
    expect(f).toEqual(["firmaRecibe", "declaracion"]);
    expect(resumenFaltantes(f.length)).toBe("Te faltan 2 datos para registrar la entrega.");
  });

  it("arma el mensaje para compartir exacto", () => {
    expect(
      mensajeCompartir({
        rifador: "Motos del Valle S.A.S.",
        premio: "Moto Yamaha MT-03 2027",
        boletos: 1000,
        precio: 80_000,
        fechaSorteo: "2027-01-15",
        horaSorteo: "23:00",
        loteria: "Lotería de Medellín",
        autorizacion: "Res. 0000 de 2026",
        enlace: ENLACES["RF-00142"]!,
      }),
    ).toBe(
      "En Motos del Valle rifamos una Moto Yamaha MT-03 2027. 1.000 boletos a $\u00a080.000. Sorteo el 15/01/2027 a las 23:00 con la Lotería de Medellín. Rifa autorizada: Res. 0000 de 2026. Compra tu boleto aquí: clover.co/r/mdv-mt03-2027 · Juega con responsabilidad · +18 · Aplican condiciones",
    );
  });

  it("el recorrido cubre cada mesa de R14 a R18", () => {
    const codigos = RECORRIDO_F6.map((r) => r.codigo);
    for (const c of ["R14a", "R14i", "R15a", "R15g", "R16a", "R16h", "R17a", "R17e", "R18a", "R18d"]) expect(codigos).toContain(c);
    expect(RECORRIDO_F6.every((r) => r.ruta.startsWith("/"))).toBe(true);
  });
});
