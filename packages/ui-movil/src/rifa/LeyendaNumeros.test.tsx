import { render, screen } from "@testing-library/react-native";
import { LeyendaNumeros } from "./LeyendaNumeros";

describe("LeyendaNumeros", () => {
  it("explica los cuatro estados del selector", async () => {
    await render(<LeyendaNumeros />);
    for (const t of ["Disponible", "Reservado", "Vendido", "Tu elección"]) expect(screen.getByText(t)).toBeTruthy();
  });
});
