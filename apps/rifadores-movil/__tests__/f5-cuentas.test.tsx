import { fireEvent, render, screen } from "@testing-library/react-native";
import { REGLAS, crearRepositorioEjemplo, formatearPesos } from "@clover/datos-rifadores";
import { ayudaCantidad, ayudaPrecio, cuentasR8, filasPagoR12, precioMaximo } from "@/flujos/f5/cuentas";
import { CuentasR8Vista } from "@/flujos/f5/Simulador";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const moto = { boletos: 1000, precio: 80_000, valorPremio: 32_000_000, reglas: REGLAS };

describe("R8 · cuentas del simulador", () => {
  it("adelanto y escenarios de la rifa de la moto", () => {
    const c = cuentasR8(moto);
    expect(c.cumple).toBe(true);
    expect(c.justo).toBe(true);
    expect(c.totalEmitido).toBe("$ 80.000.000");
    expect(c.premioMinimo).toBe("$ 32.000.000");
    expect(c.adelanto).toBe("$ 18.240.000");
    expect(c.filasAdelanto.map((f) => f.valor)).toEqual(["$ 11.200.000", "$ 6.400.000", "$ 640.000"]);
    expect(c.todo.teQuedan).toBe("$ 59.440.000");
    expect(c.todo.ganancia).toBe("$ 27.440.000");
    expect(c.parcial.titulo).toBe("Si vendes el 60 %");
    expect(c.parcial.base).toBe("600 boletos · $ 48.000.000");
    expect(c.parcial.teQuedan).toBe("$ 35.408.000");
    expect(c.parcial.ganancia).toBe("$ 3.408.000");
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
      ["Ventas", "$ 80.000.000"],
      ["Pasarela de pagos", "− $ 2.320.000"],
      ["Ajuste de derechos y comisión", "$ 0"],
      ["Te desembolsamos", "$ 77.680.000"],
      ["Pagaste por adelantado", "− $ 18.240.000"],
      ["Te quedan", "$ 59.440.000"],
      ["Valor del premio", "− $ 32.000.000"],
      ["Ganancia estimada", "$ 27.440.000"],
    ]);
    expect(c.parcial.filas.map((f) => f.valor)).toEqual([
      "$ 48.000.000",
      "− $ 1.392.000",
      "+ $ 4.480.000",
      "+ $ 2.560.000",
      "$ 53.648.000",
      "− $ 18.240.000",
      "$ 35.408.000",
      "− $ 32.000.000",
      "$ 3.408.000",
    ]);
    expect(c.parcial.filas[2]?.base).toBe("Pagaste $ 11.200.000; el 14 % de lo vendido es $ 6.720.000");
  });

  it("incumple el 40 % con precio $ 90.000: mínimo $ 36.000.000 y faltan $ 4.000.000", () => {
    const c = cuentasR8({ ...moto, precio: 90_000 });
    expect(c.cumple).toBe(false);
    expect(c.totalEmitido).toBe("$ 90.000.000");
    expect(c.premioMinimo).toBe("$ 36.000.000");
    expect(c.falta).toBe("$ 4.000.000");
    expect(c.errorPrecio).toBe(
      "Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.",
    );
  });

  it("con 10.000 boletos a $ 80.000 el mínimo es $ 320.000.000", () => {
    const c = cuentasR8({ ...moto, boletos: 10_000 });
    expect(c.errorPrecio).toContain("$ 320.000.000");
  });

  it("con póliza propia el adelanto baja a $ 17.600.000", () => {
    const c = cuentasR8({ ...moto, polizaPropia: true });
    expect(c.adelanto).toBe("$ 17.600.000");
    expect(c.filasAdelanto[2]).toMatchObject({ concepto: "Póliza propia", base: "No la pagas en Clover", valor: "$ 0" });
    expect([c.todo.teQuedan, c.todo.ganancia, c.parcial.teQuedan, c.parcial.ganancia]).toEqual([
      "$ 60.080.000",
      "$ 28.080.000",
      "$ 36.048.000",
      "$ 4.048.000",
    ]);
  });

  it("precio vacío deja las cifras en «—»", () => {
    const c = cuentasR8({ ...moto, precio: undefined });
    expect(c.listas).toBe(false);
    expect(c.adelanto).toBe("—");
    expect(c.todo.teQuedan).toBe("—");
  });

  it("ayudas: precio máximo por cantidad y cifras ganadoras desde el catálogo", () => {
    expect(formatearPesos(precioMaximo(32_000_000, 1000, REGLAS.porcentajes))).toBe("$ 80.000");
    expect(formatearPesos(precioMaximo(32_000_000, 100, REGLAS.porcentajes))).toBe("$ 800.000");
    expect(formatearPesos(precioMaximo(32_000_000, 10_000, REGLAS.porcentajes))).toBe("$ 8.000");
    expect(ayudaPrecio(32_000_000, 1000, REGLAS.porcentajes)).toBe(
      "En pesos, sin centavos. Con 1.000 boletos, el precio máximo para tu premio es $ 80.000.",
    );
    const [t100, t1000, t10000, t100000] = REGLAS.tamanos;
    expect(ayudaCantidad(t100!)).toBe("Boletos del N.º 0000 al N.º 0099. Gana el que coincida con las dos últimas cifras del premio mayor.");
    expect(ayudaCantidad(t1000!)).toBe("Boletos del N.º 0000 al N.º 0999. Gana el que coincida con las tres últimas cifras del premio mayor.");
    expect(ayudaCantidad(t10000!)).toBe("Boletos del N.º 0000 al N.º 9999. Gana el que coincida con las cuatro cifras del premio mayor.");
    expect(ayudaCantidad(t100000!)).toContain("Boletos del N.º 00000 al N.º 99999.");
  });

  it("R12: desglose de «Pagas ahora»", () => {
    const p = filasPagoR12({ boletos: 1000, precio: 80_000, valorPremio: 32_000_000, polizaPropia: false, reglas: REGLAS });
    expect(p.total).toBe("$ 18.240.000");
    expect(p.filas.map((f) => f.base)).toEqual(["14 % de $ 80.000.000", "8 % de $ 80.000.000", "2 % de $ 32.000.000, aseguradora aliada"]);
  });
});

