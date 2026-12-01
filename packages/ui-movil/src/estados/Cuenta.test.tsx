import { render, screen } from "@testing-library/react-native";
import { Cuenta } from "./Cuenta";
import { esMono } from "../utiles-prueba";

describe("Cuenta", () => {
  it("es un temporizador en mono con nombre en palabras", async () => {
    await render(
      <Cuenta icono="reloj" etiqueta="Faltan 9 minutos y 42 segundos" testID="c">
        09:42
      </Cuenta>,
    );
    expect(screen.getByTestId("c").props.role).toBe("timer");
    expect(screen.getByLabelText("Faltan 9 minutos y 42 segundos")).toBeTruthy();
    expect(esMono(screen.getByText("09:42"))).toBe(true);
  });
});
