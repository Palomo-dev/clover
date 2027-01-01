import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { abrirPasarela } from "@/datos/repositorio";

jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(), dismissBrowser: jest.fn(async () => ({ type: "dismiss" })) }));

const abrir = WebBrowser.openBrowserAsync as jest.Mock;

describe("la ventana de pago", () => {
  beforeEach(() => jest.clearAllMocks());

  it("se abre encima de la app, sin esperar a que la cierren, y se cierra al tener el resultado", async () => {
    abrir.mockReturnValue(new Promise(() => undefined)); // en iPhone no termina mientras esté abierta
    const afuera = jest.spyOn(Linking, "openURL");
    const cerrar = await abrirPasarela("https://pagos.prueba/p");
    expect(abrir).toHaveBeenCalledWith("https://pagos.prueba/p", expect.anything());
    expect(afuera).not.toHaveBeenCalled();
    expect(WebBrowser.dismissBrowser).not.toHaveBeenCalled();
    cerrar?.();
    expect(WebBrowser.dismissBrowser).toHaveBeenCalledTimes(1);
  });

  it("si no abre, lo dice: la pantalla muestra que no se pudo pagar", async () => {
    abrir.mockRejectedValue(new Error("no abre"));
    await expect(abrirPasarela("https://pagos.prueba/p")).rejects.toThrow("no abre");
  });
});
