import { fireEvent, render, screen } from "@testing-library/react-native";
import { medida, temas } from "@clover/tokens";
import { Chip } from "./Chip";
import { esMono, estilo } from "../utiles-prueba";

describe("Chip", () => {
  it("es un botón que se marca como seleccionado y responde", async () => {
    const alPulsar = jest.fn();
    await render(
      <Chip seleccionado onPress={alPulsar} testID="c">
        Todas
      </Chip>,
    );
    const c = screen.getByRole("button", { name: "Todas" });
    expect(c).toBeSelected();
    await fireEvent.press(c);
    expect(alPulsar).toHaveBeenCalled();
    expect(estilo(screen.getByTestId("c")).backgroundColor).toBe(temas.claro.accion);
  });

  it("40 a la vista y 48 de área táctil; la cuenta va como cifra", async () => {
    await render(
      <Chip cuenta={12} testID="c">
        Motos
      </Chip>,
    );
    const c = screen.getByTestId("c");
    const alto = estilo(c).minHeight as number;
    const slop = c.props.hitSlop as { top: number; bottom: number };
    expect(alto + slop.top + slop.bottom).toBeGreaterThanOrEqual(medida.areaTactil);
    expect(esMono(screen.getByText("12"))).toBe(true);
  });
});
