import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { EstadoVacio } from "./EstadoVacio";

describe("EstadoVacio", () => {
  it("ícono en caja grande, título, texto y acción", () => {
    render(
      <EstadoVacio
        titulo="Aún no tienes boletos"
        detalle="Cuando compres, tus boletos aparecen aquí con la fecha del sorteo."
        accion={<Boton>Ver rifas</Boton>}
      />,
    );
    const titulo = screen.getByRole("heading", { level: 3, name: "Aún no tienes boletos" });
    expect(titulo).toHaveClass("cl-estado__titulo");
    expect(titulo.parentElement).toHaveClass("cl-estado");
    expect(titulo.parentElement!.querySelector(".cl-icono-caja--l svg")).toHaveClass("cl-icono--32");
    expect(titulo.parentElement!.querySelector(".cl-estado__patron")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Ver rifas" }).parentElement).toHaveClass("cl-grupo-botones");
  });
});
