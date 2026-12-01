import { fireEvent, render, screen } from "@testing-library/react-native";
import { ContextoChat } from "./ContextoChat";
import { esMono } from "../utiles-prueba";

describe("ContextoChat", () => {
  it("abre la rifa; el detalle va en mono", async () => {
    const alPulsar = jest.fn();
    await render(<ContextoChat titulo="Moto Yamaha MT-03 2027" detalle="$ 80.000 · 15/01/2027" onPress={alPulsar} />);
    await fireEvent.press(screen.getByRole("button", { name: "Moto Yamaha MT-03 2027, $ 80.000 · 15/01/2027" }));
    expect(alPulsar).toHaveBeenCalled();
    expect(esMono(screen.getByText("$ 80.000 · 15/01/2027"))).toBe(true);
  });
});
