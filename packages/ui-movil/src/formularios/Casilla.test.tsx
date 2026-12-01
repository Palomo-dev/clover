import { fireEvent, render, screen } from "@testing-library/react-native";
import { medida } from "@clover/tokens";
import { Casilla } from "./Casilla";
import { estilo } from "../utiles-prueba";

describe("Casilla", () => {
  it("es un checkbox de 48 de alto que alterna", async () => {
    const alCambiar = jest.fn();
    await render(
      <Casilla marcada={false} alCambiar={alCambiar} testID="c">
        Declaro que soy mayor de 18 años.
      </Casilla>,
    );
    const c = screen.getByRole("checkbox");
    expect(c).not.toBeChecked();
    await fireEvent.press(c);
    expect(alCambiar).toHaveBeenCalledWith(true);
    expect(estilo(screen.getByTestId("c")).minHeight).toBeGreaterThanOrEqual(medida.areaTactil);
  });

  it("marcada se anuncia y el error se muestra", async () => {
    await render(
      <Casilla marcada alCambiar={() => undefined} error="Necesitamos esta autorización.">
        Autorizo el tratamiento de mis datos.
      </Casilla>,
    );
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByText("Necesitamos esta autorización.")).toBeTruthy();
  });
});
