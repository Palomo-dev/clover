import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BotonIcono } from "../base/BotonIcono";
import { Cabecera } from "./Cabecera";

describe("Cabecera", () => {
  it("variante logo: firma de Clover y acciones", () => {
    render(<Cabecera variante="logo" acciones={<BotonIcono icono="buscar" etiqueta="Buscar" />} />);
    expect(screen.getByRole("banner")).toHaveClass("cl-cabecera", "cl-cabecera--marca");
    expect(screen.getByRole("img", { name: "Clover" })).toHaveClass("cl-cabecera__logo");
    expect(screen.getByRole("button", { name: "Buscar" }).parentElement).toHaveClass("cl-cabecera__acciones");
  });

  it("variante título: volver, título y subtítulo", async () => {
    const alVolver = vi.fn();
    render(<Cabecera titulo="Elige tus números" subtitulo="Moto Yamaha MT-03 2027" linea alVolver={alVolver} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Elige tus númerosMoto Yamaha MT-03 2027");
    expect(screen.getByRole("banner")).toHaveClass("cl-cabecera--linea");
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(alVolver).toHaveBeenCalledOnce();
  });

  it("cerrar en lugar de volver", () => {
    render(<Cabecera titulo="Boleto N.º 0427" alVolver={() => undefined} iconoVolver="cerrar" />);
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
  });

  it("variante grande: rótulo y título de 28", () => {
    render(<Cabecera variante="grande" rotulo="Boletos" titulo="Tus boletos" alVolver={() => undefined} />);
    const titulo = screen.getByRole("heading", { name: "Tus boletos" });
    expect(titulo).toHaveClass("cl-h2");
    expect(titulo.parentElement).toHaveClass("cl-cabecera-grande");
  });
});
