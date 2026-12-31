// @vitest-environment jsdom
/** Diálogos del servidor: campos que dependen de otro, errores en su campo y el buscador de archivos. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { EstadoAccion } from "@/acciones/comun";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn() }) }));

import { DialogoAprobarConPruebas } from "./DialogoAprobarConPruebas";
import { DialogoServidor, type CampoServidor } from "./DialogoServidor";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
beforeEach(() => replace.mockClear());
afterEach(cleanup);

const campos: CampoServidor[] = [
  { nombre: "mismo", tipo: "opciones", etiqueta: "Es el mismo premio", valor: "si", opciones: [{ valor: "si", texto: "Sí, el mismo" }, { valor: "no", texto: "No, uno equivalente" }] },
  { nombre: "por_que", tipo: "area", etiqueta: "Por qué es equivalente", si: { campo: "mismo", valor: "no" } },
  { nombre: "archivo", tipo: "archivo", etiqueta: "Cotización" },
] as CampoServidor[];
const falla = (campo: string, mensaje: string) => async (): Promise<EstadoAccion> => ({ ok: false, mensaje, campos: { [campo]: mensaje } });
const dialogo = (accion: () => Promise<EstadoAccion>) =>
  render(<DialogoServidor titulo="Subir la cotización" abierto hrefCerrar="/respaldos" accion={accion} ocultos={{ id: "RC-1" }} textoBoton="Guardar" campos={campos} />);

describe("DialogoServidor", () => {
  it("un campo condicionado sale solo con su opción", () => {
    dialogo(async () => ({}));
    expect(screen.queryByLabelText(/Por qué es equivalente/)).toBeNull();
    fireEvent.click(screen.getByLabelText("No, uno equivalente"));
    expect(screen.getByLabelText(/Por qué es equivalente/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Sí, el mismo"));
    expect(screen.queryByLabelText(/Por qué es equivalente/)).toBeNull();
  });

  it("el error sale en su campo; si ese campo no está a la vista, sale al pie", async () => {
    dialogo(falla("por_que", "Explica por qué."));
    fireEvent.click(screen.getByLabelText("No, uno equivalente"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.getByLabelText(/Por qué es equivalente/).getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getAllByText("Explica por qué.")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Sí, el mismo"));
    expect(screen.getAllByText("Explica por qué.")).toHaveLength(1);
  });

  it("al corregir el campo se va su error", async () => {
    dialogo(falla("por_que", "Explica por qué."));
    fireEvent.click(screen.getByLabelText("No, uno equivalente"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.getByLabelText(/Por qué es equivalente/).getAttribute("aria-invalid")).toBe("true"));
    fireEvent.change(screen.getByLabelText(/Por qué es equivalente/), { target: { value: "Es el mismo modelo." } });
    expect(screen.getByLabelText(/Por qué es equivalente/).getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Explica por qué.")).toBeNull();
  });

  it("cerrar el buscador de archivos no cierra el diálogo; Escape sí", () => {
    const { container } = dialogo(async () => ({}));
    fireEvent(container.querySelector("input[type=file]") as Element, new Event("cancel", { bubbles: true }));
    expect(replace).not.toHaveBeenCalled();
    fireEvent(container.querySelector("dialog") as Element, new Event("cancel", { cancelable: true }));
    expect(replace).toHaveBeenCalledWith("/respaldos", { scroll: false });
  });
});

describe("aprobar lo que la revisión frenó", () => {
  const abrir = (frenada: boolean, accion = falla("explicacion", "Explica con al menos 20 caracteres.")) =>
    render(<DialogoAprobarConPruebas titulo="¿Aprobar esta rifa?" detalle="x" abierto hrefCerrar="/rifas" accion={accion} ocultos={{ id: "RF-1" }} comprobaciones={[]} frenada={frenada} />);

  it("pide la explicación y pone el error en su campo", async () => {
    abrir(true);
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    await waitFor(() => expect(screen.getByLabelText(/Por qué la apruebas/).getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getAllByText("Explica con al menos 20 caracteres.")).toHaveLength(1);
  });

  it("si no la frenó, no la pide", () => {
    abrir(false);
    expect(screen.queryByLabelText(/Por qué la apruebas/)).toBeNull();
  });
});
