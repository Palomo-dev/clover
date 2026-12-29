// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { imagenesDe } from "@/datos/api/comun";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { porComparar, type CuentaRepetida } from "@/datos/tipos/operacion";
import { Luz, SemaforoRevision, sinColor } from "@/locales/servidor/Semaforo";
import { DialogoRechazarPerfil } from "./perfiles";
import { CuentasRepetidas, queHacer, VisorDosCuentas } from "./repetidas";

HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
afterEach(cleanup);

const fotos = (dueno: string) => imagenesDe(["cedula_frente", "cedula_reverso", "selfie"].map((codigo) => ({ codigo, estado: "disponible", referencia: `ARC-${dueno}-${codigo}` })));
const otra = (cambios: Partial<CuentaRepetida> = {}): CuentaRepetida => ({
  id: "US-200102", nombre: "Marta Ruiz", tipo: "rifador", documento: "terminada en 4050", ciudad: "Cali", creada: "2026-12-01T10:00:00-05:00", conPerfil: true,
  estado: "Verificada", rifas: 2, bloqueada: false, sancionada: false, coincide: ["cara"], cara: "misma", imagenes: fotos("otra"), ...cambios,
});

describe("Identidad repetida", () => {
  it("dice con quién coincide, en qué y deja comparar", () => {
    render(<CuentasRepetidas cuentas={[otra()]} hrefComparar={{ "US-200102": "/c" }} hrefPerfil={{ "US-200102": "/p" }} />);
    expect(screen.getByText("Coincide con otra cuenta")).toBeTruthy();
    expect(screen.getByText("Cara parecida")).toBeTruthy();
    expect(screen.getByText("2 rifas")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Comparar" }).getAttribute("href")).toBe("/c");
    expect(screen.getByRole("link", { name: "Ver su perfil" }).getAttribute("href")).toBe("/p");
  });

  it("sin coincidencias no pinta nada", () => {
    const { container } = render(<CuentasRepetidas cuentas={[]} hrefComparar={{}} hrefPerfil={{}} />);
    expect(container.textContent).toBe("");
  });

  it("cada caso dice qué puede ser", () => {
    expect(queHacer(otra({ coincide: ["documento"], cara: "otra" }))).toContain("usando la identidad de otra persona");
    expect(queHacer(otra({ coincide: ["documento", "cara"] }))).toContain("misma persona con dos cuentas");
    expect(queHacer(otra({ coincide: ["documento"], tipo: "comprador", cara: "sin_comparar" }))).toContain("comprador");
    expect(queHacer(otra({ distintas: { por: "Andrea Gómez", en: "2026-12-20T10:00:00-05:00" } }))).toBe("Andrea Gómez las comparó el 20/12/2026: son dos personas.");
  });

  it("solo pide comparar las caras que nadie ha mirado", () => {
    const vistas = otra({ distintas: { en: "2026-12-20T10:00:00-05:00" } });
    expect(porComparar([otra(), vistas, otra({ coincide: ["documento", "cara"] }), otra({ coincide: ["cuenta_bancaria"] })])).toHaveLength(1);
    expect(porComparar(undefined)).toEqual([]);
  });

  it("el visor pone la misma foto de las dos cuentas", () => {
    render(<VisorDosCuentas nombre="Lucía Ruiz" imagenes={fotos("suya")} otra={otra()} volver="/perfiles" />);
    const src = () => screen.getAllByRole("img").map((x) => x.getAttribute("src"));
    expect(src()).toEqual(["/rifas/archivo?ref=ARC-suya-selfie", "/rifas/archivo?ref=ARC-otra-selfie"]);
    fireEvent.click(screen.getByRole("radio", { name: "Cédula" }));
    expect(src()).toEqual(["/rifas/archivo?ref=ARC-suya-cedula_frente", "/rifas/archivo?ref=ARC-otra-cedula_frente"]);
  });

  it("rechazar por suplantación llega elegido, sin nuevo intento y avisa de la alerta", () => {
    render(<DialogoRechazarPerfil abierto hrefCerrar="/perfiles" accion={async () => ({})} id="US-1" nombre="Lucía Ruiz" intento={1} maximo={3} motivo="suplantacion" />);
    expect((screen.getByLabelText(/^Motivo/) as HTMLSelectElement).value).toBe("suplantacion");
    expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/Cumplimiento recibe una alerta/)).toBeTruthy();
    expect(screen.getByText("No pudimos confirmar que esta identidad sea tuya.")).toBeTruthy();
  });
});

describe("Semáforo en las listas", () => {
  it("lleva color y palabra, y sin revisión lo dice", () => {
    const { container } = render(<Luz revision={{ codigo: "RV-1", color: "amarillo", texto: "Hay una duda", accion: "a_una_persona", enObservacion: false, razones: [] }} />);
    expect(container.querySelector(".is-amarillo")?.textContent).toBe("Con duda");
    cleanup();
    render(<Luz />);
    expect(screen.getByText("Sin revisar")).toBeTruthy();
  });

  it("el detalle explica por qué no hay color", () => {
    render(<SemaforoRevision vacio={sinColor(false)} />);
    expect(screen.getByText("Se decidió sin la revisión automática.")).toBeTruthy();
  });
});
