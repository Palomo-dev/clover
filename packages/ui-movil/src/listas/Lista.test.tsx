import { render, screen } from "@testing-library/react-native";
import { ElementoLista } from "./ElementoLista";
import { Lista } from "./Lista";

describe("Lista", () => {
  it("es una lista de filas", async () => {
    await render(
      <Lista testID="l">
        <ElementoLista titulo="Datos personales" />
        <ElementoLista titulo="Notificaciones" />
      </Lista>,
    );
    expect(screen.getByTestId("l").props.role).toBe("list");
    expect(screen.getByText("Notificaciones")).toBeTruthy();
  });
});
