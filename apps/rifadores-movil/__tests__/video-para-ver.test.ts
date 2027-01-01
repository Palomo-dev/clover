/** El video que se baja para verlo: guardarlo toma un rato y no se puede abrir antes. */
import { olvidarVideo, videoParaVer } from "@/datos/video";

jest.mock("@/datos/documentos", () => ({ aDataUrl: () => Promise.resolve("data:video/mp4;base64,Q09NUExFVE8=") }));
jest.mock("expo-video", () => ({}));
jest.mock("expo-image-manipulator", () => ({}));
const mockDisco = new Map<string, string>();
jest.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  File: class {
    uri: string;
    constructor(...p: unknown[]) {
      this.uri = p.join("/");
    }
    get exists() {
      return mockDisco.has(this.uri);
    }
    create() {
      mockDisco.set(this.uri, "");
    }
    async write(t: string) {
      await new Promise((r) => setTimeout(r, 20));
      mockDisco.set(this.uri, t);
    }
    async move(a: { uri: string }) {
      mockDisco.set(a.uri, mockDisco.get(this.uri) ?? "");
      mockDisco.delete(this.uri);
    }
    delete() {
      mockDisco.delete(this.uri);
    }
  },
}));

const traer = jest.fn(() => Promise.resolve({} as Blob));

beforeEach(() => {
  mockDisco.clear();
  traer.mockClear();
});

it("entrega el video cuando ya está completo", async () => {
  const uri = await videoParaVer("VD-00010", traer);
  expect(uri).toMatch(/\.mp4$/);
  expect(mockDisco.get(uri)).toBe("Q09NUExFVE8=");
  expect([...mockDisco.keys()]).toEqual([uri]);
});

it("la segunda vez no lo baja, y si no abrió lo vuelve a traer", async () => {
  await videoParaVer("VD-00010", traer);
  await videoParaVer("VD-00010", traer);
  expect(traer).toHaveBeenCalledTimes(1);
  olvidarVideo("VD-00010");
  await videoParaVer("VD-00010", traer);
  expect(traer).toHaveBeenCalledTimes(2);
});

it("uno que quedó a medias se trae de nuevo", async () => {
  mockDisco.set("cache/video-VD-00010-completo.parte", "Q09N");
  const uri = await videoParaVer("VD-00010", traer);
  expect(traer).toHaveBeenCalledTimes(1);
  expect(mockDisco.get(uri)).toBe("Q09NUExFVE8=");
});
