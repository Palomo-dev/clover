/** Nuevo video: lo que se lleva hecho no se pierde, la portada sale del video y se envía completo. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ErrorRepositorio, crearRepositorioEjemplo, type RepositorioRifadores } from "@clover/datos-rifadores";
import SubirVideo from "../app/videos/subir";
import { olvidarFotos } from "@/datos/fotos";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { cambiarBorradorVideo, cerrarBorradorVideo, descartarBorradorVideo, leerBorradorVideo } from "@/estado/borradorVideo";
import { MiniaturaDePremio } from "@/locales";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
const mockRuta = { params: {} as Record<string, string>, push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  router: { push: (r: unknown) => mockRuta.push(r), back: () => mockRuta.back(), replace: (r: unknown) => mockRuta.replace(r), canGoBack: () => true },
  useLocalSearchParams: () => mockRuta.params,
  useFocusEffect: () => undefined,
  useIsFocused: () => true,
  useSegments: () => ["videos"],
}));
const mockCuadros = { fotos: [] as string[] };
jest.mock("@/datos/video", () => ({ cuadrosDeVideo: (_u: string, s: number[]) => Promise.resolve(mockCuadros.fotos.slice(0, s.length)) }));
jest.mock("@/datos/documentos", () => ({ ...jest.requireActual("@/datos/documentos"), aDataUrl: () => Promise.resolve("data:image/webp;base64,Zm90bw==") }));
jest.mock("@/flujos/f7/camara", () => ({ VistaCamara: () => null, VistaVideo: () => null }));

/** Un celular de mentira: lo que está en la caché se puede vaciar; lo de la app, no. */
const mockDisco = new Map<string, string>();
jest.mock("expo-file-system", () => {
  const unir = (p: unknown[]) => p.join("/");
  return {
    Paths: { cache: "cache", document: "doc" },
    File: class {
      uri: string;
      constructor(...p: unknown[]) {
        this.uri = unir(p);
      }
      get exists() {
        return mockDisco.has(this.uri);
      }
      create() {
        mockDisco.set(this.uri, "");
      }
      writeSync(t: string) {
        mockDisco.set(this.uri, t);
      }
      textSync() {
        return mockDisco.get(this.uri) ?? "";
      }
      copy(a: { uri: string }) {
        mockDisco.set(a.uri, mockDisco.get(this.uri) ?? "");
        return Promise.resolve();
      }
      delete() {
        mockDisco.delete(this.uri);
      }
    },
    Directory: class {
      uri: string;
      constructor(...p: unknown[]) {
        this.uri = unir(p);
      }
      get exists() {
        return [...mockDisco.keys()].some((k) => k.startsWith(this.uri));
      }
      create() {}
      delete() {
        for (const k of mockDisco.keys()) if (k.startsWith(this.uri)) mockDisco.delete(k);
      }
    },
  };
});

const VIDEO = { uri: "cache/moto.mov", nombre: "moto.mov", ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 40_000_000, tipo: "video/quicktime" };
const TEXTO = "Mira la moto que rifamos";

async function abrir(c: Partial<RepositorioRifadores> = {}) {
  const repo = { ...crearRepositorioEjemplo(), origen: "api", revisarVideoAntes: () => Promise.resolve({ cumplen: ["Está en vertical"], observaciones: [], porMirar: [], pie: "Lo aprueba una persona." }), ...c } as unknown as RepositorioRifadores;
  const v = await render(
    <ProveedorRepositorio repositorio={repo}>
      <SubirVideo />
    </ProveedorRepositorio>,
  );
  await act(async () => undefined);
  return { ...v, repo };
}
const imagenes = () => screen.container.queryAll((n) => n.type === "Image").map((n) => (n.props.source as { uri?: string } | undefined)?.uri);
const ponerVideo = () => act(async () => cambiarBorradorVideo({ archivo: VIDEO }));

beforeEach(() => {
  mockDisco.clear();
  mockDisco.set(VIDEO.uri, "el video");
  mockCuadros.fotos = Array.from({ length: 7 }, (_, i) => `cache/cuadro-${i}.jpg`);
  mockRuta.params = {};
  descartarBorradorVideo();
  mockRuta.push.mockClear();
});

