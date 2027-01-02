import { render, screen } from "@testing-library/react-native";
import { Progreso } from "./Progreso";
import { esMono } from "../utiles-prueba";

describe("Progreso", () => {
  it("es una barra de progreso con valor y texto completos", async () => {
    await render(<Progreso vendidos={640} total={1000} testID="p" />);
    const p = screen.getByTestId("p");
    expect(p.props.role).toBe("progressbar");
    expect(p.props.accessibilityValue).toMatchObject({ min: 0, max: 100, now: 64 });
    expect(screen.getByText("640 de 1.000")).toBeTruthy();
    expect(esMono(screen.getByText("640 de 1.000"))).toBe(true);
  });

  it("no redondea hacia arriba: 999 de 1.000 es 99 %", async () => {
    await render(<Progreso vendidos={999} total={1000} testID="p" />);
    expect(screen.getByTestId("p").props.accessibilityValue.now).toBe(99);
  });

  it("4 de 1.000 no es «0 %»: «Menos del 1 %» y la barra se alcanza a ver", async () => {
    await render(<Progreso vendidos={4} total={1000} testID="p" />);
    expect(screen.getByText("Menos del 1 %")).toBeTruthy();
    expect(screen.getByTestId("p").props.accessibilityValue).toMatchObject({ now: 0, text: "Menos del 1 % vendido, 4 de 1.000" });
    expect(JSON.stringify(screen.toJSON())).toContain('"width":"2%"');
  });

  it("sin ventas sigue diciendo «0 %»", async () => {
    await render(<Progreso vendidos={0} total={1000} testID="p" />);
    expect(screen.getByText("0 %")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).toContain('"width":"0%"');
  });
});
