import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Buscador } from "./Buscador";

function Prueba(props: Partial<Parameters<typeof Buscador>[0]>) {
  const [valor, setValor] = useState("");
  return <Buscador etiqueta="Buscar rifas" valor={valor} alCambiar={setValor} {...props} />;
}

describe("Buscador", () => {
  it("escribe, busca y se borra con un botón que solo sale si hay texto", async () => {
    const alBuscar = jest.fn();
    await render(<Prueba alBuscar={alBuscar} />);
    expect(screen.queryByRole("button", { name: "Borrar la búsqueda" })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Buscar rifas"), "moto");
    await fireEvent(screen.getByLabelText("Buscar rifas"), "submitEditing");
    expect(alBuscar).toHaveBeenCalledWith("moto");
    await fireEvent.press(screen.getByRole("button", { name: "Borrar la búsqueda" }));
    expect(screen.getByLabelText("Buscar rifas").props.value).toBe("");
  });

  it("el botón de filtros dice cuántos hay puestos", async () => {
    const alFiltrar = jest.fn();
    await render(<Prueba alFiltrar={alFiltrar} filtros={2} />);
    await fireEvent.press(screen.getByRole("button", { name: "Filtros, 2 puestos" }));
    expect(alFiltrar).toHaveBeenCalled();
  });
});
