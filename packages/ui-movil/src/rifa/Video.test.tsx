import { fireEvent, render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Video } from "./Video";
import { esMono, estilo } from "../utiles-prueba";

const base = {
  titulo: "Moto Yamaha MT-03 2027",
  rifador: "Motos del Valle S.A.S.",
  precio: "$ 80.000",
  fechaSorteo: "15/01/2027",
  vendidos: 640,
  total: 1000,
};

describe("Video", () => {
  it("dice qué se sortea, cuándo y cuántos quedan, con su nivel y la línea responsable", async () => {
    await render(<Video {...base} />);
    expect(screen.getByText("Sortea el 15/01/2027 · 360 disponibles")).toBeTruthy();
    expect(screen.getByText("Verificada por Clover · +18 · Juega con responsabilidad")).toBeTruthy();
    await screen.rerender(<Video {...base} nivel="cinco" />);
    expect(screen.getByText("5 garantías · +18 · Juega con responsabilidad")).toBeTruthy();
  });

  it("la barra de compra es Trébol con texto negro y dice el precio por boleto", async () => {
    const alElegir = jest.fn();
    await render(<Video {...base} alElegir={alElegir} />);
    const barra = screen.getByRole("button", { name: "Elegir números, $ 80.000 por boleto" });
    expect(estilo(barra).backgroundColor).toBe(color.protagonista);
    expect(estilo(screen.getByText("$ 80.000")).color).toBe(color.sobreProtagonista);
    expect(esMono(screen.getByText("$ 80.000"))).toBe(true);
    await fireEvent.press(barra);
    expect(alElegir).toHaveBeenCalled();
  });

  it("seguir y las acciones laterales son botones con nombre", async () => {
    const alSeguir = jest.fn();
    const alGuardar = jest.fn();
    await render(<Video {...base} alSeguir={alSeguir} alGuardar={alGuardar} guardados={1204} />);
    await fireEvent.press(screen.getByRole("button", { name: "Seguir a Motos del Valle S.A.S." }));
    await fireEvent.press(screen.getByRole("button", { name: "Guardar (1.204)" }));
    expect(alSeguir).toHaveBeenCalled();
    expect(alGuardar).toHaveBeenCalled();
  });

  it("nada mide menos de 12", async () => {
    await render(<Video {...base} alElegir={() => undefined} alGuardar={() => undefined} fichas={["3 premios"]} />);
    for (const t of screen.getAllByText(/./, { includeHiddenElements: true })) expect(estilo(t).fontSize).toBeGreaterThanOrEqual(12);
  });
});
