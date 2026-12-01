import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Boton } from "./Boton";
import { BotonIcono } from "./BotonIcono";

describe("Boton", () => {
  it("es un botón cl-btn con type=button", async () => {
    const alClic = vi.fn();
    render(<Boton onClick={alClic}>Ver la rifa</Boton>);
    const boton = screen.getByRole("button", { name: "Ver la rifa" });
    expect(boton).toHaveClass("cl-btn");
    expect(boton).toHaveAttribute("type", "button");
    await userEvent.click(boton);
    expect(alClic).toHaveBeenCalledOnce();
  });

  it("la compra va en verde con texto negro (nunca blanco) y el total en mono", () => {
    render(
      <Boton variante="compra" dato="$ 160.000">
        Pagar
      </Boton>,
    );
    const boton = screen.getByRole("button", { name: "Pagar $ 160.000" });
    expect(boton).toHaveClass("cl-btn--compra");
    expect(boton.getAttribute("style")).toBeNull();
    expect(screen.getByText("$ 160.000")).toHaveClass("cl-btn__dato");
  });

  it("con href es un enlace", () => {
    render(
      <Boton href="/rifas" variante="secundario" icono="compartir">
        Compartir
      </Boton>,
    );
    const enlace = screen.getByRole("link", { name: "Compartir" });
    expect(enlace).toHaveAttribute("href", "/rifas");
    expect(enlace).toHaveClass("cl-btn", "cl-btn--secundario");
    expect(enlace.querySelector("svg")).toHaveClass("cl-icono--20");
  });

  it("deshabilitado no responde", async () => {
    const alClic = vi.fn();
    render(
      <Boton deshabilitado onClick={alClic}>
        Reservar
      </Boton>,
    );
    const boton = screen.getByRole("button", { name: "Reservar" });
    expect(boton).toBeDisabled();
    await userEvent.click(boton);
    expect(alClic).not.toHaveBeenCalled();
  });

  it("cargando anuncia el estado y no responde", async () => {
    const alClic = vi.fn();
    render(
      <Boton cargando onClick={alClic}>
        Pagar
      </Boton>,
    );
    const boton = screen.getByRole("button", { name: /Pagar.*cargando/ });
    expect(boton).toHaveAttribute("aria-busy", "true");
    await userEvent.click(boton);
    expect(alClic).not.toHaveBeenCalled();
  });

  it("bloque ocupa el ancho", () => {
    render(<Boton bloque>Elegir números</Boton>);
    expect(screen.getByRole("button")).toHaveClass("cl-btn--bloque");
  });
});

describe("BotonIcono", () => {
  it("tiene nombre accesible y área de 48 (cl-btn-icono)", () => {
    render(<BotonIcono icono="atras" etiqueta="Volver" />);
    const boton = screen.getByRole("button", { name: "Volver" });
    expect(boton).toHaveClass("cl-btn-icono");
    expect(boton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("variante tinta y presionado", () => {
    render(<BotonIcono icono="guardar" etiqueta="Guardar" variante="tinta" presionado />);
    const boton = screen.getByRole("button", { name: "Guardar" });
    expect(boton).toHaveClass("cl-btn-icono--tinta");
    expect(boton).toHaveAttribute("aria-pressed", "true");
  });
});
