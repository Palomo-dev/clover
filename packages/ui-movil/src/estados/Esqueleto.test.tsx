import { render, screen } from "@testing-library/react-native";
import { Esqueleto } from "./Esqueleto";

describe("Esqueleto", () => {
  it("se oculta al lector de pantalla", async () => {
    await render(<Esqueleto forma="tarjeta" testID="e" />);
    const e = screen.getByTestId("e", { includeHiddenElements: true });
    expect(e.props.accessibilityElementsHidden).toBe(true);
    expect(e.props.importantForAccessibility).toBe("no-hide-descendants");
  });
});
