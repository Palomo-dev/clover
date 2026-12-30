import { fireEvent, render, screen } from "@testing-library/react-native";
import { color, temas } from "@clover/tokens";
import { BarraPestanas, altoBarraPestanas } from "./BarraPestanas";
import { estilo } from "../utiles-prueba";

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

  it("la activa va en una cápsula negra con texto blanco; en negativo, solo en Trébol", async () => {
    const barra = (negativo: boolean) => (
      <BarraPestanas conjunto="compradores" activa="rifas" alCambiar={() => undefined} negativo={negativo} />
    );
    await render(barra(false));
    expect(estilo(screen.getByText("Rifas")).color).toBe(temas.claro.sobreAccion);
    expect(estilo(screen.getByText("Boletos")).color).toBe(temas.claro.texto);
    await screen.rerender(barra(true));
    expect(estilo(screen.getByText("Rifas")).color).toBe(color.protagonista);
    expect(estilo(screen.getByText("Boletos")).color).toBe("#FFFFFF");
  });

  it("la cápsula no se aplana: en Android perdía las puntas redondas al pasar a la activa", async () => {
    await render(<BarraPestanas conjunto="rifadores" activa="inicio" alCambiar={() => undefined} />);
    expect(screen.getByText("Perfil").parent?.props.collapsable).toBe(false);
  });

  it("flota sobre el margen seguro, nunca a menos de 16, y dice cuánto dejar libre", async () => {
    const barra = (margen: number) => (
      <BarraPestanas conjunto="compradores" activa="rifas" alCambiar={() => undefined} margenInferior={margen} testID="b" />
    );
    await render(barra(0));
    expect(estilo(screen.getByTestId("b"))).toMatchObject({ position: "absolute", bottom: 0, paddingBottom: 16 });
    await screen.rerender(barra(34));
    expect(estilo(screen.getByTestId("b")).paddingBottom).toBe(34);
    expect(altoBarraPestanas(0)).toBe(96);
    expect(altoBarraPestanas(34)).toBe(114);
  });

  it("las etiquetas tienen tope de tamaño y se encogen antes que cortarse", async () => {
    await render(<BarraPestanas conjunto="compradores" activa="rifas" alCambiar={() => undefined} />);
    expect(screen.getByText("Descubrir").props).toMatchObject({ maxFontSizeMultiplier: 1.2, adjustsFontSizeToFit: true });
  });
});
