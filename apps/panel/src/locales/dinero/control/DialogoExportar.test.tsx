// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));

import { DialogoExportar, errorRango } from "./DialogoExportar";

beforeAll(() => {
  // jsdom no trae <dialog> modal.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});
beforeEach(() => {
  replace.mockReset();
  refresh.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function dialogo(extra: Partial<Parameters<typeof DialogoExportar>[0]> = {}) {
  return render(
    <DialogoExportar
      titulo="¿Exportar la bitácora?"
      abierto
      hrefCerrar="/bitacora"
      accion="/bitacora/exportar"
      formatos={["csv", "pdf"]}
      desde="2026-12-01"
      hasta="2026-12-04"
      ayudaRango="Máximo 12 meses por exportación."
      casilla={{ texto: "Aplicar los filtros de la tabla", detalle: "Rifa: Todas · Usuario: Todos · Tipo de acción: Todas · Origen: Todos" }}
      filtros={[["tipo", "desembolso"]]}
      conteo="589 registros"
      {...extra}
    />,
  );
}

describe("errorRango", () => {
  it("valida formato, orden y máximo de 12 meses", () => {
    expect(errorRango("01/12/2026", "04/12/2026")).toBeNull();
    expect(errorRango("1-12-2026", "04/12/2026")).toBe("Escribe las fechas como DD/MM/AAAA.");
    expect(errorRango("05/12/2026", "04/12/2026")).toMatch(/«Desde» va antes de «Hasta»/);
    expect(errorRango("01/01/2025", "04/12/2026")).toBe("El rango supera 12 meses. Elige un rango más corto.");
    expect(errorRango("04/12/2025", "04/12/2026")).toBeNull();
  });
});

describe("DialogoExportar", () => {
  it("muestra formato, rango, casilla con los filtros y el conteo", () => {
    dialogo();
    expect(screen.getByRole("heading", { name: "¿Exportar la bitácora?" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "CSV" }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByLabelText("Desde") as HTMLInputElement).value).toBe("01/12/2026");
    expect((screen.getByRole("checkbox", { name: /^Aplicar los filtros de la tabla/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("589 registros. Máximo 12 meses por exportación.")).toBeTruthy();
  });

  it("con un rango de más de 12 meses muestra el error bajo el rango y no descarga", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    dialogo();
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "01/01/2025" } });
    fireEvent.click(screen.getByRole("button", { name: /Exportar/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("El rango supera 12 meses. Elige un rango más corto.");
    expect(screen.getByLabelText("Desde").getAttribute("aria-invalid")).toBe("true");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("descarga con el formato elegido y los filtros, cierra y refresca para el aviso", async () => {
    const fetch = vi.fn(async () => new Response("a;b", { headers: { "Content-Disposition": 'attachment; filename="bitacora.pdf"' } }));
    vi.stubGlobal("fetch", fetch);
    dialogo();
    fireEvent.click(screen.getByRole("radio", { name: "PDF" }));
    fireEvent.click(screen.getByRole("button", { name: /Exportar/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/bitacora", { scroll: false }));
    expect(refresh).toHaveBeenCalled();
    const url = String((fetch.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("/bitacora/exportar?");
    expect(url).toContain("formato=pdf");
    expect(url).toContain("desde=01%2F12%2F2026");
    expect(url).toContain("aplicar=si");
    expect(url).toContain("tipo=desembolso");
  });

  it("si el servidor niega la exportación, muestra su mensaje", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Tu rol no puede exportar la bitácora.", { status: 403 })));
    dialogo();
    fireEvent.click(screen.getByRole("button", { name: /Exportar/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("Tu rol no puede exportar la bitácora.");
    expect(replace).not.toHaveBeenCalled();
  });

  it("ofrece Excel y manda xlsx; un PDF muy largo muestra el mensaje del servidor y no culpa al rango", async () => {
    const mensaje = "Son 3.120 registros y en PDF caben 2.000. Expórtalo en Excel o acota las fechas.";
    const fetch = vi.fn(async () => new Response(mensaje, { status: 400 }));
    vi.stubGlobal("fetch", fetch);
    dialogo({ formatos: ["csv", "xlsx", "pdf"] });
    fireEvent.click(screen.getByRole("radio", { name: "Excel" }));
    fireEvent.click(screen.getByRole("button", { name: /Exportar/ }));
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
    expect(screen.getByLabelText("Desde").getAttribute("aria-invalid")).not.toBe("true");
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toContain("formato=xlsx");
  });

  it("en A12 permite elegir el reporte y bloquea la ficha sin rifa elegida", () => {
    dialogo({
      reportes: [
        { valor: "rifas", texto: "Rifas" },
        { valor: "ficha", texto: "Ficha completa de una rifa", bloqueo: "Elige una rifa en la tabla." },
      ],
      reporteInicial: "rifas",
      formatos: ["pdf", "csv"],
    });
    expect((screen.getByRole("radio", { name: "Rifas" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: /Ficha completa/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole("radio", { name: "PDF" }).getAttribute("aria-checked")).toBe("true");
  });
});