describe("Nuevo video no pierde lo que se lleva hecho", () => {
  it("escribir la descripción no borra el video, y salir y volver tampoco", async () => {
    await ponerVideo();
    const { unmount } = await abrir();
    await fireEvent.changeText(screen.getByLabelText(/Texto/), TEXTO);
    expect(screen.getByDisplayValue(TEXTO)).toBeTruthy();
    expect(screen.queryByText("Graba o elige un video")).toBeNull();
    await unmount();
    await abrir();
    expect(screen.getByDisplayValue(TEXTO)).toBeTruthy();
    expect(screen.getByText("Cambiar video")).toBeTruthy();
  });

  it("sigue ahí aunque se cierre la app y el teléfono vacíe la caché", async () => {
    await ponerVideo();
    await act(async () => cambiarBorradorVideo({ texto: TEXTO, rifaId: "RF-00142", cuadro: 3 }));
    mockDisco.delete(VIDEO.uri);
    cerrarBorradorVideo();
    const b = leerBorradorVideo();
    expect(b).toMatchObject({ texto: TEXTO, rifaId: "RF-00142", cuadro: 3, archivo: { nombre: "moto.mov", duracionMs: 30000, tipo: "video/quicktime" } });
    expect(b.archivo?.uri).toMatch(/^doc\/video-sin-enviar\/.+\.mov$/);
    expect(mockDisco.get(b.archivo?.uri ?? "")).toBe("el video");
  });

  it("escribir no vuelve a copiar el video, y cambiarlo borra la copia anterior", async () => {
    const copias = () => [...mockDisco.keys()].filter((k) => k.startsWith("doc/") && !k.endsWith(".json"));
    await ponerVideo();
    for (const t of ["M", "Mi", "Mir"]) await act(async () => cambiarBorradorVideo({ texto: t }));
    expect(copias()).toHaveLength(1);
    mockDisco.set("cache/otro.mp4", "otro");
    await act(async () => cambiarBorradorVideo({ archivo: { ...VIDEO, uri: "cache/otro.mp4", nombre: "otro.mp4" } }));
    expect(copias().map((k) => mockDisco.get(k))).toEqual(["otro"]);
    descartarBorradorVideo();
    expect([...mockDisco.keys()].filter((k) => k.startsWith("doc/"))).toEqual([]);
  });

  it("salir ofrece guardarlo, y descartar sí lo borra", async () => {
    await ponerVideo();
    await abrir();
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    await fireEvent.press(screen.getByText("Guardar y salir"));
    expect(mockRuta.back).toHaveBeenCalled();
    expect(leerBorradorVideo().archivo).not.toBeNull();
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    await fireEvent.press(screen.getByText("Descartar"));
    expect(leerBorradorVideo().archivo).toBeNull();
  });

  it("corregir un video rechazado no reemplaza a otro sin preguntar", async () => {
    await ponerVideo();
    mockRuta.params = { texto: "El corregido" };
    await abrir();
    expect(screen.getByText("Tienes otro video sin enviar")).toBeTruthy();
    expect(leerBorradorVideo().archivo).not.toBeNull();
    await fireEvent.press(screen.getByText("Empezar la corrección"));
    expect(leerBorradorVideo()).toMatchObject({ archivo: null, texto: "El corregido" });
  });
});

describe("la portada y el envío", () => {
  it("la portada es un cuadro del video, se puede cambiar y es la que se envía", async () => {
    await ponerVideo();
    const subirVideo = jest.fn((v: { archivoVideo?: unknown; portadaImagen?: unknown }) => Promise.resolve({ id: "VD-9", titulo: TEXTO, estado: "En revisión", enviado: "2026-12-30", ...v }));
    await abrir({ subirVideo: subirVideo as never });
    await waitFor(() => expect(imagenes()).toContain("cache/cuadro-0.jpg"));
    await fireEvent.press(screen.getByLabelText("Cambiar la portada"));
    await fireEvent.press(screen.getAllByLabelText(/Cuadro del segundo/)[4]!);
    await fireEvent.changeText(screen.getByLabelText(/^Texto/), TEXTO);
    await act(async () => new Promise((r) => setTimeout(r, 700)));
    await fireEvent.press(screen.getByText("Enviar a revisión"));
    await waitFor(() => expect(subirVideo).toHaveBeenCalled());
    expect(subirVideo.mock.calls[0]![0]).toMatchObject({ archivoVideo: { uri: "cache/moto.mov", type: "video/quicktime" }, portadaImagen: { uri: "cache/cuadro-4.jpg", type: "image/jpeg" }, texto: TEXTO });
    await waitFor(() => expect(screen.getByText("Tu video está en revisión")).toBeTruthy());
    expect(leerBorradorVideo().archivo).toBeNull();
  });

  it("si no sale, el video y el texto siguen para reintentar", async () => {
    await ponerVideo();
    await act(async () => cambiarBorradorVideo({ texto: TEXTO }));
    await abrir({ subirVideo: () => Promise.reject(new ErrorRepositorio("red", "Sin conexión")) });
    await act(async () => new Promise((r) => setTimeout(r, 700)));
    await fireEvent.press(screen.getByText("Enviar a revisión"));
    await act(async () => undefined);
    expect(leerBorradorVideo()).toMatchObject({ texto: TEXTO, archivo: { nombre: "moto.mov" } });
  });
});

describe("la foto del premio", () => {
  const ver = async (pedir: jest.Mock, premio: { categoria: string; fotosRef?: string[] }) => {
    olvidarFotos();
    const repo = { ...crearRepositorioEjemplo(), leerFotoPremio: pedir } as unknown as RepositorioRifadores;
    await render(
      <ProveedorRepositorio repositorio={repo}>
        <MiniaturaDePremio premio={premio} lado={48} />
        <MiniaturaDePremio premio={premio} lado={48} />
      </ProveedorRepositorio>,
    );
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    return imagenes().length;
  };
  it("se ve la portada que subió el rifador y se pide una sola vez", async () => {
    const pedir = jest.fn(() => Promise.resolve(new Blob(["foto"], { type: "image/webp", lastModified: 0 })));
    expect(await ver(pedir, { categoria: "Motos", fotosRef: ["ARC-1", "ARC-2"] })).toBe(2);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(pedir).toHaveBeenCalledWith("ARC-1", expect.any(Number));
  });
  it("sin fotos, o si no llegan, queda el dibujo", async () => {
    const pedir = jest.fn(() => Promise.reject(new Error("sin red")));
    expect(await ver(pedir, { categoria: "Motos" })).toBe(0);
    expect(pedir).not.toHaveBeenCalled();
    expect(await ver(pedir, { categoria: "Motos", fotosRef: ["ARC-1"] })).toBe(0);
  });
});
