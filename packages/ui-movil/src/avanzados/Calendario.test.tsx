import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { familiaMovil } from "@clover/tokens";
import { Calendario } from "./Calendario";
import { aTextoFecha, diaSemana, leerIso } from "./fechas";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

/** Solo viernes, como la Lotería de Medellín. */
const soloViernes = (iso: string): string | null => (diaSemana(leerIso(iso)!) === 4 ? null : "no juega la Lotería de Medellín");

describe("fechas", () => {
  it("escribe DD/MM/AAAA", () => {
    expect(aTextoFecha("2027-01-15")).toBe("15/01/2027");
  });
  it("el 15/01/2027 es viernes", () => {
    expect(diaSemana(leerIso("2027-01-15")!)).toBe(4);
  });
});

describe("Calendario", () => {
  it("cada día es un botón con su fecha en palabras y su estado", async () => {
    await render(<Calendario valor="2027-01-15" motivoNoDisponible={soloViernes} alElegir={() => undefined} />);
    const elegido = screen.getByRole("button", { name: "viernes 15 de enero de 2027, elegida" });
    expect(elegido.props.accessibilityState).toMatchObject({ selected: true, disabled: false });
    const apagado = screen.getByRole("button", { name: "sábado 16 de enero de 2027, no disponible: no juega la Lotería de Medellín" });
    expect(apagado.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("button", { name: "viernes 22 de enero de 2027, disponible" })).toBeTruthy();
  });

  it("elegir un día disponible avisa con la fecha ISO; uno apagado no", async () => {
    const alElegir = jest.fn();
    await render(<Calendario mesInicial="2027-01" motivoNoDisponible={soloViernes} alElegir={alElegir} />);
    await fireEvent.press(screen.getByTestId("dia-2027-01-22"));
    expect(alElegir).toHaveBeenCalledWith("2027-01-22");
    await fireEvent.press(screen.getByTestId("dia-2027-01-23"));
    expect(alElegir).toHaveBeenCalledTimes(1);
  });

  it("muestra la fecha elegida en DD/MM/AAAA, en mono, con la hora", async () => {
    await render(<Calendario valor="2027-01-15" conHora hora="23:00" ayudaHora="La fija la lotería." alElegir={() => undefined} />);
    const fecha = screen.getByTestId("calendario-fecha");
    expect(fecha.props.children).toBe("15/01/2027 · 23:00");
    expect(StyleSheet.flatten(fecha.props.style).fontFamily).toBe(familiaMovil.monoMedio);
    expect(fecha.props.numberOfLines).toBe(1);
    expect(fecha.props.ellipsizeMode).toBe("clip");
  });

  it("los días van en la familia de marca; el elegido, en extranegrita", async () => {
    await render(<Calendario valor="2027-01-15" alElegir={() => undefined} />);
    const quince = screen.getByText("15");
    expect(StyleSheet.flatten(quince.props.style).fontFamily).toBe(familiaMovil.marcaExtra);
  });

  it("navega entre meses y respeta el mínimo", async () => {
    await render(<Calendario minimo="2026-12-11" mesInicial="2026-12" alElegir={() => undefined} />);
    const anterior = screen.getByRole("button", { name: "Mes anterior" });
    expect(anterior.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("header").props.accessibilityLabel).toBe("Fecha del sorteo: Diciembre 2026");
    await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(screen.getByRole("header").props.accessibilityLabel).toBe("Fecha del sorteo: Enero 2027");
    expect(screen.getByRole("button", { name: "Mes anterior" }).props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.queryByTestId("dia-2026-12-04")).toBeNull();
  });

  it("los días antes del mínimo quedan apagados con su motivo", async () => {
    await render(<Calendario minimo="2026-12-11" mesInicial="2026-12" alElegir={() => undefined} />);
    expect(
      screen.getByRole("button", { name: "viernes 4 de diciembre de 2026, no disponible: antes de la primera fecha posible" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("botones de mes y días tienen área táctil de 48", async () => {
    await render(<Calendario valor="2027-01-15" alElegir={() => undefined} />);
    const siguiente = screen.getByRole("button", { name: "Mes siguiente" });
    const estilo = StyleSheet.flatten(typeof siguiente.props.style === "function" ? siguiente.props.style({ pressed: false }) : siguiente.props.style);
    expect(estilo.width).toBeGreaterThanOrEqual(48);
    expect(estilo.height).toBeGreaterThanOrEqual(48);
    const dia = StyleSheet.flatten(screen.getByTestId("dia-2027-01-15").props.style);
    expect(dia.height).toBeGreaterThanOrEqual(48);
  });

  it("con varias horas, se elige la hora como radio", async () => {
    const alElegirHora = jest.fn();
    await render(
      <Calendario valor="2027-01-15" conHora hora="20:00" horas={["20:00", "23:00"]} alElegirHora={alElegirHora} alElegir={() => undefined} />,
    );
    const radio = screen.getByRole("radio", { name: "23:00" });
    expect(radio.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(radio);
    expect(alElegirHora).toHaveBeenCalledWith("23:00");
  });
});
