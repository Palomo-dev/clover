/** Lo que se manda al corregir un video y al pedir otros pesos: solo lo que la persona cambió o confirmó. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ corregirPremioVideo: vi.fn(), corregirTipoVideo: vi.fn(), proponerPesos: vi.fn(), probarPesos: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (a: string) => { throw new Error(`redirige ${a}`); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }), set: vi.fn() }) }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => repo, fuenteDeDatos: () => "ejemplo" }));

import { corregirPremioVideo, corregirTipoVideo, probarPesos, proponerPesos } from "./servidor";

const forma = (x: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(x)) fd.set(k, v);
  return fd;
};
const base = { id: "VD-1", premio: "p-1", volver: "/videos?id=VD-1", aparece: "si", desde: "0:06", hasta: "0:12" };
const guardar = async (x: Record<string, string>) => {
  await expect(corregirPremioVideo({}, forma({ ...base, ...x }))).rejects.toThrow("redirige /videos?id=VD-1");
  return repo.corregirPremioVideo.mock.lastCall?.[3];
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const f of Object.values(repo)) f.mockResolvedValue({ ok: true, valor: undefined, mensaje: "Listo." });
});

describe("corregir el premio de un video", () => {
  it("lo que no se cambió no viaja", async () => {
    expect(await guardar({ producto: "nevera", producto_antes: "nevera", marca: "", marca_antes: "" })).toEqual({ aparece: true, desde: 6, hasta: 12 });
  });

  it("lo cambiado viaja y «No se sabe» va como null", async () => {
    expect(await guardar({ producto: "lavadora", producto_antes: "nevera", marca: "no_se_sabe", marca_antes: "lg" })).toEqual({ aparece: true, desde: 6, hasta: 12, producto: "lavadora", marca: null });
  });

  it("lo confirmado viaja aunque sea lo mismo", async () => {
    expect(await guardar({ producto: "nevera", producto_antes: "nevera", confirma: "producto" })).toMatchObject({ producto: "nevera" });
  });

  it("si no sale, también se puede decir qué es", async () => {
    expect(await guardar({ aparece: "no", producto: "lavadora", producto_antes: "" })).toEqual({ aparece: false, producto: "lavadora" });
  });

  it("el tipo de video no va con el premio", async () => {
    expect(await guardar({ formato: "prueba_en_uso" })).toEqual({ aparece: true, desde: 6, hasta: 12 });
  });
});

describe("corregir el tipo de video", () => {
  it("manda solo el video y el tipo", async () => {
    await expect(corregirTipoVideo({}, forma({ id: "VD-1", volver: "/videos?id=VD-1", formato: "prueba_en_uso" }))).rejects.toThrow("redirige /videos?id=VD-1");
    expect(repo.corregirTipoVideo.mock.lastCall?.slice(1)).toEqual(["VD-1", "prueba_en_uso"]);
    expect(repo.corregirPremioVideo).not.toHaveBeenCalled();
  });

  it("sin tipo no se guarda", async () => {
    expect(await corregirTipoVideo({}, forma({ id: "VD-1", formato: "" }))).toMatchObject({ ok: false, campos: { formato: "Elige el tipo de video." } });
    expect(repo.corregirTipoVideo).not.toHaveBeenCalled();
  });
});

describe("pedir otros pesos", () => {
  const pesos = { gusto: "30", cierra_pronto: "15", interesa: "15", nueva: "15", siguiendo: "15", variedad: "10", motivo_codigo: "otro", motivo_detalle: "x" };
  it("van los seis", async () => {
    await expect(proponerPesos({}, forma(pesos))).rejects.toThrow("redirige");
    expect(repo.proponerPesos.mock.lastCall?.[1]).toEqual({ gusto: 30, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 15, variedad: 10 });
  });
  it("la prueba va aparte del cambio", async () => {
    await expect(probarPesos({}, forma(pesos))).rejects.toThrow("redirige");
    expect(repo.probarPesos.mock.lastCall?.[1]).toMatchObject({ gusto: 30, siguiendo: 15 });
    expect(repo.proponerPesos).not.toHaveBeenCalled();
  });
  it("si no suman 100 no se piden", async () => {
    expect(await proponerPesos({}, forma({ ...pesos, siguiendo: "10" }))).toMatchObject({ ok: false, mensaje: "Los seis tienen que sumar 100." });
    expect(repo.proponerPesos).not.toHaveBeenCalled();
  });
});
