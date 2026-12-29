// @vitest-environment jsdom
/** A16: lo que envía cada diálogo y cuándo se puede guardar una corrección. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BotonGuardar, CampoCorregida, DialogoEscalar, DialogoGuardar, DialogoGuardarTema, DialogoLimite, DialogoSinCambios, ProveedorCorreccion, RazonIgual } from "./asistente";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/asistente", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/acciones/moderacion", () => ({ guardarCorreccion: vi.fn(), escalarConversacion: vi.fn(), cerrarSinCambios: vi.fn(), cambiarLimite: vi.fn() }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(cleanup);

const base = { abierto: true, hrefCerrar: "/asistente", hrefDespues: "/asistente", id: "AS-1" };
const datos = () => new FormData(document.querySelector("form") as HTMLFormElement);
const marca = (nombre: string | RegExp) => screen.getByRole("checkbox", { name: nombre });

function Normal() {
  return (
    <ProveedorCorreccion inicial="Todos los números tienen la misma probabilidad." original="El 27 está de buenas.">
      <CampoCorregida editable confianza={86} />
      <BotonGuardar href="?accion=guardar" />
      <RazonIgual />
      <DialogoGuardar {...base} alias="laura.r" respondida="2026-12-04T08:25:00-05:00" seQuejo falla="por_suerte" />
    </ProveedorCorreccion>
  );
}

describe("respuesta corregida", () => {
  it("no se guarda si es igual a la original o está vacía", () => {
    render(<Normal />);
    const campo = screen.getByLabelText("Corregida · puedes editarla");
    expect(screen.getByRole("link", { name: "Guardar corrección" })).toBeTruthy();
    for (const texto of ["El 27 está de buenas. ", "  "]) {
      fireEvent.change(campo, { target: { value: texto } });
      expect(screen.queryByRole("link", { name: "Guardar corrección" })).toBeNull();
      expect(screen.getByText(/tiene que ser distinta de la original/)).toBeTruthy();
      expect(document.querySelector("form")).toBeNull();
    }
  });
});

describe("guardar", () => {
  it("envía el texto editado, las fallas y el aviso con la respuesta corregida", () => {
    render(<Normal />);
    fireEvent.change(screen.getByLabelText("Corregida · puedes editarla"), { target: { value: "Elige el que quieras." } });
    fireEvent.click(screen.getByLabelText("Tono o lenguaje"));
    const fd = datos();
    expect(fd.get("id")).toBe("AS-1");
    expect(fd.get("texto")).toBe("Elige el que quieras.");
    expect(fd.getAll("fallas")).toEqual(["por_suerte", "tono"]);
    expect(fd.get("enviar_aviso")).toBe("on");
    expect(String(fd.get("aviso"))).toMatch(/el 04\/12\/2026 a las 08:25[\s\S]*Gracias por avisarnos[\s\S]*Elige el que quieras\./);
  });

  it("sin aviso no manda mensaje; con el mensaje vacío no deja guardar", () => {
    render(<Normal />);
    const guardar = () => screen.getByRole<HTMLButtonElement>("button", { name: "Guardar" });
    fireEvent.change(screen.getByLabelText("Mensaje para laura.r"), { target: { value: " " } });
    expect(guardar().disabled).toBe(true);
    fireEvent.click(marca(/Avisarle a laura.r/));
    expect(guardar().disabled).toBe(false);
    expect(datos().has("aviso")).toBe(false);
  });

  it("en una respuesta automática, pausar cambia el título y el botón", () => {
    render(
      <ProveedorCorreccion inicial="Nueva" original="Vieja">
        <DialogoGuardarTema {...base} rifador="Tecno" tema="Números" reportante="diana.s" falla="por_suerte" />
      </ProveedorCorreccion>,
    );
    expect(screen.getByRole("button", { name: "Guardar y pausar" })).toBeTruthy();
    const fd = datos();
    expect([fd.get("pausar_tema"), fd.get("enviar_rifador"), fd.get("avisar_reportante")]).toEqual(["on", "on", "on"]);
    fireEvent.click(marca("Pausar el tema"));
    expect(screen.getByRole("heading", { name: "¿Guardar la corrección?" })).toBeTruthy();
    expect(datos().has("pausar_tema")).toBe(false);
  });
});

describe("los demás diálogos", () => {
  it("Reportes solo recibe respuestas automáticas", () => {
    const { rerender } = render(<DialogoEscalar {...base} automatica={false} />);
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(datos().get("destino")).toBe("dcardenas");
    rerender(<DialogoEscalar {...base} automatica />);
    expect(screen.getByRole("radio", { name: /Reportes/ })).toBeTruthy();
  });

  it("sin cambios: la explicación es opcional, menos con «Otro»", () => {
    render(<DialogoSinCambios {...base} />);
    const explica = () => document.querySelector<HTMLTextAreaElement>('[name="motivo_detalle"]')?.required;
    expect(explica()).toBe(false);
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "otro" } });
    expect(explica()).toBe(true);
  });

  it("límite: dice hasta cuándo y a cuánto vuelve", () => {
    render(<DialogoLimite {...base} alias="Tecno" limite={30_000} general={20_000} hasta="2026-12-31T12:00:00-05:00" />);
    expect(document.body.textContent?.replace(/\s/g, " ")).toContain("Aplica desde ahora hasta el 31/12/2026. Después vuelve a $ 20.000.");
    expect(String(datos().get("limite")).replace(/\D/g, "")).toBe("30000");
  });
});
