import { render, screen } from "@testing-library/react-native";
import { BloqueCombo, ListaPremios } from "./Premios";

describe("Premios de un combo", () => {
  it("dice que una sola persona gana todo", async () => {
    await render(<BloqueCombo cantidad={3} />);
    expect(screen.getByText("Una persona gana los 3")).toBeTruthy();
    expect(screen.getByText("Con un solo boleto. No se reparten.")).toBeTruthy();
  });

  it("lista cada premio con su valor completo", async () => {
    await render(
      <ListaPremios
        premios={[
          { clave: "moto", nombre: "Moto Yamaha MT-03", detalle: "Modelo 2027", valor: "$ 32.000.000" },
          { clave: "casco", nombre: "Casco", valor: "$ 900.000" },
        ]}
      />,
    );
    expect(screen.getByText("Moto Yamaha MT-03")).toBeTruthy();
    expect(screen.getByText("$ 32.000.000")).toBeTruthy();
    expect(screen.getByText("$ 900.000")).toBeTruthy();
  });
});
