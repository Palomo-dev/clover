import { render, screen } from "@testing-library/react-native";
import { BarraPasos } from "./BarraPasos";
import { esMono } from "../utiles-prueba";

describe("BarraPasos", () => {
  it("es una barra de progreso que dice «Paso 2 de 6» en mono", async () => {
    await render(<BarraPasos actual={2} total={6} titulo="Números y precio" testID="b" />);
    const b = screen.getByTestId("b");
    expect(b.props.role).toBe("progressbar");
    expect(b.props.accessibilityValue).toMatchObject({ now: 2, max: 6 });
    expect(esMono(screen.getByText("Paso 2 de 6"))).toBe(true);
  });
});
