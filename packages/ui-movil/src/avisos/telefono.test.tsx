import { act, render, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import { useRegistrarTelefono, type AvisosDelSistema, type RegistroDeTelefono } from "./telefono";

const sistema = (granted: boolean) => {
  const permiso = { granted };
  const avisos = {
    AndroidImportance: { HIGH: 4 },
    getPermissionsAsync: jest.fn(async () => permiso),
    getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[x]" })),
    setNotificationChannelAsync: jest.fn(async () => null),
  } as unknown as AvisosDelSistema;
  return { avisos, permiso };
};

function Prueba(p: RegistroDeTelefono) {
  useRegistrarTelefono(p);
  return null;
}

describe("useRegistrarTelefono", () => {
  let alCambiar: (e: string) => void;
  beforeEach(() => {
    jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, f: (e: string) => void) => {
      alCambiar = f;
      return { remove: jest.fn() };
    }) as never);
  });

  it("registra una vez el teléfono de la cuenta, y otra si entra otra persona", async () => {
    const registrar = jest.fn(async () => undefined);
    const p = { avisos: sistema(true).avisos, proyecto: "p-1", nombreCanal: "Avisos", registrar };
    const { rerender } = await render(<Prueba {...p} cuenta="laura" />);
    await waitFor(() => expect(registrar).toHaveBeenCalledWith("ExponentPushToken[x]", "ios"));
    await act(async () => alCambiar("active"));
    expect(registrar).toHaveBeenCalledTimes(1);
    await rerender(<Prueba {...p} cuenta="andres" />);
    await waitFor(() => expect(registrar).toHaveBeenCalledTimes(2));
  });

  it("sin permiso no pide el token; al darlo, sí", async () => {
    const registrar = jest.fn(async () => undefined);
    const { avisos, permiso } = sistema(false);
    await render(<Prueba avisos={avisos} proyecto="p-1" nombreCanal="Avisos" registrar={registrar} cuenta="laura" />);
    expect(avisos.getExpoPushTokenAsync).not.toHaveBeenCalled();
    permiso.granted = true;
    await act(async () => alCambiar("active"));
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sin sesión", { cuenta: null }],
    ["sin proyecto de Expo", { proyecto: undefined }],
    ["en Expo Go", { avisos: null }],
  ])("%s no hace nada", async (_, cambio) => {
    const registrar = jest.fn(async () => undefined);
    await render(<Prueba avisos={sistema(true).avisos} proyecto="p-1" cuenta="laura" nombreCanal="Avisos" registrar={registrar} {...cambio} />);
    await act(async () => undefined);
    expect(registrar).not.toHaveBeenCalled();
  });
});
