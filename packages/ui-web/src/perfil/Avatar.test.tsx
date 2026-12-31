import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
  it("iniciales con nombre accesible; rifador con su marca", () => {
    render(<Avatar nombre="Motos del Valle S.A.S." tamano={72} rifador />);
    const avatar = screen.getByRole("img", { name: "Motos del Valle S.A.S." });
    expect(avatar).toHaveTextContent("MV");
    expect(avatar).toHaveClass("cl-avatar", "cl-avatar--l", "cl-avatar--rifador");
  });

  it("persona decorativa junto a su nombre", () => {
    const { container } = render(<Avatar nombre="Laura Restrepo" tamano={32} decorativo />);
    const avatar = container.firstElementChild!;
    expect(avatar).toHaveTextContent("LR");
    expect(avatar).toHaveClass("cl-avatar--s");
    expect(avatar).not.toHaveClass("cl-avatar--rifador");
    expect(avatar).toHaveAttribute("aria-hidden", "true");
  });

  it("si la foto no carga, quedan las iniciales", () => {
    const { container } = render(<Avatar nombre="Motos del Valle S.A.S." imagen="/perfiles/1/foto" rifador />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.firstElementChild!).toHaveTextContent("MV");
  });

  it("las iniciales se ven mientras la foto carga y se van cuando llega; una foto nueva se vuelve a pedir", () => {
    const { container, rerender } = render(<Avatar nombre="Motos del Valle S.A.S." imagen="/perfiles/1/foto?v=1" rifador />);
    const avatar = container.firstElementChild!;
    expect(avatar).toHaveTextContent("MV");
    fireEvent.load(container.querySelector("img")!);
    expect(avatar).not.toHaveTextContent("MV");
    rerender(<Avatar nombre="Motos del Valle S.A.S." imagen="/perfiles/1/foto?v=2" rifador />);
    expect(avatar).toHaveTextContent("MV");
    expect(container.querySelector("img")!.getAttribute("src")).toContain("v=2");
  });
});
