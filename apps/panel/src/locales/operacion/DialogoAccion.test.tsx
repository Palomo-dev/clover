// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EstadoAccion } from "@/acciones/estado";
import { CampoNota, CasillaDialogo } from "./CamposDialogo";
import { DialogoAccion } from "./DialogoAccion";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);

async function enviar(estado: EstadoAccion) {
  render(
    <DialogoAccion titulo="¿Aprobar este perfil?" abierto hrefCerrar="/perfiles" accion={async () => estado} ocultos={{ id: "US-1" }} textoBoton="Aprobar" tono="aprobar" campos={["nota", "revision"]}>
      <CampoNota id="n" etiqueta="Por qué apruebas" />
      <CasillaDialogo nombre="revision">Revisé la cédula y la selfie.</CasillaDialogo>
    </DialogoAccion>,
  );
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Aprobar" })));
}

describe("aprobar un perfil", () => {
  it("la casilla sin marcar se dice en la casilla y se va al marcarla", async () => {
    await enviar({ ok: false, mensaje: "Marca que revisaste.", campos: { revision: "Marca que revisaste." } });
    const casilla = screen.getByRole("checkbox");
    expect(casilla.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(casilla.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Marca que revisaste.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.click(casilla);
    expect(casilla.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("la nota corta se dice en la nota y se va al escribir", async () => {
    await enviar({ ok: false, mensaje: "Explica por qué.", campos: { nota: "Explica por qué." } });
    const nota = screen.getByLabelText(/Por qué apruebas/);
    expect(nota.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("checkbox").getAttribute("aria-invalid")).toBeNull();
    fireEvent.change(nota, { target: { value: "Lo llamé y es la misma persona." } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("un error de un campo que no está en el diálogo se dice junto a los botones", async () => {
    await enviar({ ok: false, mensaje: "Marca que son dos personas.", campos: { personas_distintas: "Marca que son dos personas." } });
    expect(screen.getByRole("alert").textContent).toBe("Marca que son dos personas.");
  });
});
