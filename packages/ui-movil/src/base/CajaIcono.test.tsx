import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { CajaIcono } from "./CajaIcono";
import { estilo } from "../utiles-prueba";

describe("CajaIcono", () => {
  it("verde: Verde Trébol con esquina ganadora", async () => {
    await render(<CajaIcono icono="ganador" tono="verde" testID="c" />);
    const s = estilo(screen.getByTestId("c"));
    expect(s.backgroundColor).toBe(color.verdeTrebol);
    expect(s.borderTopRightRadius).toBe(0);
    expect(s.width).toBe(40);
  });
});
