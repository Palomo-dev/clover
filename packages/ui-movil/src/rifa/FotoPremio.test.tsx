import { render, screen } from "@testing-library/react-native";
import { FotoPremio } from "./FotoPremio";
import { estilo } from "../utiles-prueba";

describe("FotoPremio", () => {
  it("respeta la proporción y es decorativa sin etiqueta", async () => {
    await render(<FotoPremio proporcion="4:3" testID="f" />);
    const f = screen.getByTestId("f");
    expect(estilo(f).aspectRatio).toBeCloseTo(4 / 3);
    expect(f.props.accessible).toBe(false);
  });

  it("con alt es una imagen accesible; la etiqueta es la nota visible en mono", async () => {
    await render(<FotoPremio alt="Moto Yamaha MT-03" etiqueta="FOTO DEL PREMIO" />);
    expect(screen.getByRole("image", { name: "Moto Yamaha MT-03" })).toBeTruthy();
    expect(screen.getByText("FOTO DEL PREMIO")).toBeTruthy();
  });
});
