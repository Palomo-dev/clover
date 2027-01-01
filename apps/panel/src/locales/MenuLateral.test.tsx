// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Pendientes, Persona } from "@/datos/tipos/comun";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { MenuLateral } from "./MenuLateral";

vi.mock("next/navigation", () => ({ usePathname: () => "/rifas" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

const andrea: Persona = { clave: "agomez", nombre: "Andrea Gómez", iniciales: "AG", rol: "operaciones", rolTexto: "Operaciones" };
const pendientes: Pendientes = { A3: 23, A4: 14, A5: 9, A6: 3, A7: 18, A8: 6, A9: 11, A13: 37, A14: 21, A15: 5, A16: 12 };
const salir = async () => undefined;

beforeEach(() => {
  document.cookie = "clover_panel_menu=; Max-Age=0; path=/";
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(cleanup);

describe("menú lateral contraíble", () => {
  it("el botón es un botón con nombre y aria-expanded, y alterna el estado", () => {
    render(<MenuLateral persona={andrea} pendientes={pendientes} salir={salir} preferencia="abierto" permisos={PERMISOS_POR_ROL.operaciones} />);
    const boton = screen.getByRole("button", { name: "Contraer menú" });
    expect(boton.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(boton);
    const abrir = screen.getByRole("button", { name: "Abrir menú" });
    expect(abrir.getAttribute("aria-expanded")).toBe("false");
    expect(document.cookie).toContain("clover_panel_menu=contraido");
    expect(screen.getByRole("navigation", { name: "Panel" }).className).toContain("is-contraido");
  });

  it("contraído conserva el nombre accesible de cada enlace y los contadores", () => {
    render(<MenuLateral persona={andrea} pendientes={pendientes} salir={salir} preferencia="contraido" permisos={PERMISOS_POR_ROL.operaciones} />);
    expect(screen.getByRole("link", { name: /Revisión de rifas/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Perfiles/ }).textContent).toContain("23");
    // Todas menos Fiscalización, que Operaciones no puede abrir.
    expect(screen.getAllByRole("link")).toHaveLength(16);
  });

  it("cada rol ve solo las secciones que puede abrir", () => {
    const santiago: Persona = { clave: "smejia", nombre: "Santiago Mejía", iniciales: "SM", rol: "moderacion", rolTexto: "Moderación" };
    render(<MenuLateral persona={santiago} pendientes={{ ...pendientes, A3: 0, A4: 0 }} salir={salir} preferencia="abierto" permisos={PERMISOS_POR_ROL.moderacion} />);
    expect(screen.getAllByRole("link").map((x) => x.getAttribute("href"))).toEqual([
      "/tablero", "/reclamos", "/videos", "/reportes", "/sanciones", "/asistente", "/bitacora", "/configuracion",
    ]);
  });

  it("En vivo sale entre Sorteos y Sellado, con cuántos hay al aire, solo a quien lo puede ver", () => {
    const { rerender } = render(<MenuLateral persona={andrea} pendientes={{ ...pendientes, EV: 3 }} salir={salir} preferencia="abierto" permisos={[...PERMISOS_POR_ROL.operaciones, "en_vivo.ver"]} />);
    const rutas = screen.getAllByRole("link").map((x) => x.getAttribute("href"));
    expect(rutas.indexOf("/en-vivo")).toBeGreaterThan(rutas.indexOf("/sorteos"));
    expect(rutas.indexOf("/en-vivo")).toBe(rutas.indexOf("/sellado") - 1);
    expect(screen.getByRole("link", { name: /En vivo/ }).textContent).toContain("3");
    rerender(<MenuLateral persona={andrea} pendientes={{ ...pendientes, EV: 0 }} salir={salir} preferencia="abierto" permisos={[...PERMISOS_POR_ROL.operaciones, "en_vivo.ver"]} />);
    expect(screen.getByRole("link", { name: /En vivo/ }).textContent).not.toMatch(/\d/);
    rerender(<MenuLateral persona={andrea} pendientes={{ ...pendientes, EV: 3 }} salir={salir} preferencia="abierto" permisos={PERMISOS_POR_ROL.operaciones} />);
    expect(screen.queryByRole("link", { name: /En vivo/ })).toBeNull();
  });

  it("sin elección guardada, por debajo de 1440 queda contraído", () => {
    render(<MenuLateral persona={andrea} pendientes={pendientes} salir={salir} preferencia="auto" />);
    expect(screen.getByRole("button", { name: "Abrir menú" }).getAttribute("aria-expanded")).toBe("false");
  });
});
