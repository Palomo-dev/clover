import { render, screen } from "@testing-library/react-native";
import { BandaEnsayo } from "./BandaEnsayo";
import { esMono } from "../utiles-prueba";

describe("BandaEnsayo", () => {
  it("dice que es ensayo y que ninguna compra es real", async () => {
    await render(<BandaEnsayo />);
    expect(screen.getByLabelText("Entorno de ensayo. Ninguna compra es real.")).toBeTruthy();
    expect(esMono(screen.getByText("ENSAYO"))).toBe(true);
  });
});
