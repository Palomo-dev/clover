/** Lo que se valida y se manda al cortar, escribir como Clover, quitar y levantar. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ cortarEnVivo: vi.fn(), comentarEnVivo: vi.fn(), quitarComentarioEnVivo: vi.fn(), sinFaltaEnVivo: vi.fn(), levantarCorteEnVivo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (a: string) => { throw new Error(`redirige ${a}`); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }), set: vi.fn() }) }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => repo, fuenteDeDatos: () => "api" }));

import { cortarEnVivo, escribirComoClover, levantarCorte, quitarComentario, sinFalta } from "./envivo";

const forma = (x: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ id: "ev-1", volver: "/en-vivo/ev-1", ...x })) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const f of Object.values(repo)) f.mockResolvedValue({ ok: true, valor: { id: "ev-1" }, mensaje: "Listo." });
});

describe("cortar", () => {
  it("con un motivo de la lista no pide detalle", async () => {
    await expect(cortarEnVivo({}, forma({ motivo_codigo: "pago_por_fuera" }))).rejects.toThrow("redirige /en-vivo/ev-1");
    expect(repo.cortarEnVivo).toHaveBeenCalledWith("token", "ev-1", { codigo: "pago_por_fuera", detalle: "" });
  });

  it("sin motivo no se corta", async () => {
    expect(await cortarEnVivo({}, forma({}))).toMatchObject({ ok: false, campos: { motivo_codigo: "Elige un motivo de la lista." } });
    expect(repo.cortarEnVivo).not.toHaveBeenCalled();
  });

  it("«Otro motivo» pide 10 letras", async () => {
    expect(await cortarEnVivo({}, forma({ motivo_codigo: "otro", motivo_detalle: "   corto   " }))).toMatchObject({ ok: false, campos: { motivo_detalle: expect.stringContaining("10 letras") } });
    expect(repo.cortarEnVivo).not.toHaveBeenCalled();
    await expect(cortarEnVivo({}, forma({ motivo_codigo: "otro", motivo_detalle: "Muestra otra rifa" }))).rejects.toThrow("redirige");
    expect(repo.cortarEnVivo.mock.lastCall?.[2]).toEqual({ codigo: "otro", detalle: "Muestra otra rifa" });
  });

  it("el error del servidor se dice tal cual", async () => {
    repo.cortarEnVivo.mockResolvedValueOnce({ ok: false, error: "estado_invalido", mensaje: "Ese en vivo ya terminó." });
    expect(await cortarEnVivo({}, forma({ motivo_codigo: "ofende" }))).toMatchObject({ ok: false, mensaje: "Ese en vivo ya terminó." });
  });

  it("solo vuelve a En vivo", async () => {
    await expect(cortarEnVivo({}, forma({ motivo_codigo: "ofende", volver: "https://otro.sitio" }))).rejects.toThrow(/redirige \/en-vivo$/);
  });
});

describe("en la sala", () => {
  it("escribir como Clover manda el texto limpio", async () => {
    expect(await escribirComoClover("ev-1", "  Hola a todos  ")).toEqual({ ok: true, mensaje: "Listo.", detalle: { id: "ev-1" } });
    expect(repo.comentarEnVivo).toHaveBeenCalledWith("token", "ev-1", "Hola a todos");
  });

  it("vacío o muy largo no se manda", async () => {
    expect((await escribirComoClover("ev-1", "   ")).ok).toBe(false);
    expect((await escribirComoClover("ev-1", "a".repeat(201))).mensaje).toBe("Escribe máximo 200 caracteres.");
    expect(repo.comentarEnVivo).not.toHaveBeenCalled();
  });

  it("quitar, sin falta y levantar devuelven cómo quedó o la razón", async () => {
    expect((await quitarComentario("ev-1", 3)).detalle).toEqual({ id: "ev-1" });
    expect(repo.quitarComentarioEnVivo).toHaveBeenCalledWith("token", "ev-1", 3);
    expect((await sinFalta("ev-1")).ok).toBe(true);
    repo.levantarCorteEnVivo.mockResolvedValueOnce({ ok: false, error: "sin_permiso", mensaje: "Tú hiciste el corte. Lo tiene que revisar otra persona." });
    expect(await levantarCorte("ev-1")).toMatchObject({ ok: false, mensaje: "Tú hiciste el corte. Lo tiene que revisar otra persona." });
    expect((await levantarCorte("ev-1")).ok).toBe(true);
  });
});
