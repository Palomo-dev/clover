/** La conversación con el asistente contra el servidor: errores, reintento y cambios que solo se hacen al confirmar. */
import { act, renderHook } from "@testing-library/react-native";
import { ErrorRepositorio, crearRepositorioEjemplo, type MensajeAsistente, type RepositorioRifadores } from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { cambiarBorradorVideo, descartarBorradorVideo, leerBorradorVideo } from "@/estado/borradorVideo";
import { alCambiarBorrador } from "@/estado/cambioDeBorrador";
import { useConversacion, type Propuesta } from "@/pantallas/asistente/conversacion";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
const mockIr = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (r: unknown) => mockIr(r), dismissTo: (r: unknown) => mockIr(r) }, useFocusEffect: () => undefined }));

const respuesta: MensajeAsistente = { id: "M1", autor: "asistente", texto: "Vale como mínimo el 30 %.", bloques: [], sugerencias: [], instante: "2026-12-26T10:00:00-05:00" };
const cambio = (tipo: Propuesta["tipo"]) => ({ tipo, accionId: "AC-1", resumen: "Texto nuevo" }) as unknown as Propuesta;

async function abrir(c: Partial<RepositorioRifadores>) {
  const repo = { ...crearRepositorioEjemplo(), crearCharlaAsistente: jest.fn(() => Promise.resolve({ id: "CH-1" })), ...c } as unknown as RepositorioRifadores;
  const error = jest.fn();
  const h = await renderHook(() => useConversacion(null, error), { wrapper: ({ children }: { children: ReactNode }) => <ProveedorRepositorio repositorio={repo}>{children}</ProveedorRepositorio> });
  return { h, repo, error };
}
const clases = (h: { result: { current: ReturnType<typeof useConversacion> } }) => h.result.current.items.map((x) => x.k);

beforeEach(() => mockIr.mockClear());

describe("conversación con el asistente", () => {
  it("crea la conversación con el primer mensaje y no antes, y una sola vez", async () => {
    const { h, repo } = await abrir({ enviarAlAsistente: jest.fn(() => Promise.resolve(respuesta)) });
    expect(repo.crearCharlaAsistente).not.toHaveBeenCalled();
    await act(async () => h.result.current.preguntar("  ¿Cuánto debe valer el premio?  "));
    await act(async () => h.result.current.preguntar("¿Y las fotos?"));
    expect(repo.crearCharlaAsistente).toHaveBeenCalledTimes(1);
    expect(repo.enviarAlAsistente).toHaveBeenCalledWith("CH-1", "¿Cuánto debe valer el premio?", undefined);
    expect(clases(h)).toEqual(["propia", "mensaje", "propia", "mensaje"]);
  });

  it("sin red queda para reintentar; con mensaje del servidor lo dice tal cual", async () => {
    const enviar = jest
      .fn()
      .mockRejectedValueOnce(new ErrorRepositorio("red", "Sin conexión"))
      .mockResolvedValueOnce(respuesta);
    const { h } = await abrir({ enviarAlAsistente: enviar });
    await act(async () => h.result.current.preguntar("Hola"));
    const propia = h.result.current.items[0]!;
    expect(propia).toMatchObject({ k: "propia" });
    expect(propia.k === "propia" && propia.error).toBeTruthy();
    expect(h.result.current.esperando).toBe(false);
    await act(async () => h.result.current.reintentar(propia as never));
    expect(clases(h)).toEqual(["propia", "mensaje"]);
    expect((h.result.current.items[0] as { error?: unknown }).error).toBeUndefined();
  });

  it("la compra mínima la contesta la app, sin preguntarle al servidor", async () => {
    const enviar = jest.fn();
    const { h } = await abrir({ enviarAlAsistente: enviar });
    await act(async () => h.result.current.preguntar("¿Me conviene poner un mínimo de compra?"));
    expect(enviar).not.toHaveBeenCalled();
    expect(clases(h)).toEqual(["propia", "local"]);
  });

  it("aplica solo al confirmar, avisa que el borrador cambió y se puede deshacer", async () => {
    const confirmar = jest.fn(() => Promise.resolve({ donde: "rifa" as const, aviso: "Listo. Cambié la descripción.", puedeDeshacer: true }));
    const { h } = await abrir({ confirmarCambioAsistente: confirmar, deshacerCambioAsistente: jest.fn(() => Promise.resolve("Volvió a como estaba.")) });
    const cambio1 = jest.fn();
    const soltar = alCambiarBorrador(cambio1);
    expect(confirmar).not.toHaveBeenCalled();
    await act(async () => h.result.current.aplicar(cambio("sugerencia")));
    expect(h.result.current.resuelta("AC-1")).toBe(true);
    expect(h.result.current.usada("AC-1")).toBe(true);
    expect(h.result.current.items[0]).toMatchObject({ k: "aplicada", puedeDeshacer: true });
    await act(async () => h.result.current.deshacer("AC-1"));
    expect(h.result.current.deshecha("AC-1")).toBe(true);
    expect(h.result.current.usada("AC-1")).toBe(false);
    expect(cambio1).toHaveBeenCalledTimes(2);
    soltar();
  });

  it("si no se pudo aplicar no dice que quedó", async () => {
    const { h, error } = await abrir({ confirmarCambioAsistente: jest.fn(() => Promise.reject(new Error("x"))) });
    await act(async () => h.result.current.aplicar(cambio("factura")));
    expect(h.result.current.resuelta("AC-1")).toBe(false);
    expect(h.result.current.items).toEqual([]);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("el guion vuelve al video que se está armando, le cambia solo el texto y descartar no cambia nada", async () => {
    cambiarBorradorVideo({ archivo: { uri: "file:///moto.mp4", nombre: "moto.mp4" }, texto: "Antes" });
    const confirmar = jest.fn(() => Promise.resolve({ donde: "app" as const, aviso: "Listo.", puedeDeshacer: false }));
    const { h } = await abrir({ confirmarCambioAsistente: confirmar, descartarCambioAsistente: jest.fn(() => Promise.resolve()) });
    await act(async () => h.result.current.aplicar(cambio("guion")));
    expect(mockIr).toHaveBeenCalledWith({ pathname: "/videos/subir", params: { puesto: "AC-1" } });
    expect(h.result.current.usada("AC-1")).toBe(true);
    expect(leerBorradorVideo()).toMatchObject({ archivo: { uri: "file:///moto.mp4" }, texto: "Texto nuevo" });
    descartarBorradorVideo();
    await act(async () => h.result.current.descartar("AC-2"));
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(h.result.current.items.at(-1)).toMatchObject({ k: "texto", texto: "Listo. No cambié nada." });
    expect(h.result.current.usada("AC-2")).toBe(false);
  });
});
