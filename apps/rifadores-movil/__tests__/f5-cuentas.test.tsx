import { fireEvent, render, screen } from "@testing-library/react-native";
import { REGLAS, crearRepositorioEjemplo, formatearPesos } from "@clover/datos-rifadores";
import { ayudaCantidad, ayudaPrecio, cuentasR8, filasPagoR12, precioMaximo } from "@/flujos/f5/cuentas";
import { CuentasR8Vista, HojaCalculo } from "@/flujos/f5/Simulador";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const moto = { boletos: 1000, precio: 80_000, valorPremio: 32_000_000, reglas: REGLAS };

describe("R8 · cuentas del simulador", () => {
  it("adelanto y escenarios de la rifa de la moto", () => {
    const c = cuentasR8(moto);
    expect(c.cumple).toBe(true);
    expect(c.justo).toBe(false);
    expect(c.totalEmitido).toBe("$\u00a080.000.000");
    expect(c.premioMinimo).toBe("$\u00a024.000.000");
    expect(c.adelanto).toBe("$\u00a018.240.000");
    expect(c.filasAdelanto.map((f) => f.valor)).toEqual(["$\u00a011.200.000", "$\u00a06.400.000", "$\u00a0640.000"]);
    expect(c.todo.teQuedan).toBe("$\u00a059.440.000");
    expect(c.todo.ganancia).toBe("$\u00a027.440.000");
    expect(c.parcial.titulo).toBe("Si vendes el 60 %");
    expect(c.parcial.base).toBe("600 boletos · $\u00a048.000.000");
    expect(c.parcial.teQuedan).toBe("$\u00a035.408.000");
    expect(c.parcial.ganancia).toBe("$\u00a03.408.000");
  });

  it("cada porcentaje lleva su origen desde las reglas del repositorio", async () => {
    const reglas = await crearRepositorioEjemplo().obtenerReglas();
    const c = cuentasR8({ ...moto, reglas });
    expect(c.filasAdelanto.map((f) => f.origen)).toEqual(["ley", "supuesto", "supuesto"]);
    expect(c.filasAdelanto[0]?.base).toBe("14 % del total emitido");
  });

  it("hoja «Cómo se calcula»: desglose completo de los dos escenarios", () => {
    const c = cuentasR8(moto);
    expect(c.todo.filas.map((f) => [f.concepto, f.valor])).toEqual([
      ["Ventas", "$\u00a080.000.000"],
      ["Pasarela de pagos", "−\u00a0$\u00a02.320.000"],
      ["Ajuste de derechos y comisión", "$\u00a00"],
      ["Te desembolsamos", "$\u00a077.680.000"],
      ["Pagaste por adelantado", "−\u00a0$\u00a018.240.000"],
      ["Te quedan", "$\u00a059.440.000"],
      ["Valor del premio", "−\u00a0$\u00a032.000.000"],
      ["Ganancia estimada", "$\u00a027.440.000"],
    ]);
    expect(c.parcial.filas.map((f) => f.valor)).toEqual([
      "$\u00a048.000.000",
      "−\u00a0$\u00a01.392.000",
      "+\u00a0$\u00a04.480.000",
      "+\u00a0$\u00a02.560.000",
      "$\u00a053.648.000",
      "−\u00a0$\u00a018.240.000",
      "$\u00a035.408.000",
      "−\u00a0$\u00a032.000.000",
      "$\u00a03.408.000",
    ]);
    expect(c.parcial.filas[2]?.base).toBe("Pagaste $\u00a011.200.000; el 14 % de lo vendido es $\u00a06.720.000");
  });

  it("incumple el 30 % con precio $ 120.000: mínimo $ 36.000.000 y faltan $ 4.000.000", () => {
    const c = cuentasR8({ ...moto, precio: 120_000 });
    expect(c.cumple).toBe(false);
    expect(c.totalEmitido).toBe("$\u00a0120.000.000");
    expect(c.premioMinimo).toBe("$\u00a036.000.000");
    expect(c.falta).toBe("$\u00a04.000.000");
    expect(c.errorPrecio).toBe(
      "Con este precio, el premio debe valer al menos $\u00a036.000.000. El tuyo vale $\u00a032.000.000. Baja el precio o la cantidad de boletos.",
    );
  });

  it("con 10.000 boletos a $ 80.000 el mínimo es $ 240.000.000", () => {
    const c = cuentasR8({ ...moto, boletos: 10_000 });
    expect(c.errorPrecio).toContain("$\u00a0240.000.000");
  });

  it("con póliza propia el adelanto baja a $ 17.600.000", () => {
    const c = cuentasR8({ ...moto, polizaPropia: true });
    expect(c.adelanto).toBe("$\u00a017.600.000");
    expect(c.filasAdelanto[2]).toMatchObject({ concepto: "Póliza propia", base: "No la pagas en Clover", valor: "$\u00a00" });
    expect([c.todo.teQuedan, c.todo.ganancia, c.parcial.teQuedan, c.parcial.ganancia]).toEqual([
      "$\u00a060.080.000",
      "$\u00a028.080.000",
      "$\u00a036.048.000",
      "$\u00a04.048.000",
    ]);
  });

  it("precio vacío deja las cifras en «—»", () => {
    const c = cuentasR8({ ...moto, precio: undefined });
    expect(c.listas).toBe(false);
    expect(c.adelanto).toBe("—");
    expect(c.todo.teQuedan).toBe("—");
  });

  it("ayudas: precio máximo por cantidad y cifras ganadoras desde el catálogo", () => {
    expect(formatearPesos(precioMaximo(32_000_000, 1000, REGLAS.porcentajes))).toBe("$\u00a0106.600");
    expect(formatearPesos(precioMaximo(32_000_000, 100, REGLAS.porcentajes))).toBe("$\u00a01.066.600");
    expect(formatearPesos(precioMaximo(32_000_000, 10_000, REGLAS.porcentajes))).toBe("$\u00a010.600");
    expect(ayudaPrecio(32_000_000, 1000, REGLAS.porcentajes)).toBe(
      "Con 1.000 boletos, el máximo para tu premio es $\u00a0106.600.",
    );
    const [t100, t1000, t10000, t100000] = REGLAS.tamanos;
    expect(ayudaCantidad(t100!)).toBe("Del 0000 al 0099. Ganan las dos últimas cifras del premio mayor.");
    expect(ayudaCantidad(t1000!)).toBe("Del 0000 al 0999. Ganan las tres últimas cifras del premio mayor.");
    expect(ayudaCantidad(t10000!)).toBe("Del 0000 al 9999. Gana el número completo del premio mayor.");
    expect(ayudaCantidad(t100000!)).toContain("Del 00000 al 99999.");
  });

  it("R12: desglose de «Pagas ahora»", () => {
    const p = filasPagoR12({ boletos: 1000, precio: 80_000, valorPremio: 32_000_000, polizaPropia: false, reglas: REGLAS });
    expect(p.total).toBe("$\u00a018.240.000");
    expect(p.filas.map((f) => f.base)).toEqual(["14 % de $\u00a080.000.000", "8 % de $\u00a080.000.000", "2 % de $\u00a032.000.000, aseguradora aliada"]);
  });
});

