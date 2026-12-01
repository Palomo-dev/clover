import { render, screen } from "@testing-library/react-native";
import { AvisoBloqueo } from "./AvisoBloqueo";

describe("AvisoBloqueo", () => {
  it("es una nota con su texto", async () => {
    await render(
      <AvisoBloqueo titulo="Ocultamos un número de teléfono." testID="a">
        Habla y paga solo dentro de Clover.
      </AvisoBloqueo>,
    );
    expect(screen.getByTestId("a").props.role).toBe("note");
    expect(screen.getByText("Ocultamos un número de teléfono.")).toBeTruthy();
  });
});
