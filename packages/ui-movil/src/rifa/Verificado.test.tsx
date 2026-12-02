import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Verificado } from "./Verificado";
import { estilo } from "../utiles-prueba";

describe("Verificado", () => {
  it("dice «Verificado» en verde de texto", async () => {
    await render(<Verificado />);
    expect(screen.getByLabelText("Verificado")).toBeTruthy();
    expect(estilo(screen.getByText("Verificado")).color).toBe(color.textoVerde);
  });

  it("solo la insignia se anuncia como «Rifador verificado»", async () => {
    await render(<Verificado etiqueta="" />);
    expect(screen.getByLabelText("Rifador verificado")).toBeTruthy();
    expect(screen.queryByText("Verificado")).toBeNull();
  });
});
