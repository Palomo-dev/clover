import { fireEvent, render, screen } from "@testing-library/react-native";
import { CuadriculaNumeros } from "./CuadriculaNumeros";

describe("CuadriculaNumeros", () => {
  it("es una grid con nombre; solo los libres responden", async () => {
    const alAlternar = jest.fn();
    await render(
      <CuadriculaNumeros
        etiqueta="Números de la rifa"
        alAlternar={alAlternar}
        testID="g"
        numeros={[
          { numero: "0400", estado: "vendido" },
          { numero: "0401", estado: "libre" },
          { numero: "0427", estado: "seleccionado" },
        ]}
      />,
    );
    expect(screen.getByTestId("g").props.role).toBe("grid");
    await fireEvent.press(screen.getByRole("button", { name: "Número 0401, disponible" }));
    await fireEvent.press(screen.getByRole("button", { name: "Número 0400, vendido" }));
    await fireEvent.press(screen.getByRole("button", { name: "Número 0427, seleccionado" }));
    expect(alAlternar).toHaveBeenCalledTimes(2);
    expect(alAlternar).toHaveBeenCalledWith("0401");
    expect(alAlternar).toHaveBeenCalledWith("0427");
  });
});
