import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dialogo } from "./Dialogo";

describe("Dialogo", () => {
  it("abierto: diálogo modal con nombre, descripción y cierre", async () => {
    const alCerrar = jest.fn();
    await render(
      <Dialogo abierto alCerrar={alCerrar} titulo="¿Liberar tus números?" descripcion="Quedan libres." testID="d" />,
    );
    const d = screen.getByTestId("d");
    expect(d.props.role).toBe("dialog");
    expect(d.props.accessibilityViewIsModal).toBe(true);
    expect(d.props.accessibilityLabel).toBe("¿Liberar tus números?");
    expect(screen.getByText("Quedan libres.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));
    expect(alCerrar).toHaveBeenCalled();
  });

  it("cerrado no muestra nada", async () => {
    await render(<Dialogo abierto={false} alCerrar={() => undefined} titulo="Oculto" />);
    expect(screen.queryByText("Oculto")).toBeNull();
  });

  it("tocar el velo cierra, salvo que se pida lo contrario", async () => {
    const alCerrar = jest.fn();
    const velo = () => screen.getByLabelText("Cerrar", { includeHiddenElements: true });
    await render(<Dialogo abierto alCerrar={alCerrar} titulo="Aviso" conCerrar={false} />);
    await fireEvent.press(velo());
    expect(alCerrar).toHaveBeenCalledTimes(1);
    await screen.rerender(<Dialogo abierto alCerrar={alCerrar} titulo="Aviso" conCerrar={false} cerrarConVelo={false} />);
    await fireEvent.press(velo());
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });
});
