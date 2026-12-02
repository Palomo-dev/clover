// @vitest-environment jsdom
/**
 * Coljuegos A-06 · una sola sesión por usuario. Si el servidor cerró la sesión porque la
 * misma persona abrió el panel en otro dispositivo (`401 SESION_REEMPLAZADA`), el panel
 * lleva a /ingreso?motivo=reemplazada y A1 lo avisa.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const estado = vi.hoisted(() => ({ motivo: null as "inactividad" | "reemplazada" | null, token: "tok-1" as string | null }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (estado.token ? { value: estado.token } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/datos", () => ({
  obtenerRepositorio: () => ({
    sesion: async () => null,
    motivoCierre: async () => estado.motivo,
  }),
}));
vi.mock("@/acciones/sesion", () => ({
  ingresar: vi.fn(),
  verificarCodigo: vi.fn(),
}));

import { sesionActual } from "./sesion";
import { Ingreso } from "./operacion/Ingreso";

beforeEach(() => {
  estado.motivo = null;
  estado.token = "tok-1";
});
afterEach(cleanup);

describe("A-06 · sesión reemplazada", () => {
  it("lleva a /ingreso?motivo=reemplazada cuando el servidor dice SESION_REEMPLAZADA", async () => {
    estado.motivo = "reemplazada";
    await expect(sesionActual()).rejects.toThrow("REDIRECT:/ingreso?motivo=reemplazada");
  });

  it("sigue llevando a /ingreso?motivo=inactividad por inactividad", async () => {
    estado.motivo = "inactividad";
    await expect(sesionActual()).rejects.toThrow("REDIRECT:/ingreso?motivo=inactividad");
  });

  it("sin motivo conocido, o desde la página de ingreso, no redirige", async () => {
    expect(await sesionActual()).toBeNull();
    estado.motivo = "reemplazada";
    expect(await sesionActual({ redirigirSiInactiva: false })).toBeNull();
  });

  it("A1 avisa «Abriste el panel en otro dispositivo»", () => {
    render(<Ingreso entorno="Ensayo" vista="usuario" inactividad={false} reemplazada ahora="04/12/2026 10:42" />);
    expect(screen.getByText(/Abriste el panel en otro dispositivo/)).toBeTruthy();
  });
});
