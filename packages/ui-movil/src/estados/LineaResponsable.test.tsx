import { render, screen } from "@testing-library/react-native";
import { LineaResponsable } from "./LineaResponsable";
import { esMono } from "../utiles-prueba";

describe("LineaResponsable", () => {
  it("dice la línea obligatoria en mono", async () => {
    await render(<LineaResponsable />);
    const l = screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones");
    expect(esMono(l)).toBe(true);
  });
});
