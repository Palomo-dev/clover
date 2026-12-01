import { render, screen } from "@testing-library/react-native";
import { Icono } from "./Icono";
import { Logo } from "./Logo";
import { Negativo, useTema } from "./tema";
import { Text } from "react-native";

function ColorTexto() {
  return <Text>{useTema().texto}</Text>;
}

describe("base móvil", () => {
  it("el ícono con etiqueta es una imagen accesible", async () => {
    await render(<Icono nombre="verificado" etiqueta="Verificado" />);
    expect(screen.getByLabelText("Verificado")).toBeTruthy();
  });

  it("el logo se anuncia como Clover", async () => {
    await render(<Logo variante="simbolo_positivo" />);
    expect(screen.getByLabelText("Clover")).toBeTruthy();
  });

  it("Negativo invierte el tema a blanco sobre negro", async () => {
    await render(
      <Negativo>
        <ColorTexto />
      </Negativo>,
    );
    expect(screen.getByText("#FFFFFF")).toBeTruthy();
  });
});
