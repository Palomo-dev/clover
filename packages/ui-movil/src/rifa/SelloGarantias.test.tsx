import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { SelloGarantias } from "./SelloGarantias";
import { esMono, estilo } from "../utiles-prueba";

describe("SelloGarantias", () => {
  it("sin nivel dice lo que menos promete y nunca muestra la autorización", async () => {
    await render(<SelloGarantias resolucion="Res. 1234 de 2026" />);
    expect(screen.getByLabelText("Verificada por Clover")).toBeTruthy();
    expect(screen.queryByText(/Res\. 1234/)).toBeNull();
  });

  it("es una cápsula Menta con texto Pino", async () => {
    await render(<SelloGarantias testID="s" />);
    expect(estilo(screen.getByTestId("s")).backgroundColor).toBe(color.energia);
    expect(estilo(screen.getByText("Verificada por Clover")).color).toBe(color.sobreEnergia);
  });

  it("con las cinco: el número de la autorización completo", async () => {
    await render(<SelloGarantias nivel="cinco" resolucion="Res. 1234 de 2026" />);
    expect(screen.getByLabelText("5 garantías, Res. 1234 de 2026")).toBeTruthy();
    expect(esMono(screen.getByText(/· Res\. 1234 de 2026$/))).toBe(true);
  });
});
