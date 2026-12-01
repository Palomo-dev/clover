import { fireEvent, render, screen } from "@testing-library/react-native";
import { Interruptor } from "./Interruptor";

describe("Interruptor", () => {
  it("es un switch con nombre que alterna", async () => {
    const alCambiar = jest.fn();
    await render(<Interruptor etiqueta="Avisarme el día del sorteo" activo={false} alCambiar={alCambiar} />);
    const s = screen.getByRole("switch", { name: "Avisarme el día del sorteo" });
    expect(s).not.toBeChecked();
    await fireEvent.press(s);
    expect(alCambiar).toHaveBeenCalledWith(true);
  });

  it("activo se anuncia; sin etiqueta visible conserva el nombre", async () => {
    await render(<Interruptor etiqueta="Perfil público" etiquetaVisible={false} activo alCambiar={() => undefined} />);
    expect(screen.getByRole("switch", { name: "Perfil público" })).toBeChecked();
    expect(screen.queryByText("Perfil público")).toBeNull();
  });
});
