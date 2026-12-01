import { fireEvent, render, screen } from "@testing-library/react-native";
import { color, medida } from "@clover/tokens";
import { Numero } from "./Numero";
import { esBlancoSobreVerde, esMono, estilo } from "../utiles-prueba";

describe("Numero", () => {
  it("libre: botón de 48 de alto con el número en mono", async () => {
    const alPulsar = jest.fn();
    await render(<Numero numero="0421" onPress={alPulsar} testID="n" />);
    await fireEvent.press(screen.getByRole("button", { name: "Número 0421, disponible" }));
    expect(alPulsar).toHaveBeenCalled();
    expect(estilo(screen.getByTestId("n")).height).toBeGreaterThanOrEqual(medida.areaTactil);
    expect(esMono(screen.getByText("0421"))).toBe(true);
  });

  it("vendido: tachado y deshabilitado", async () => {
    const alPulsar = jest.fn();
    await render(<Numero numero="0423" estado="vendido" onPress={alPulsar} />);
    const b = screen.getByRole("button", { name: "Número 0423, vendido" });
    expect(b).toBeDisabled();
    expect(estilo(screen.getByText("0423")).textDecorationLine).toBe("line-through");
  });

  it("seleccionado: verde con texto en tinta, nunca blanco", async () => {
    await render(<Numero numero="0427" estado="seleccionado" testID="n" />);
    const celda = screen.getByTestId("n");
    expect(estilo(celda).backgroundColor).toBe(color.verdeTrebol);
    expect(esBlancoSobreVerde(screen.getByText("0427"), celda)).toBe(false);
    expect(screen.getByRole("button", { name: "Número 0427, seleccionado" })).toBeSelected();
  });

  it("reservado: borde discontinuo", async () => {
    await render(<Numero numero="0422" estado="reservado" testID="n" />);
    expect(estilo(screen.getByTestId("n")).borderStyle).toBe("dashed");
  });
});
