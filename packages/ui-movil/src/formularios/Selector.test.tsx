import { fireEvent, render, screen } from "@testing-library/react-native";
import { Selector } from "./Selector";

const opciones = [
  { valor: "motos", etiqueta: "Motos" },
  { valor: "hogar", etiqueta: "Hogar" },
];

describe("Selector", () => {
  it("dice qué está elegido y abre las opciones como radios", async () => {
    const alCambiar = jest.fn();
    await render(<Selector etiqueta="Categoría" opciones={opciones} valor="motos" alCambiar={alCambiar} />);
    await fireEvent.press(screen.getByRole("button", { name: "Categoría: Motos" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Hogar" }));
    expect(alCambiar).toHaveBeenCalledWith("hogar");
  });

  it("sin valor muestra el marcador", async () => {
    await render(<Selector etiqueta="Categoría" opciones={opciones} />);
    expect(screen.getByText("Elige una opción")).toBeTruthy();
  });
});
