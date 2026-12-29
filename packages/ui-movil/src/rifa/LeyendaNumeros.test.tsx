import { fireEvent, render, screen } from "@testing-library/react-native";
import { estadosNumero } from "@clover/tokens";
import { LeyendaNumeros } from "./LeyendaNumeros";
import { estilo } from "../utiles-prueba";

const NOMBRES = Object.values(estadosNumero).map((e) => e.nombre);

describe("LeyendaNumeros", () => {
  it("explica los siete estados con su nombre completo", async () => {
    await render(<LeyendaNumeros />);
    expect(NOMBRES).toHaveLength(7);
    for (const t of NOMBRES) expect(screen.getByText(t)).toBeTruthy();
  });

  it("se pliega y se despliega", async () => {
    await render(<LeyendaNumeros abierta={false} />);
    expect(screen.queryByText("Disponible")).toBeNull();
    const boton = screen.getByRole("button", { name: "Qué significa cada número", expanded: false });
    await fireEvent.press(boton);
    expect(screen.getByText("Disponible")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { expanded: true }));
    expect(screen.queryByText("Disponible")).toBeNull();
  });

  it("las muestras repiten la forma, no solo el color", async () => {
    await render(<LeyendaNumeros />);
    const muestra = (e: string) => estilo(screen.getByTestId(`muestra-${e}`, { includeHiddenElements: true }));
    expect(muestra("no-vendido").borderStyle).toBe("dashed");
    const tachadas = screen
      .getAllByText("27", { includeHiddenElements: true })
      .filter((t) => estilo(t).textDecorationLine === "line-through");
    expect(tachadas).toHaveLength(1);
  });

  it("respeta los estados y textos que recibe", async () => {
    await render(<LeyendaNumeros items={[{ estado: "libre", texto: "Libre para ti" }, { estado: "mio" }]} />);
    expect(screen.getByText("Libre para ti")).toBeTruthy();
    expect(screen.getByText("Tuyo")).toBeTruthy();
    expect(screen.queryByText("Vendido")).toBeNull();
  });
});
