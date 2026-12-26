import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Bloque } from "./Bloque";
import { Boton } from "./Boton";
import { BotonIcono } from "./BotonIcono";
import { CifraMonumental } from "./CifraMonumental";
import { Vidrio } from "./Vidrio";

describe("Vidrio", () => {
  it("lleva el modo y la forma", () => {
    render(<Vidrio modo="oscuro" forma="circulo" data-testid="v" />);
    expect(screen.getByTestId("v")).toHaveClass("cl-vidrio", "cl-vidrio--oscuro", "cl-vidrio--circulo");
  });

  it("los botones sobre video son de vidrio oscuro y conservan su nombre", () => {
    render(<BotonIcono icono="compartir" etiqueta="Compartir" variante="sobre-video" />);
    expect(screen.getByRole("button", { name: "Compartir" })).toHaveClass("cl-vidrio--oscuro");
  });
});

describe("Bloque", () => {
  it("pone los papeles del tono y el patrón queda oculto para el lector", () => {
    render(<Bloque tono="trebol" patron data-testid="b">Premio</Bloque>);
    const bloque = screen.getByTestId("b");
    expect(bloque).toHaveClass("cl-bloque", "cl-bloque--trebol");
    expect(bloque.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(bloque.querySelectorAll(".cl-patron__acento")).toHaveLength(1);
  });
});

describe("CifraMonumental", () => {
  it("muestra la cifra completa y le dice al estilo cuánto mide", () => {
    render(<CifraMonumental valor="04270" etiqueta="Tu número" tamano="numero" data-testid="c" />);
    expect(screen.getByText("04270")).toBeInTheDocument();
    expect(screen.getByTestId("c").style.getPropertyValue("--cl-ancho-em")).toBe("3");
  });
});

describe("Boton destructivo y grande", () => {
  it("suman su clase", () => {
    render(<Boton variante="destructivo" grande>Eliminar la rifa</Boton>);
    expect(screen.getByRole("button", { name: "Eliminar la rifa" })).toHaveClass("cl-btn--destructivo", "cl-btn--grande");
  });
});
