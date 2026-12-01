import { fireEvent, render, screen } from "@testing-library/react-native";
import { HojaInferior } from "./HojaInferior";
import { Boton } from "../base/Boton";

describe("HojaInferior", () => {
  it("abierta: diálogo modal con título, contenido, acciones y cierre", async () => {
    const alCerrar = jest.fn();
    await render(
      <HojaInferior abierta alCerrar={alCerrar} titulo="Confirma tu compra" acciones={<Boton variante="compra">Pagar</Boton>} testID="h">
        {null}
      </HojaInferior>,
    );
    expect(screen.getByTestId("h").props.role).toBe("dialog");
    expect(screen.getByRole("header", { name: "Confirma tu compra" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pagar" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));
    expect(alCerrar).toHaveBeenCalled();
  });
});
