/** El token de sesión: solo en el almacén cifrado, y cerrar sesión lo borra. */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { almacenToken, CLAVE_TOKEN } from "@/datos/token";

jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItem: jest.fn(() => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const seguro = SecureStore as jest.Mocked<typeof SecureStore>;
const enFila = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => jest.clearAllMocks());

describe("token en el teléfono", () => {
  it("lo lee una vez del almacén cifrado al arrancar", () => {
    seguro.getItem.mockReturnValueOnce("guardado");
    const a = almacenToken();
    expect(a.token()).toBe("guardado");
    expect(a.token()).toBe("guardado");
    expect(seguro.getItem).toHaveBeenCalledTimes(1);
    expect(seguro.getItem).toHaveBeenCalledWith(CLAVE_TOKEN, expect.objectContaining({ keychainAccessible: 6 }));
  });

  it("al ingresar lo guarda y al salir lo borra, en ese orden aunque guardar demore", async () => {
    const orden: string[] = [];
    let soltar = () => {};
    seguro.setItemAsync.mockImplementationOnce(() => new Promise((r) => (soltar = () => (orden.push("guardar"), r()))));
    seguro.deleteItemAsync.mockImplementationOnce(async () => void orden.push("borrar"));
    const a = almacenToken();
    a.guardarToken("nuevo");
    a.guardarToken(null);
    expect(a.token()).toBeNull();
    await enFila();
    expect(orden).toEqual([]);
    soltar();
    await enFila();
    expect(orden).toEqual(["guardar", "borrar"]);
    expect(seguro.deleteItemAsync).toHaveBeenCalledWith(CLAVE_TOKEN, expect.anything());
  });

  it("si el almacén falla, la sesión dura en memoria y no va a otro lado ni a un registro", async () => {
    const consola = (["log", "info", "warn", "error"] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    seguro.getItem.mockImplementationOnce(() => {
      throw new Error("sin llavero");
    });
    seguro.setItemAsync.mockRejectedValueOnce(new Error("sin llavero"));
    const a = almacenToken();
    expect(a.token()).toBeNull();
    a.guardarToken("secreto");
    await enFila();
    expect(a.token()).toBe("secreto");
    consola.forEach((c) => {
      expect(c).not.toHaveBeenCalled();
      c.mockRestore();
    });
    /* La fila sigue viva después de un fallo: cerrar sesión borra. */
    a.guardarToken(null);
    await enFila();
    expect(seguro.deleteItemAsync).toHaveBeenCalledTimes(1);
  });

  it("en el teléfono no toca `localStorage`", async () => {
    expect(Platform.OS).not.toBe("web");
    const setItem = jest.fn();
    Object.defineProperty(globalThis, "localStorage", { value: { setItem, getItem: jest.fn(), removeItem: jest.fn() }, configurable: true });
    almacenToken().guardarToken("secreto");
    await enFila();
    expect(setItem).not.toHaveBeenCalled();
    Reflect.deleteProperty(globalThis, "localStorage");
  });
});
