/** Pantallas que piden cuenta, y qué pasa cuando el servidor deja de aceptar la sesión. */
import { ErrorDatos } from "@clover/datos-compradores";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { avisarSesionPerdida } from "@/datos/sesion-perdida";
import { useApp } from "@/estado/app";
import { SesionReemplazada } from "@/estado/SesionReemplazada";
import { conSesion } from "@/pantallas/cuenta/piezas";
import { limpiar, pintar, rutas } from "../f1/ayuda";
import { crearRepoPrueba } from "../utilidades";
import { repoCon } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

const Pantalla = conSesion(() => <Text>Mis cosas</Text>, "Aquí ves tus boletos.");
const Aviso = () => <Text testID="aviso">{String(useApp().sesion?.nombre ?? "sin sesión")}</Text>;

beforeEach(limpiar);

it("sin cuenta invita a ingresar y no intenta cargar nada", async () => {
  await pintar(<Pantalla />, { repositorio: crearRepoPrueba({ sesionIniciada: false }) });
  expect(await screen.findByText("Aquí ves tus boletos.")).toBeTruthy();
  expect(screen.queryByText("Mis cosas")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Ingresar" }));
  expect(rutas.push).toHaveBeenCalledWith("/ingreso");
});

it("con cuenta muestra la pantalla", async () => {
  await pintar(<Pantalla />);
  expect(await screen.findByText("Mis cosas")).toBeTruthy();
});

it("sin internet no dice que falta ingresar: deja reintentar", async () => {
  const sesion = jest.fn().mockRejectedValueOnce(new ErrorDatos("sin_conexion", "Sin conexión"));
  const base = repoCon();
  sesion.mockImplementation(base.sesion.bind(base));
  await pintar(<Pantalla />, { repositorio: Object.assign(base, { sesion }) });
  expect(await screen.findByText("No pudimos abrir tu cuenta")).toBeTruthy();
  expect(screen.queryByText("Ingresa a tu cuenta")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Intentar de nuevo" }));
  expect(await screen.findByText("Mis cosas")).toBeTruthy();
});

describe("el servidor deja de aceptar la sesión", () => {
  const abrir = async () => {
    await pintar(
      <>
        <Aviso />
        <SesionReemplazada />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId("aviso").props.children).not.toBe("sin sesión"));
  };

  it("si se abrió en otro dispositivo, lo dice y lleva a ingresar", async () => {
    await abrir();
    await act(async () => avisarSesionPerdida("reemplazada"));
    expect(screen.getByTestId("aviso").props.children).toBe("sin sesión");
    expect(await screen.findByText("Abriste Clover en otro dispositivo")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ingresar de nuevo" }));
    expect(rutas.push).toHaveBeenCalledWith("/ingreso");
  });

  it("si venció, quita la sesión sin hablar de otro dispositivo", async () => {
    await abrir();
    await act(async () => avisarSesionPerdida("vencida"));
    expect(screen.getByTestId("aviso").props.children).toBe("sin sesión");
    expect(screen.queryByText("Abriste Clover en otro dispositivo")).toBeNull();
  });
});
