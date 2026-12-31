// @vitest-environment jsdom
/** Tablero y Entregas cuando no queda nada pendiente (los datos de ejemplo siempre traen pendientes). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";

const entorno = vi.hoisted(() => ({ repo: null as unknown, token: "", sesion: null as unknown }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/tablero", redirect: vi.fn() }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => entorno.repo, fuenteDeDatos: () => "ejemplo" }));
vi.mock("@/locales/sesion", () => ({ exigirPantalla: async () => ({ token: entorno.token, sesion: entorno.sesion }) }));
vi.mock("@/acciones/operacion", () => ({ descartarAlerta: vi.fn(async () => ({})) }));
vi.mock("@/acciones/dinero", () => ({}));

import Tablero from "./page";
import Entregas from "../entregas/page";

let repo: ReturnType<typeof crearRepositorioEjemplo>;

beforeEach(async () => {
  repo = crearRepositorioEjemplo("produccion");
  const uno = await repo.ingresar("agomez", CONTRASENA_ENSAYO);
  if (!uno.ok) throw new Error(uno.mensaje);
  const dos = await repo.verificarCodigo(uno.valor.intento, CODIGO_ENSAYO);
  if (!dos.ok) throw new Error(dos.mensaje);
  Object.assign(entorno, { repo, token: dos.valor.token, sesion: await repo.sesion(dos.valor.token) });
});
afterEach(cleanup);

const vacio = { searchParams: Promise.resolve({}) };

describe("sin pendientes", () => {
  it("el Tablero lo dice y sigue mostrando los sorteos del día", async () => {
    const t = await repo.tablero(entorno.token);
    if (!t) throw new Error("sin tablero");
    const { primeroQueVence: _, ...cifras } = t.cifras;
    vi.spyOn(repo, "tablero").mockResolvedValue({
      ...t,
      colas: t.colas.map((c) => ({ ...c, pendientes: 0, vencenHoy: 0 })),
      cifras: { ...cifras, pendientes: 0, vencenHoy: 0, alertasAbiertas: 0, alertasDelAsistente: 0 },
      alertas: [],
    });
    render(await Tablero(vacio));
    expect(screen.getByText("Quedaste al día")).toBeTruthy();
    expect(screen.getByText("Nada vence hoy")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sorteos del día" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Pendientes por cola" })).toBeNull();
  });

  it("si algo vence hoy y no se sabe a qué hora, dice en qué cola", async () => {
    const t = await repo.tablero(entorno.token);
    if (!t) throw new Error("sin tablero");
    const { primeroQueVence: _, ...cifras } = t.cifras;
    const con = (vencen: Record<string, number>) =>
      vi.spyOn(repo, "tablero").mockResolvedValue({
        ...t,
        colas: t.colas.map((c) => ({ ...c, vencenHoy: vencen[c.cola] ?? 0 })),
        cifras: { ...cifras, vencenHoy: Object.values(vencen).reduce((a, b) => a + b, 0) },
      });
    con({ A3: 2 });
    render(await Tablero(vacio));
    expect(screen.getByText("En Perfiles")).toBeTruthy();
    expect(screen.queryByText("Nada vence hoy")).toBeNull();
    cleanup();
    con({ A3: 1, A14: 1 });
    render(await Tablero(vacio));
    expect(screen.getByText("En Perfiles y Reportes")).toBeTruthy();
    cleanup();
    con({ A3: 1, A4: 1, A14: 1 });
    render(await Tablero(vacio));
    expect(screen.getByText("En 3 colas")).toBeTruthy();
  });

  it("una cola que el rol no puede ver no muestra cifras, ni siquiera cero", async () => {
    const t = await repo.tablero(entorno.token);
    if (!t) throw new Error("sin tablero");
    vi.spyOn(repo, "tablero").mockResolvedValue({
      ...t,
      colas: t.colas.map((c) => (c.cola === "A7" ? { ...c, conAcceso: false, pendientes: 0, vencenHoy: 0, riesgoAlto: 0 } : c)),
    });
    render(await Tablero(vacio));
    const fila = screen.getByText("Finanzas").closest("tr") as HTMLElement;
    expect(fila.textContent).toContain("Sin acceso");
    expect(fila.textContent).not.toMatch(/\d/);
  });

  it("Entregas lo dice y explica cuándo llega la próxima", async () => {
    const r = await repo.colaEntregas(entorno.token, { pestana: "pendientes" });
    if (!r.ok) throw new Error(r.mensaje);
    vi.spyOn(repo, "colaEntregas").mockResolvedValue({ ...r, valor: { ...r.valor, filas: { ...r.valor.filas, elementos: [], total: 0 } } });
    render(await Entregas(vacio));
    expect(screen.getByText("Quedaste al día")).toBeTruthy();
    expect(screen.getByText("Las entregas empiezan cuando se confirma un sorteo.")).toBeTruthy();
  });
});
