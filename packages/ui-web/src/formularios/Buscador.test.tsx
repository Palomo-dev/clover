import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Buscador } from "./Buscador";

function Prueba(p: { alBuscar?: (v: string) => void; alFiltrar?: () => void; filtros?: number }) {
  const [v, setV] = useState("");
  return <Buscador etiqueta="Buscar rifas" valor={v} alCambiar={setV} {...p} />;
}

describe("Buscador", () => {
  it("busca con Enter, se borra y deja el foco en la caja", async () => {
    const alBuscar = vi.fn();
    render(<Prueba alBuscar={alBuscar} />);
    const caja = screen.getByRole("searchbox", { name: "Buscar rifas" });
    await userEvent.type(caja, "moto{Enter}");
    expect(alBuscar).toHaveBeenCalledWith("moto");
    await userEvent.click(screen.getByRole("button", { name: "Borrar la búsqueda" }));
    expect(caja).toHaveValue("");
    expect(caja).toHaveFocus();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("el botón de filtros dice cuántos hay puestos", async () => {
    const alFiltrar = vi.fn();
    render(<Prueba alFiltrar={alFiltrar} filtros={2} />);
    await userEvent.click(screen.getByRole("button", { name: "Filtros, 2 puestos" }));
    expect(alFiltrar).toHaveBeenCalledOnce();
  });
});