describe("R8 · vista del simulador", () => {
  it("pinta el adelanto y lo que te queda en los dos escenarios", async () => {
    const ver = jest.fn();
    await render(<CuentasR8Vista c={cuentasR8(moto)} reglas={REGLAS} onVerCalculo={ver} />);
    expect(screen.getByText("PAGAS POR ADELANTADO")).toBeTruthy();
    expect(screen.getByText("$ 18.240.000")).toBeTruthy();
    expect(screen.getByText("$ 59.440.000")).toBeTruthy();
    expect(screen.getByText("$ 35.408.000")).toBeTruthy();
    expect(screen.getByText("Cumple. Tu premio está justo en el mínimo.")).toBeTruthy();
    expect(screen.getByText("Porcentajes de ejemplo. Los valores finales los confirma Clover.")).toBeTruthy();
    expect(screen.getAllByLabelText("Regla legal").length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText("Supuesto").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText("Ver el cálculo completo"));
    expect(ver).toHaveBeenCalled();
  });

  it("si incumple el 40 % oculta las cuentas y dice cuánto falta", async () => {
    await render(<CuentasR8Vista c={cuentasR8({ ...moto, precio: 90_000 })} reglas={REGLAS} onVerCalculo={() => undefined} />);
    expect(screen.getByText("No cumple. Faltan $ 4.000.000 de valor de premio.")).toBeTruthy();
    expect(screen.getByText("$ 36.000.000")).toBeTruthy();
    expect(screen.queryByText("$ 18.240.000")).toBeNull();
    expect(screen.queryByText("PAGAS POR ADELANTADO")).toBeNull();
  });
});
