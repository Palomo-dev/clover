import { fireEvent, render, screen } from "@testing-library/react-native";
import { Segmentado } from "./Segmentado";

describe("Segmentado", () => {
  it("pestañas con la activa seleccionada; cambia al tocar", async () => {
    const alCambiar = jest.fn();
    await render(
      <Segmentado
        etiqueta="Rifas"
        activa="activas"
        alCambiar={alCambiar}
        opciones={[
          { clave: "activas", etiqueta: "Activas" },
          { clave: "pasadas", etiqueta: "Pasadas" },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: "Activas" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Pasadas" }));
    expect(alCambiar).toHaveBeenCalledWith("pasadas");
  });
});
