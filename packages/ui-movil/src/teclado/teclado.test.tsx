import { act, render, screen } from "@testing-library/react-native";
import { Dimensions, Keyboard, Text } from "react-native";
import { Entrada } from "../formularios/Entrada";
import { estilo } from "../utiles-prueba";
import { SobreTeclado, useTecladoAbierto } from "./SobreTeclado";

const Estado = () => <Text>{useTecladoAbierto() ? "abierto" : "cerrado"}</Text>;

describe("teclado en iOS", () => {
  it("lo pegado abajo sube justo hasta el borde del teclado y vuelve", async () => {
    const oyentes: Record<string, (e: unknown) => void> = {};
    jest.spyOn(Keyboard, "scheduleLayoutAnimation").mockImplementation(() => undefined);
    jest.spyOn(Keyboard, "addListener").mockImplementation(((evento: string, f: (e: unknown) => void) => {
      oyentes[evento] = f;
      return { remove: () => undefined };
    }) as never);
    await render(
      <SobreTeclado libreAbajo={34}>
        <Estado />
      </SobreTeclado>,
    );
    const caja = () => estilo(screen.root!).marginBottom;
    expect(caja()).toBe(0);
    const alto = Dimensions.get("screen").height;
    await act(async () => oyentes.keyboardWillChangeFrame!({ endCoordinates: { screenY: alto - 336, height: 336 } }));
    expect(caja()).toBe(336 - 34);
    expect(screen.getByText("abierto")).toBeTruthy();
    await act(async () => oyentes.keyboardWillHide!({ endCoordinates: { screenY: alto, height: 336 } }));
    expect(caja()).toBe(0);
    expect(screen.getByText("cerrado")).toBeTruthy();
  });

  it("los teclados de números traen «Listo»; los de letras no lo necesitan", async () => {
    await render(
      <>
        <Entrada valor="" keyboardType="number-pad" testID="cedula" />
        <Entrada valor="" tipo="telefono" testID="celular" />
        <Entrada valor="" testID="nombre" />
      </>,
    );
    expect(screen.getByTestId("cedula").props.inputAccessoryViewButtonLabel).toBe("Listo");
    expect(screen.getByTestId("celular").props.inputAccessoryViewButtonLabel).toBe("Listo");
    expect(screen.getByTestId("nombre").props.inputAccessoryViewButtonLabel).toBeUndefined();
  });
});
