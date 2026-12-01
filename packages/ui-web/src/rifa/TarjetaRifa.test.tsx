import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Etiqueta } from "./Etiqueta";
import { TarjetaRifa } from "./TarjetaRifa";

const moto = {
  titulo: "Moto Yamaha MT-03 2027",
  precio: "$ 80.000",
  fechaSorteo: "15/01/2027",
  vendidos: 640,
  total: 1000,
};

describe("TarjetaRifa", () => {
  it("de lista: enlace con precio, fecha, progreso y sello", () => {
    render(<TarjetaRifa {...moto} href="/rifas/1" />);
    const enlace = screen.getByRole("link");
    expect(enlace).toHaveClass("cl-rifa");
    expect(enlace).toHaveAttribute("href", "/rifas/1");
    expect(screen.getByRole("heading", { level: 3, name: moto.titulo })).toHaveClass("cl-rifa__nombre");
    expect(screen.getByText("$ 80.000").parentElement).toHaveClass("cl-rifa__datos");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
    expect(screen.getByText("640 de 1.000")).toBeInTheDocument();
    expect(screen.getByText("5/5")).toHaveClass("cl-sello__cuenta");
    expect(enlace.querySelector(".cl-progreso")).toHaveClass("cl-progreso--fina");
  });

  it("con alPresionar es un botón", async () => {
    const alPresionar = vi.fn();
    render(<TarjetaRifa {...moto} alPresionar={alPresionar} etiqueta={<Etiqueta tono="neutra">Lotería de Bogotá</Etiqueta>} />);
    const boton = screen.getByRole("button");
    await userEvent.click(boton);
    expect(alPresionar).toHaveBeenCalledOnce();
    expect(screen.getByText("Lotería de Bogotá").parentElement).toHaveClass("cl-rifa__pie");
  });

  it("destacada: negativo, etiqueta verde con texto negro, cifras y compra", () => {
    render(<TarjetaRifa {...moto} destacada premio="$ 32.000.000" href="/rifas/1" />);
    const tarjeta = screen.getByRole("article");
    expect(tarjeta).toHaveClass("cl-rifa", "cl-rifa--destacada");
    expect(screen.getByText("Destacada")).toHaveClass("cl-etiqueta--ganador");
    expect(screen.getByText("$ 32.000.000").tagName).toBe("DD");
    const compra = screen.getByRole("link", { name: "Elegir números" });
    expect(compra).toHaveClass("cl-btn--compra");
    expect(tarjeta.querySelector(".cl-progreso")).not.toHaveClass("cl-progreso--fina");
  });

  it("sin sello si se pide", () => {
    render(<TarjetaRifa {...moto} sello={null} />);
    expect(screen.queryByText("5/5")).toBeNull();
  });
});
