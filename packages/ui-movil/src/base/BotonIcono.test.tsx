import { fireEvent, render, screen } from "@testing-library/react-native";
import { medida } from "@clover/tokens";
import { BotonIcono } from "./BotonIcono";
import { estilo } from "../utiles-prueba";

describe("BotonIcono", () => {
  it("tiene nombre accesible y área de 48 × 48", async () => {
    const alPulsar = jest.fn();
    await render(<BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={alPulsar} testID="b" />);
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));
    expect(alPulsar).toHaveBeenCalled();
    const s = estilo(screen.getByTestId("b"));
    expect(s.width).toBeGreaterThanOrEqual(medida.areaTactil);
    expect(s.height).toBeGreaterThanOrEqual(medida.areaTactil);
  });

  it("activo se anuncia como seleccionado", async () => {
    await render(<BotonIcono icono="guardar" etiqueta="Guardado" variante="sobre-video" presionado />);
    expect(screen.getByRole("button", { name: "Guardado" })).toBeSelected();
  });
});
