import { fireEvent, render, screen } from "@testing-library/react-native";
import { haptica } from "../base/haptica";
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

  it("vibra solo si cambia de opción", async () => {
    const seleccion = jest.spyOn(haptica, "seleccion").mockImplementation(() => undefined);
    await render(
      <Segmentado
        etiqueta="Rifas"
        activa="activas"
        alCambiar={() => undefined}
        opciones={[
          { clave: "activas", etiqueta: "Activas" },
          { clave: "pasadas", etiqueta: "Pasadas" },
        ]}
      />,
    );
    await fireEvent.press(screen.getByRole("tab", { name: "Activas" }));
    expect(seleccion).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("tab", { name: "Pasadas" }));
    expect(seleccion).toHaveBeenCalledTimes(1);
    seleccion.mockRestore();
  });
});
