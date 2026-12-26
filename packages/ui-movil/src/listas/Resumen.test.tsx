import { render, screen } from "@testing-library/react-native";
import { tipo } from "@clover/tokens";
import { Resumen } from "./Resumen";
import { esMono, estilo } from "../utiles-prueba";

describe("Resumen", () => {
  it("valores como cifra, completos; el total al tamaño del precio", async () => {
    await render(
      <Resumen
        filas={[
          { etiqueta: "Números", valor: "0427 · 0428" },
          { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
        ]}
        total={{ etiqueta: "Total", valor: "$ 170.000" }}
      />,
    );
    expect(esMono(screen.getByText("0427 · 0428"))).toBe(true);
    expect(screen.getByLabelText("Números: 0427 · 0428")).toBeTruthy();
    expect(estilo(screen.getByText("$ 170.000")).fontSize).toBe(tipo.precio.tamano);
  });

  it("los números elegidos no se cortan nunca", async () => {
    await render(<Resumen filas={[{ etiqueta: "Números", valor: "0427 · 0428" }]} />);
    expect(screen.getByText("0427 · 0428").props.numberOfLines).toBeUndefined();
  });
});
