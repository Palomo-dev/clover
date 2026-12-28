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

  it("los teclados de números no ponen un botón suelto encima", async () => {
    await render(
      <>
        <Entrada valor="" keyboardType="number-pad" testID="cedula" />
        <Entrada valor="" tipo="telefono" testID="celular" />
        <Entrada valor="" tipo="numero" keyboardType="number-pad" returnKeyType="search" testID="buscar" />
        <Entrada valor="" testID="nombre" />
      </>,
    );
    // iOS agrega la barra con «Done» si hay teclado de números y una tecla final o un texto para ella.
    for (const id of ["cedula", "celular", "buscar"]) {
      expect(screen.getByTestId(id).props.returnKeyType).toBeUndefined();
      expect(screen.getByTestId(id).props.inputAccessoryViewButtonLabel).toBeUndefined();
    }
    expect(screen.getByTestId("nombre").props.returnKeyType).toBe("done");
  });
});
