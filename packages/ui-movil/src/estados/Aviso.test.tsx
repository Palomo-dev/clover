import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Aviso } from "./Aviso";
import { estilo } from "../utiles-prueba";

describe("Aviso", () => {
  it("alerta: role alert, en tinta y nunca en rojo", async () => {
    await render(
      <Aviso tono="alerta" titulo="El premio vale menos del 40 %." testID="a">
        Sube el valor del premio.
      </Aviso>,
    );
    expect(screen.getByTestId("a").props.role).toBe("alert");
    expect(estilo(screen.getByText("El premio vale menos del 40 %.")).color).not.toBe(color.error);
  });

  it("éxito: role status", async () => {
    await render(
      <Aviso tono="exito" titulo="Pago aprobado." testID="a">
        Tu boleto ya está a tu nombre.
      </Aviso>,
    );
    expect(screen.getByTestId("a").props.role).toBe("status");
  });
});
