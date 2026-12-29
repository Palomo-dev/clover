import { fireEvent, render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Notificacion } from "./Notificacion";
import { estilo } from "../utiles-prueba";

describe("Notificacion", () => {
  it("toast negro con texto blanco, role status y cierre", async () => {
    const alCerrar = jest.fn();
    await render(
      <Notificacion alCerrar={alCerrar} testID="n">
        Enlace copiado
      </Notificacion>,
    );
    expect(screen.getByTestId("n").props.role).toBe("status");
    expect(estilo(screen.getByTestId("n")).backgroundColor).toBe(color.estructura);
    expect(estilo(screen.getByText("Enlace copiado")).color).toBe(color.sobreEstructura);
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(alCerrar).toHaveBeenCalled();
  });
});
