// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { imagenesDe, revisionDe } from "@/datos/api/comun";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { sePuedeComparar } from "@/datos/tipos/operacion";
import { ImagenesIdentidad, VisorComparar } from "./identidad";

afterEach(cleanup);

const llega = (estado: string, conRef = estado === "disponible") =>
  ["cedula_frente", "cedula_reverso", "selfie"].map((codigo) => ({ codigo, estado, referencia: conRef ? `ARC-${codigo}` : null, tomada: null }));

describe("Fotos de identidad", () => {
  it("con el servidor se ven las fotos de verdad, por la ruta del panel", () => {
    render(<ImagenesIdentidad imagenes={imagenesDe(llega("disponible"))} />);
    expect(screen.getAllByRole("img").map((x) => x.getAttribute("src"))).toEqual([
      "/rifas/archivo?ref=ARC-cedula_frente",
      "/rifas/archivo?ref=ARC-cedula_reverso",
      "/rifas/archivo?ref=ARC-selfie",
    ]);
    expect(document.querySelector(".pn-cedula, .pn-selfie")).toBeNull();
  });

  it("si no se puede ver, dice por qué y no deja comparar", () => {
    const borradas = imagenesDe(llega("borrada"));
    render(<ImagenesIdentidad imagenes={borradas} />);
    expect(screen.getAllByText(/Ya se borró/)).toHaveLength(3);
    expect(sePuedeComparar(borradas)).toBe(false);
    cleanup();
    render(<ImagenesIdentidad imagenes={imagenesDe(llega("reservada", true))} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getAllByText("Solo la ve quien revisa identidades.")).toHaveLength(3);
    cleanup();
    render(<ImagenesIdentidad imagenes={imagenesDe(undefined)} />);
    expect(screen.getByText(/videollamada/)).toBeTruthy();
  });

  it("una foto que no abre lo dice", () => {
    render(<ImagenesIdentidad imagenes={imagenesDe(llega("disponible"))} />);
    fireEvent.error(screen.getByAltText("Selfie en vivo"));
    expect(screen.getByText(/No pudimos abrir la foto/)).toBeTruthy();
  });

  it("el visor cambia de lado y acerca cada foto por aparte", () => {
    const { container } = render(<VisorComparar nombre="María Pérez" volver="/perfiles" imagenes={imagenesDe(llega("disponible"))} />);
    fireEvent.click(screen.getByRole("radio", { name: "Respaldo" }));
    expect(screen.getByAltText("Cédula · respaldo")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Acercar" })[0] as HTMLElement);
    const [cedula, selfie] = [...container.querySelectorAll<HTMLElement>(".pn-comparar__marco > span")];
    expect(cedula?.style.transform).toContain("scale(1.5)");
    expect(selfie?.style.transform).toContain("scale(1)");
    fireEvent.keyDown(container.querySelector(".pn-comparar__marco") as HTMLElement, { key: "ArrowRight" });
    expect(cedula?.style.transform).toContain("translate(-40px, 0px)");
  });

  it("los puntajes no se redondean hacia arriba", () => {
    const r = revisionDe({ codigo: "RA-1", razones: [], puntajes: [{ clave: "rostro", valor_pb: 9460, minimo_pb: 9500 }] });
    expect(r?.puntajes).toEqual([{ clave: "rostro", valor: 94, minimo: 95, cumple: false }]);
  });
});
