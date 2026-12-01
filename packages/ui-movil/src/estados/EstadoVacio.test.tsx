import { render, screen } from "@testing-library/react-native";
import { EstadoVacio } from "./EstadoVacio";
import { Boton } from "../base/Boton";

describe("EstadoVacio", () => {
  it("título como encabezado, detalle y acción", async () => {
    await render(
      <EstadoVacio titulo="Aún no tienes boletos" detalle="Cuando compres, aparecen aquí." accion={<Boton>Ver rifas</Boton>} />,
    );
    expect(screen.getByRole("header", { name: "Aún no tienes boletos" })).toBeTruthy();
    expect(screen.getByText("Cuando compres, aparecen aquí.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver rifas" })).toBeTruthy();
  });
});
