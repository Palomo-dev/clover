import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Cuenta } from "./Cuenta";
import { esMono, estilo } from "../utiles-prueba";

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

  it("va en la cápsula de reserva con texto negro", async () => {
    await render(<Cuenta testID="c">09:42</Cuenta>);
    expect(estilo(screen.getByTestId("c")).backgroundColor).toBe(color.reserva);
    expect(estilo(screen.getByText("09:42")).color).toBe(color.sobreReserva);
  });
});
