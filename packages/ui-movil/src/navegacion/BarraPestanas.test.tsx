import { fireEvent, render, screen } from "@testing-library/react-native";
import { BarraPestanas } from "./BarraPestanas";

describe("BarraPestanas", () => {
  it("compradores: cinco pestañas, la activa seleccionada", async () => {
    const alCambiar = jest.fn();
    await render(<BarraPestanas conjunto="compradores" activa="rifas" alCambiar={alCambiar} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(5);
    expect(screen.getByRole("tab", { name: "Rifas" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Boletos" }));
    expect(alCambiar).toHaveBeenCalledWith("boletos");
  });

  it("rifadores: incluye Crear y anuncia las insignias", async () => {
    await render(<BarraPestanas conjunto="rifadores" activa="inicio" alCambiar={() => undefined} insignias={{ mensajes: 3 }} />);
    expect(screen.getByRole("tab", { name: "Crear" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Mensajes, 3 sin leer" })).toBeTruthy();
  });
});
