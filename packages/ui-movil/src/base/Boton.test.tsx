import { fireEvent, render, screen } from "@testing-library/react-native";
import { color, medida } from "@clover/tokens";
import { Boton } from "./Boton";
import { esBlancoSobreVerde, esMono, estilo } from "../utiles-prueba";

describe("Boton", () => {
  it("es un botón accesible que responde a onPress", async () => {
    const alPulsar = jest.fn();
    await render(<Boton onPress={alPulsar}>Ver la rifa</Boton>);
    await fireEvent.press(screen.getByRole("button", { name: "Ver la rifa" }));
    expect(alPulsar).toHaveBeenCalledTimes(1);
  });

  it("mide al menos 48 de alto", async () => {
    await render(<Boton testID="b">Ver la rifa</Boton>);
    expect(estilo(screen.getByTestId("b")).minHeight).toBeGreaterThanOrEqual(medida.areaTactil);
  });

  it("compra: Verde Trébol con texto con texto negro, nunca blanco", async () => {
    await render(
      <Boton testID="b" variante="compra" dato="$ 160.000">
        Pagar
      </Boton>,
    );
    const fondo = screen.getByTestId("b");
    const texto = screen.getByText("Pagar");
    expect(estilo(fondo).backgroundColor).toBe(color.protagonista);
    expect(estilo(texto).color).toBe(color.sobreProtagonista);
    expect(esBlancoSobreVerde(texto, fondo)).toBe(false);
  });

  it("la cifra va completa en la familia de marca", async () => {
    await render(<Boton dato="$ 160.000">Pagar</Boton>);
    expect(esMono(screen.getByText("$ 160.000"))).toBe(true);
  });

  it("deshabilitado no dispara y se anuncia", async () => {
    const alPulsar = jest.fn();
    await render(
      <Boton deshabilitado onPress={alPulsar}>
        Reservar
      </Boton>,
    );
    const b = screen.getByRole("button", { name: "Reservar" });
    expect(b).toBeDisabled();
    await fireEvent.press(b);
    expect(alPulsar).not.toHaveBeenCalled();
  });

  it("cargando se anuncia como ocupado", async () => {
    await render(<Boton cargando>Pagar</Boton>);
    expect(screen.getByRole("button", { name: "Pagar" })).toBeBusy();
  });
});
