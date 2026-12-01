import { render, screen } from "@testing-library/react-native";
import { QrMarcador } from "./QrMarcador";
import { estilo } from "../utiles-prueba";

describe("QrMarcador", () => {
  it("es una imagen con nombre del tamaño pedido", async () => {
    await render(<QrMarcador tamano={96} testID="q" />);
    expect(screen.getByRole("image", { name: "Código QR de marcador" })).toBeTruthy();
    expect(estilo(screen.getByTestId("q")).width).toBe(96);
  });
});
