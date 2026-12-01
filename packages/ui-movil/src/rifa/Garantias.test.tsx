import { fireEvent, render, screen } from "@testing-library/react-native";
import { Garantias } from "./Garantias";
import { esMono } from "../utiles-prueba";

describe("Garantias", () => {
  it("cuenta las cumplidas, muestra los datos en mono y abre el comprobante", async () => {
    const alVer = jest.fn();
    await render(
      <Garantias
        items={[
          { clave: "autorizacion", titulo: "Autorización", detalle: "Res. 0000 de 2026", alVer },
          { clave: "derechos", titulo: "Derechos pagados", detalle: "Pendiente de pago", estado: "pendiente" },
        ]}
      />,
    );
    expect(screen.getByText("1 de 2")).toBeTruthy();
    expect(esMono(screen.getByText("Res. 0000 de 2026"))).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Autorización: Res. 0000 de 2026. Cumplida" }));
    expect(alVer).toHaveBeenCalled();
    expect(screen.getByLabelText("Derechos pagados: Pendiente de pago. Pendiente")).toBeTruthy();
  });
});
