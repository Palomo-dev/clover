import { fireEvent, render, screen } from "@testing-library/react-native";
import { medida, tipo } from "@clover/tokens";
import { CuadriculaNumeros, repartirCeldas } from "./CuadriculaNumeros";
import { estilo } from "../utiles-prueba";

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

  it("los cinco dígitos de una rifa de 100.000 caben en la celda a 390 de ancho", async () => {
    await render(
      <CuadriculaNumeros etiqueta="Números" alAlternar={() => undefined} testID="g" numeros={[{ numero: "00427", estado: "libre" }]} />,
    );
    const ancho = 390 - 2 * medida.margenMovil;
    await fireEvent(screen.getByTestId("g"), "layout", { nativeEvent: { layout: { width: ancho, height: 48, x: 0, y: 0 } } });
    const celda = estilo(screen.getByRole("button", { name: "Número 00427, disponible" })).width as number;
    // Cifra tabular de Jakarta: unos 0,63 em. Con el texto del sistema agrandado 1,2 también cabe.
    expect(celda - 2).toBeGreaterThanOrEqual(5 * tipo.dato.tamano * 0.63 * 1.2);
    expect(repartirCeldas(ancho, 5)).toEqual({ columnas: 5, celda });
    expect(repartirCeldas(ancho, 4).columnas).toBe(6);
  });
});
