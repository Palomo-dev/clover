import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { EstadoError } from "./EstadoError";
import { esMono, estilo } from "../utiles-prueba";

describe("EstadoError", () => {
  it("es una alerta en negro, nunca en rojo, con código en mono", async () => {
    await render(<EstadoError titulo="No pudimos cargar la rifa" codigo="Código: RED-408" testID="e" />);
    expect(screen.getByTestId("e").props.role).toBe("alert");
    expect(estilo(screen.getByText("No pudimos cargar la rifa")).color).not.toBe(color.alertaTexto);
    expect(esMono(screen.getByText("Código: RED-408"))).toBe(true);
  });
});
