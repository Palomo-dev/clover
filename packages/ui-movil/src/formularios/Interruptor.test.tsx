import { fireEvent, render, screen } from "@testing-library/react-native";
import { Animated } from "react-native";
import { haptica } from "../base/haptica";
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

  it("vibra leve al cambiar", async () => {
    const seleccion = jest.spyOn(haptica, "seleccion").mockImplementation(() => undefined);
    await render(<Interruptor etiqueta="Avisos" activo={false} alCambiar={() => undefined} />);
    await fireEvent.press(screen.getByRole("switch", { name: "Avisos" }));
    expect(seleccion).toHaveBeenCalledTimes(1);
    seleccion.mockRestore();
  });

  it("con «reducir movimiento» la perilla no se anima", async () => {
    const timing = jest.spyOn(Animated, "timing");
    await render(<Interruptor etiqueta="Avisos" activo={false} alCambiar={() => undefined} />);
    await screen.rerender(<Interruptor etiqueta="Avisos" activo alCambiar={() => undefined} />);
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });
});
