import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { BandaEnsayo } from "./BandaEnsayo";
import { estilo } from "../utiles-prueba";

describe("BandaEnsayo", () => {
  it("dice que es ensayo y que ninguna compra es real", async () => {
    await render(<BandaEnsayo testID="b" />);
    expect(screen.getByLabelText("Entorno de ensayo. Ninguna compra es real.")).toBeTruthy();
    expect(estilo(screen.getByText("Ensayo")).color).toBe(color.sobreEnergia);
  });

  it("la franja va en Verde Pino", async () => {
    await render(<BandaEnsayo testID="b" />);
    expect(estilo(screen.getByTestId("b")).backgroundColor).toBe(color.autoridad);
  });
});
