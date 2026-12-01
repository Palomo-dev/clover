import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FotoPremio } from "./FotoPremio";

describe("FotoPremio", () => {
  it("marcador gris decorativo con ícono de premio", () => {
    const { container } = render(<FotoPremio proporcion="4:3" etiqueta="FOTO DEL PREMIO" tamanoIcono={48} />);
    const foto = container.firstElementChild!;
    expect(foto).toHaveClass("cl-foto", "cl-foto--4x3");
    expect(foto).toHaveAttribute("aria-hidden", "true");
    expect(foto.querySelector("svg")).toHaveClass("cl-icono--48");
    expect(foto.querySelector(".cl-foto__nota")).toHaveTextContent("FOTO DEL PREMIO");
  });

  it("con imagen y alt deja de ser decorativa", () => {
    const { getByRole } = render(<FotoPremio imagen="/moto.jpg" alt="Moto Yamaha MT-03 azul" />);
    expect(getByRole("img", { name: "Moto Yamaha MT-03 azul" })).toBeInTheDocument();
  });
});
