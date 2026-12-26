import { fireEvent, render, screen } from "@testing-library/react-native";
import { HOY_CREACION, REGLAS, fechasSorteoValidas, loteria, sumarDias } from "@clover/datos-rifadores";
import { Calendario } from "@clover/ui-movil";
import { RECORRIDO_F5 } from "@/flujos/f5/recorrido";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const validas = new Set(fechasSorteoValidas("medellin", HOY_CREACION, REGLAS.diasMinimosSorteo, sumarDias(HOY_CREACION, 365)));
/** El mismo motivo que R9 le da al calendario compartido. */
const motivo = (f: string) => {
  if (validas.has(f)) return null;
  const [a, m, d] = f.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay() === loteria("medellin").diaSemana ? "a menos de 30 días" : "no juega la Lotería de Medellín";
};

describe("R9 · calendario de sorteo", () => {
  it("solo habilita los viernes a más de 30 días de hoy (10/11/2026)", async () => {
    const elegir = jest.fn();
    await render(<Calendario mesInicial="2026-12" minimo="2026-12-01" motivoNoDisponible={motivo} alElegir={elegir} />);
    expect(screen.getByText("Diciembre 2026")).toBeTruthy();
    for (const d of [11, 18, 25]) expect(screen.getByLabelText(`viernes ${d} de diciembre de 2026, disponible`)).toBeTruthy();
    expect(screen.getByLabelText("viernes 4 de diciembre de 2026, no disponible: a menos de 30 días")).toBeTruthy();
    const lunes = screen.getByLabelText("lunes 14 de diciembre de 2026, no disponible: no juega la Lotería de Medellín");
    expect(screen.getByLabelText("Mes anterior").props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(lunes);
    expect(elegir).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("viernes 18 de diciembre de 2026, disponible"));
    expect(elegir).toHaveBeenCalledWith("2026-12-18");
  });

  it("marca la fecha elegida sin depender del color", async () => {
    await render(<Calendario valor="2027-01-15" motivoNoDisponible={motivo} alElegir={() => undefined} />);
    expect(screen.getByLabelText("viernes 15 de enero de 2027, elegida")).toBeTruthy();
    for (const d of [1, 8, 22, 29]) expect(screen.getByLabelText(`viernes ${d} de enero de 2027, disponible`)).toBeTruthy();
  });

  it("el recorrido lista cada pantalla del flujo 5 con su ruta", () => {
    const codigos = new Set(RECORRIDO_F5.map((r) => r.codigo));
    // R7 a R13 y, con la transparencia del sorteo, TR1 (tipo de sorteo, amplía R9).
    expect([...codigos].filter((c) => /^R\d/.test(c))).toEqual(["R7", "R8", "R9", "R10", "R11", "R12", "R13"]);
    // Las piezas de 2026: compra mínima, combos y dónde se vende.
    expect([...codigos]).toEqual(expect.arrayContaining(["Minimo", "Combo", "Territorio"]));
    expect([...codigos].filter((c) => /^TR\d/.test(c)).sort()).toEqual(["TR1+", "TR1a", "TR1b", "TR1c"]);
    expect(RECORRIDO_F5.every((r) => r.ruta.startsWith("/"))).toBe(true);
  });
});
