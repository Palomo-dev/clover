import { fireEvent, render, screen } from "@testing-library/react-native";
import { radio } from "@clover/tokens";
import { HojaInferior } from "./HojaInferior";
import { Boton } from "../base/Boton";
import { estilo } from "../utiles-prueba";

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

  it("radio 28 en las dos esquinas de arriba", async () => {
    await render(<HojaInferior abierta alCerrar={() => undefined} titulo="Filtros" testID="h" />);
    const s = estilo(screen.getByTestId("h"));
    expect([s.borderTopLeftRadius, s.borderTopRightRadius]).toEqual([radio.hoja, radio.hoja]);
  });

  it("sobre un video ocupa poco más de la mitad y no lo oscurece del todo", async () => {
    await render(<HojaInferior abierta alCerrar={() => undefined} titulo="Elige tu boleto" sobreVideo testID="h" />);
    const s = estilo(screen.getByTestId("h"));
    expect(typeof s.maxHeight).toBe("number");
    expect(s.maxHeight).toBeGreaterThanOrEqual(480);
  });
});
