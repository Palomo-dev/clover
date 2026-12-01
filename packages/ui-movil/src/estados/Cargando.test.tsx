import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { Cargando } from "./Cargando";

describe("Cargando", () => {
  it("se anuncia como ocupado con su texto", async () => {
    await render(<Cargando texto="Cargando rifas" testID="c" />);
    const c = screen.getByTestId("c");
    expect(c.props.accessibilityLabel).toBe("Cargando rifas");
    expect(c.props.accessibilityState).toMatchObject({ busy: true });
  });

  it("con «reducir movimiento» no gira: solo un fundido", async () => {
    const loop = jest.spyOn(Animated, "loop");
    await render(<Cargando />);
    expect(loop).not.toHaveBeenCalled();
    loop.mockRestore();
  });

  it("sin «reducir movimiento» gira en bucle", async () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValueOnce(false);
    const loop = jest.spyOn(Animated, "loop");
    await render(<Cargando />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(loop).toHaveBeenCalled();
    loop.mockRestore();
    jest.useRealTimers();
  });
});
