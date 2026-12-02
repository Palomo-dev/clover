import { fireEvent, render, screen } from "@testing-library/react-native";
import { HOY_CREACION, REGLAS, fechasSorteoValidas, loteria, sumarDias } from "@clover/datos-rifadores";
import { Calendario, celdasMes } from "@/flujos/f5/Calendario";
import { RECORRIDO_F5 } from "@/flujos/f5/recorrido";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const validas = new Set(fechasSorteoValidas("medellin", HOY_CREACION, REGLAS.diasMinimosSorteo, sumarDias(HOY_CREACION, 365)));
const estadoDia = (f: string) => {
  if (validas.has(f)) return { disponible: true };
  const [a, m, d] = f.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay() === loteria("medellin").diaSemana
    ? { disponible: false, motivo: "a menos de 30 días" }
    : { disponible: false, motivo: "no juega la Lotería de Medellín" };
};

describe("R9 · calendario de sorteo", () => {
  it("diciembre de 2026 empieza en martes", () => {
    expect(celdasMes({ anio: 2026, mes: 12 }).slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(celdasMes({ anio: 2027, mes: 1 }).indexOf("2027-01-01")).toBe(4);
  });

  it("solo habilita los viernes a más de 30 días de hoy (10/11/2026)", async () => {
    const tocarApagada = jest.fn();
    const elegir = jest.fn();
    await render(
      <Calendario
        mes={{ anio: 2026, mes: 12 }}
        onCambiarMes={() => undefined}
        estadoDia={estadoDia}
        elegida={null}
        onElegir={elegir}
        onTocarApagada={tocarApagada}
        minimo={{ anio: 2026, mes: 12 }}
      />,
    );
    expect(screen.getByText("Diciembre 2026")).toBeTruthy();
    for (const d of [11, 18, 25]) expect(screen.getByLabelText(`${d} de diciembre de 2026, disponible`)).toBeTruthy();
    expect(screen.getByLabelText("4 de diciembre de 2026, no disponible: a menos de 30 días")).toBeTruthy();
    expect(screen.getByLabelText("14 de diciembre de 2026, no disponible: no juega la Lotería de Medellín")).toBeTruthy();
    expect(screen.getByLabelText("Mes anterior").props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(screen.getByLabelText("14 de diciembre de 2026, no disponible: no juega la Lotería de Medellín"));
    expect(tocarApagada).toHaveBeenCalledWith("2026-12-14");
    await fireEvent.press(screen.getByLabelText("18 de diciembre de 2026, disponible"));
    expect(elegir).toHaveBeenCalledWith("2026-12-18");
  });

  it("marca la fecha elegida sin depender del color", async () => {
    await render(
      <Calendario mes={{ anio: 2027, mes: 1 }} onCambiarMes={() => undefined} estadoDia={estadoDia} elegida="2027-01-15" onElegir={() => undefined} />,
    );
    expect(screen.getByLabelText("15 de enero de 2027, elegida")).toBeTruthy();
    for (const d of [1, 8, 22, 29]) expect(screen.getByLabelText(`${d} de enero de 2027, disponible`)).toBeTruthy();
  });

  it("el recorrido lista cada pantalla del flujo 5 con su ruta", () => {
    const codigos = new Set(RECORRIDO_F5.map((r) => r.codigo));
    // R7 a R13 y, con la transparencia del sorteo, TR1 (tipo de sorteo, amplía R9).
    expect([...codigos].filter((c) => !c.startsWith("TR"))).toEqual(["R7", "R8", "R9", "R10", "R11", "R12", "R13"]);
    expect([...codigos].filter((c) => c.startsWith("TR")).sort()).toEqual(["TR1+", "TR1a", "TR1b", "TR1c"]);
    expect(RECORRIDO_F5.every((r) => r.ruta.startsWith("/"))).toBe(true);
  });
});
