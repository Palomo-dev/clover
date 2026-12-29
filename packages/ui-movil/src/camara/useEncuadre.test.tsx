import { act, renderHook } from "@testing-library/react-native";
import { recorteDelMarco, useEncuadre } from "./useEncuadre";

const mockBien = jest.fn(() => true);
jest.mock("./cedula", () => ({ cedulaEncuadrada: () => mockBien() }));
jest.mock("jpeg-js", () => ({ decode: () => ({ width: 240, height: 169, data: new Uint8Array(4) }) }));
const mockBorrar = jest.fn();
jest.mock("expo-file-system", () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      mockBorrar(this.uri);
    }
  },
}));
jest.mock("expo-image-manipulator", () => {
  const paso: Record<string, unknown> = { crop: () => paso, resize: () => paso, renderAsync: async () => ({ release: () => undefined, saveAsync: async () => ({ uri: "file:///chica.jpg", base64: "AAAA" }) }) };
  return { SaveFormat: { JPEG: "jpeg" }, ImageManipulator: { manipulate: () => paso } };
});

const area = { ancho: 402, alto: 700 };
const marco = { x: 24, y: 196, ancho: 354, alto: 223 };
const pasar = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

describe("mirar el encuadre", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockBien.mockReturnValue(true);
    mockBorrar.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it("recorta de la foto lo que se ve en el marco, sin salirse", () => {
    const { recorte, marco: m } = recorteDelMarco({ width: 2010, height: 3500 }, area, marco);
    expect(recorte).toEqual({ originX: 0, originY: 768, width: 2010, height: 1539 });
    expect(m).toEqual({ x: 120, y: 212, ancho: 1770 });
  });

  it("avisa, deja de avisar si la cédula se mueve y borra lo que miró", async () => {
    const takePictureAsync = jest.fn(async () => ({ uri: "file:///foto.jpg", width: 2010, height: 3500 }));
    const camara = { current: { takePictureAsync } };
    const { result, rerender } = await renderHook(({ activo }: { activo: boolean }) => useEncuadre({ camara, activo, area, marco }), { initialProps: { activo: true } });
    expect(result.current.encuadrada).toBe(false);
    await pasar(700);
    expect(result.current.encuadrada).toBe(true);
    expect(mockBorrar.mock.calls.flat()).toEqual(expect.arrayContaining(["file:///foto.jpg", "file:///chica.jpg"]));
    mockBien.mockReturnValue(false);
    await pasar(400);
    expect(result.current.encuadrada).toBe(false);
    await act(async () => result.current.soltar());
    const veces = takePictureAsync.mock.calls.length;
    await pasar(3000);
    expect(takePictureAsync).toHaveBeenCalledTimes(veces);
    await rerender({ activo: false });
  });

  it("si la cámara no deja, se rinde sin molestar", async () => {
    const takePictureAsync = jest.fn(async () => Promise.reject(new Error("ocupada")));
    const camara = { current: { takePictureAsync } };
    const { result } = await renderHook(() => useEncuadre({ camara, activo: true, area, marco }));
    await pasar(10_000);
    expect(takePictureAsync).toHaveBeenCalledTimes(5);
    expect(result.current.encuadrada).toBe(false);
  });
});