describe("R8 · vista del simulador", () => {
  it("pinta el adelanto y lo que te queda en los dos escenarios", async () => {
    const ver = jest.fn();
    await render(<CuentasR8Vista c={cuentasR8(moto)} reglas={REGLAS} onVerCalculo={ver} />);
    expect(screen.getByText("Pagas ahora")).toBeTruthy();
    expect(screen.getByText(/18\.240\.000/)).toBeTruthy();
    expect(screen.getAllByText("$ 59.440.000")[0]).toBeTruthy();
    expect(screen.getByText(/35\.408\.000/)).toBeTruthy();
    expect(screen.getByText("Cumple. Tu premio supera el mínimo.")).toBeTruthy();
    expect(screen.getByText(/estimaciones con porcentajes de ejemplo/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Cómo se calcula"));
    expect(ver).toHaveBeenCalled();
  });

  it("la hoja «Cómo se calcula» dice de dónde sale cada porcentaje", async () => {
    await render(<HojaCalculo visible onCerrar={() => undefined} c={cuentasR8(moto)} reglas={REGLAS} />);
    expect(screen.getAllByText("Regla legal").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Supuesto").length).toBeGreaterThan(0);
    expect(screen.getByText(/Los valores finales los confirma Clover\./)).toBeTruthy();
  });

  it("si incumple el 30 % oculta las cuentas y dice cuánto falta", async () => {
    await render(<CuentasR8Vista c={cuentasR8({ ...moto, precio: 120_000 })} reglas={REGLAS} onVerCalculo={() => undefined} />);
    expect(screen.getByText("No cumple. Faltan $ 4.000.000 de valor en el premio.")).toBeTruthy();
    expect(screen.getByText("$ 36.000.000")).toBeTruthy();
    expect(screen.queryByText(/18\.240\.000/)).toBeNull();
    expect(screen.queryByText("Pagas ahora")).toBeNull();
  });
});
