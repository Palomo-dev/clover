import { act, render, screen } from "@testing-library/react-native";
import { Dimensions, Keyboard, Platform, Text } from "react-native";
import { Entrada } from "../formularios/Entrada";
import { estilo } from "../utiles-prueba";
import { SobreTeclado, tapadoPorTeclado, useTecladoAbierto } from "./SobreTeclado";

const Estado = () => <Text>{useTecladoAbierto() ? "abierto" : "cerrado"}</Text>;

describe("cuánto tapa el teclado en Android", () => {
  afterEach(() => jest.restoreAllMocks());

  it("descuenta la barra de estado en las pantallas, no en las hojas, y no sube si el sistema ya encogió", () => {
    // Pantalla de 914 con teclado hasta 578 y barra de 24: la vista mide de 0 a 890.
    expect(tapadoPorTeclado({ y: 0, alto: 890, barra: 24, subido: 0, teclado: 578 })).toBe(336);
    expect(tapadoPorTeclado({ y: 0, alto: 914, barra: 0, subido: 0, teclado: 578 })).toBe(336);
    // Al cambiar de teclado con la vista ya subida, se cuenta desde donde estaba.
    expect(tapadoPorTeclado({ y: 0, alto: 554, barra: 24, subido: 336, teclado: 600 })).toBe(314);
    expect(tapadoPorTeclado({ y: 0, alto: 554, barra: 24, subido: 0, teclado: 578 })).toBe(0);
    expect(tapadoPorTeclado({ y: 0, alto: 0, barra: 24, subido: 0, teclado: 578 })).toBe(0);
  });

  it("escucha el teclado de Android", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const eventos: string[] = [];
    jest.spyOn(Keyboard, "addListener").mockImplementation(((evento: string) => {
      eventos.push(evento);
      return { remove: () => undefined };
    }) as never);
    await render(<SobreTeclado><Estado /></SobreTeclado>);
    expect(eventos).toEqual(expect.arrayContaining(["keyboardDidShow", "keyboardDidHide"]));
  });
});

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
