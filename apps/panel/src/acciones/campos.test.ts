/** El servidor nombra sus campos; la acción los pasa al nombre que tienen en el formulario, para que el error salga ahí. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ aprobarPerfil: vi.fn(), devolverRifa: vi.fn(), rechazarVideo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (a: string) => { throw new Error(`redirige ${a}`); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }), set: vi.fn() }) }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => repo, fuenteDeDatos: () => "ejemplo" }));

import { rechazarVideo } from "./moderacion";
import { aprobarPerfil, devolverRifa } from "./operacion";

const forma = (x: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(x)) fd.set(k, v);
  return fd;
};
const falla = (campo: string) => ({ ok: false, error: "motivo_requerido", mensaje: "Falta.", campo });

beforeEach(() => vi.clearAllMocks());

describe("el error queda en el campo del formulario", () => {
  it("aprobar un perfil", async () => {
    expect(await aprobarPerfil({}, forma({ id: "US-1" }))).toMatchObject({ ok: false, campos: { revision: "Marca que revisaste la cédula y la selfie." } });
    expect(repo.aprobarPerfil).not.toHaveBeenCalled();
    for (const [api, campo] of [["confirma_revision", "revision"], ["explicacion", "nota"], ["nota", "nota"], ["personas_distintas", "personas_distintas"]] as const) {
      repo.aprobarPerfil.mockResolvedValueOnce(falla(api));
      expect((await aprobarPerfil({}, forma({ id: "US-1", revision: "on" }))).campos).toEqual({ [campo]: "Falta." });
    }
  });

  it("devolver una rifa", async () => {
    repo.devolverRifa.mockResolvedValueOnce(falla("motivo_codigo"));
    expect((await devolverRifa({}, forma({ id: "RF-1" }))).campos).toEqual({ motivos: "Falta." });
    repo.devolverRifa.mockResolvedValueOnce(falla("motivo_detalle"));
    expect((await devolverRifa({}, forma({ id: "RF-1" }))).campos).toEqual({ motivo_detalle: "Falta." });
  });

  it("rechazar un video", async () => {
    repo.rechazarVideo.mockResolvedValueOnce(falla("motivos"));
    expect((await rechazarVideo({}, forma({ id: "VD-1" }))).campos).toEqual({ motivos: "Falta." });
    repo.rechazarVideo.mockResolvedValueOnce(falla("nota_rifador"));
    expect((await rechazarVideo({}, forma({ id: "VD-1" }))).campos).toEqual({ motivo_detalle: "Falta." });
  });
});
