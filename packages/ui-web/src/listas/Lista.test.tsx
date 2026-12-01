import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ElementoLista } from "./ElementoLista";
import { Lista } from "./Lista";

describe("Lista y ElementoLista", () => {
  it("filas que navegan con flecha y detalle", () => {
    render(
      <Lista sinLineaFinal>
        <ElementoLista icono="perfil" titulo="Datos personales" detalle="Laura Restrepo · laura.r" href="/perfil/datos" />
        <ElementoLista icono="reportar" titulo="Reclamos" detalle="Ningún caso abierto" href="/reclamos" />
      </Lista>,
    );
    const enlace = screen.getByRole("link", { name: "Datos personales Laura Restrepo · laura.r" });
    expect(enlace).toHaveClass("cl-lista__fila");
    expect(enlace.parentElement).toHaveClass("cl-lista", "cl-lista--sin-final");
    expect(enlace.querySelectorAll("svg")).toHaveLength(2);
  });

  it("botón con dato en mono", async () => {
    const alPresionar = vi.fn();
    render(<ElementoLista titulo="Boletos" dato="$ 160.000" alPresionar={alPresionar} />);
    await userEvent.click(screen.getByRole("button", { name: /Boletos/ }));
    expect(alPresionar).toHaveBeenCalledOnce();
    expect(screen.getByText("$ 160.000")).toHaveClass("cl-lista__dato");
  });
});
