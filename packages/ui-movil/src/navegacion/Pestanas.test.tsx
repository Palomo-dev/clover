import { fireEvent, render, screen } from "@testing-library/react-native";
import { medida } from "@clover/tokens";
import { Pestanas } from "./Pestanas";
import { estilo } from "../utiles-prueba";

describe("Pestanas", () => {
  it("la activa va seleccionada, con 48 de alto, y la cuenta se anuncia", async () => {
    const alCambiar = jest.fn();
    await render(
      <Pestanas
        activa="videos"
        alCambiar={alCambiar}
        pestanas={[
          { clave: "videos", etiqueta: "Videos" },
          { clave: "activas", etiqueta: "Rifas activas", cuenta: 2 },
        ]}
      />,
    );
    const v = screen.getByRole("tab", { name: "Videos" });
    expect(v).toBeSelected();
    expect(estilo(v).minHeight).toBeGreaterThanOrEqual(medida.areaTactil);
    await fireEvent.press(screen.getByRole("tab", { name: "Rifas activas, 2" }));
    expect(alCambiar).toHaveBeenCalledWith("activas");
  });
});
