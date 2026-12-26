import { render, screen } from "@testing-library/react-native";
import { temas } from "@clover/tokens";
import { Verificado } from "./Verificado";
import { estilo } from "../utiles-prueba";

describe("Verificado", () => {
  it("dice «Verificado» en Pino", async () => {
    await render(<Verificado />);
    expect(screen.getByLabelText("Verificado")).toBeTruthy();
    expect(estilo(screen.getByText("Verificado")).color).toBe(temas.claro.textoSecundario);
  });

  it("solo la insignia se anuncia como «Rifador verificado»", async () => {
    await render(<Verificado etiqueta="" />);
    expect(screen.getByLabelText("Rifador verificado")).toBeTruthy();
    expect(screen.queryByText("Verificado")).toBeNull();
  });
});
