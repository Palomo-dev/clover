import { render, screen } from "@testing-library/react-native";
import { SelloGarantias } from "./SelloGarantias";
import { esMono } from "../utiles-prueba";

describe("SelloGarantias", () => {
  it("compacto: «Garantías 5/5» con la cuenta en mono", async () => {
    await render(<SelloGarantias />);
    expect(screen.getByLabelText("Garantías 5 de 5")).toBeTruthy();
    expect(esMono(screen.getByText("5/5"))).toBe(true);
  });

  it("con resolución: «Autorizada · Res. 0000 de 2026» sin abreviar", async () => {
    await render(<SelloGarantias resolucion="Res. 0000 de 2026" />);
    expect(screen.getByLabelText("Autorizada, Res. 0000 de 2026")).toBeTruthy();
    expect(esMono(screen.getByText("Res. 0000 de 2026"))).toBe(true);
  });
});
