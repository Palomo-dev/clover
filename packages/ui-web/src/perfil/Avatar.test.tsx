import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
  it("iniciales con nombre accesible; rifador con esquina ganadora", () => {
    render(<Avatar nombre="Motos del Valle S.A.S." tamano={72} rifador />);
    const avatar = screen.getByRole("img", { name: "Motos del Valle S.A.S." });
    expect(avatar).toHaveTextContent("MV");
    expect(avatar).toHaveClass("cl-avatar", "cl-avatar--l", "cl-avatar--rifador");
  });

  it("persona redonda y decorativa junto a su nombre", () => {
    const { container } = render(<Avatar nombre="Laura Restrepo" tamano={32} decorativo />);
    const avatar = container.firstElementChild!;
    expect(avatar).toHaveTextContent("LR");
    expect(avatar).toHaveClass("cl-avatar--s");
    expect(avatar).not.toHaveClass("cl-avatar--rifador");
    expect(avatar).toHaveAttribute("aria-hidden", "true");
  });
});
