import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BarraPestanas } from "./BarraPestanas";

describe("BarraPestanas", () => {
  it("compradores: cinco pestañas con la activa en aria-current", () => {
    render(<BarraPestanas conjunto="compradores" activa="rifas" insignias={{ mensajes: 3 }} />);
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(nav).toHaveClass("cl-tabbar", "cl-vidrio", "cl-vidrio--claro", "cl-vidrio--pildora");
    expect(nav).not.toHaveClass("cl-tabbar--fija");
    const botones = screen.getAllByRole("button");
    expect(botones.map((b) => b.textContent)).toEqual([
      "Descubrir",
      "Rifas",
      "Boletos",
      "Mensajes3 (3 sin leer)",
      "Perfil",
    ]);
    expect(screen.getByRole("button", { name: "Rifas" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("3", { selector: ".cl-tabbar__aviso" })).toHaveAttribute("aria-hidden", "true");
  });

  it("con la autoexclusión activa quedan cuatro y ninguna lleva a rifas", () => {
    render(<BarraPestanas conjunto="compradores-excluidos" activa="control" />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Boletos", "Mensajes", "Tu control", "Perfil"]);
    expect(screen.getByRole("button", { name: "Tu control" })).toHaveAttribute("aria-current", "page");
  });

  it("rifadores: el botón Crear lleva su caja", async () => {
    const alCambiar = vi.fn();
    render(<BarraPestanas conjunto="rifadores" activa="inicio" alCambiar={alCambiar} />);
    const crear = screen.getByRole("button", { name: "Crear" });
    expect(crear).toHaveClass("cl-tabbar__crear");
    expect(crear.querySelector(".cl-icono-caja")).not.toBeNull();
    await userEvent.click(crear);
    expect(alCambiar).toHaveBeenCalledWith("crear");
  });

  it("con enlaces son <a> y en negativo pasa a vidrio oscuro", () => {
    render(
      <BarraPestanas
        conjunto="compradores"
        activa="descubrir"
        negativo
        fija
        enlaces={{ descubrir: "/", rifas: "/rifas", boletos: "/boletos", mensajes: "/mensajes", perfil: "/perfil" }}
      />,
    );
    expect(screen.getByRole("navigation")).toHaveClass("cl-tabbar--negativo", "cl-vidrio--oscuro", "cl-tabbar--fija");
    expect(screen.getByRole("link", { name: "Descubrir" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Rifas" })).toHaveAttribute("href", "/rifas");
  });
});
