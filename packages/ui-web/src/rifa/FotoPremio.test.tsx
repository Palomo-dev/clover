import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FotoPremio } from "./FotoPremio";

describe("FotoPremio", () => {
  it("marcador decorativo con ícono de premio", () => {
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

  it("sin foto: bloque Menta con Patrón Giro y el ícono de la categoría", () => {
    const { container } = render(<FotoPremio categoria="celular" />);
    const foto = container.firstElementChild;
    expect(foto).toHaveClass("cl-foto--marcador", "cl-bloque--menta");
    expect(foto?.querySelector(".cl-patron")).not.toBeNull();
    const premio = render(<FotoPremio />).container;
    const dibujo = (el: Element) => el.querySelector(".cl-foto__caja svg")?.innerHTML;
    expect(dibujo(container)).not.toBe(dibujo(premio));
  });

  it("con foto no pinta el marcador", () => {
    const { container } = render(<FotoPremio imagen="/moto.jpg" alt="Moto" categoria="celular" />);
    expect(container.firstElementChild).not.toHaveClass("cl-foto--marcador");
    expect(container.querySelector(".cl-patron")).toBeNull();
  });
});

describe("fotos del servidor", () => {
  const FOTO = "https://api.test/rifas/RF-1/premios/2/fotos/1";

  it("ofrece los tres tamaños y la baja cuando se acerca a la pantalla", () => {
    const { getByRole } = render(<FotoPremio imagen={FOTO} alt="Nevera" medida="64px" />);
    const img = getByRole("img", { name: "Nevera" });
    expect(img).toHaveAttribute("srcset", `${FOTO}?ancho=320 320w, ${FOTO}?ancho=800 800w, ${FOTO}?ancho=1600 1600w`);
    expect(img).toHaveAttribute("sizes", "auto, 64px");
    expect(img).toHaveAttribute("loading", "lazy");
  });

  it("la primera de la página va de una, y avisa si no cargó", () => {
    const fallos: number[] = [];
    const { getByRole } = render(<FotoPremio imagen={FOTO} alt="Nevera" prioritaria alFallar={() => fallos.push(1)} />);
    const img = getByRole("img", { name: "Nevera" });
    expect(img).toHaveAttribute("loading", "eager");
    fireEvent.error(img);
    expect(fallos).toEqual([1]);
  });
});
