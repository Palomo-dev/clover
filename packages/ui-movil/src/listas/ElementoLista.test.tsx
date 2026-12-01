import { fireEvent, render, screen } from "@testing-library/react-native";
import { ElementoLista } from "./ElementoLista";
import { esMono, estilo } from "../utiles-prueba";

describe("ElementoLista", () => {
  it("con onPress es un botón con título, detalle y dato", async () => {
    const alPulsar = jest.fn();
    await render(
      <ElementoLista titulo="Último pago" detalle="2 boletos" dato="$ 160.000" onPress={alPulsar} testID="f" />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Último pago, 2 boletos, $ 160.000" }));
    expect(alPulsar).toHaveBeenCalled();
    expect(esMono(screen.getByText("$ 160.000"))).toBe(true);
    expect(estilo(screen.getByTestId("f")).minHeight).toBeGreaterThanOrEqual(56);
  });
});
