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
    expect(screen.getByText("Verificada por Clover")).toBeInTheDocument();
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

  it("destacada: bloque Trébol, vertical, con el premio, y toda la tarjeta es el enlace", () => {
    render(<TarjetaRifa {...moto} destacada premio="$ 32.000.000" href="/rifas/1" />);
    const tarjeta = screen.getByRole("link");
    expect(tarjeta).toHaveClass("cl-rifa", "cl-rifa--vertical", "cl-rifa--destacada", "cl-bloque--trebol");
    expect(screen.getByText(/Premio de/)).toHaveTextContent("Premio de $ 32.000.000");
    expect(screen.getByText("Elegir")).toHaveAttribute("aria-hidden", "true");
  });

  it("del catálogo: cuándo, dónde se vende, compra mínima y cuántos quedan", () => {
    render(<TarjetaRifa {...moto} formato="vertical" faltan="Sortea en 23 días" alcance="Solo Medellín" minimo="Desde 5: $ 400.000" nivel="cinco" href="/rifas/1" />);
    for (const t of ["Sortea en 23 días", "Solo Medellín", "Desde 5: $ 400.000", "5 garantías", "360 disponibles", "por boleto"]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });

  it("sin sello si se pide", () => {
    render(<TarjetaRifa {...moto} sello={null} />);
    expect(screen.queryByText("Verificada por Clover")).toBeNull();
  });

  it("por defecto es fila; vertical muestra el precio por boleto y la fecha", () => {
    const { rerender } = render(<TarjetaRifa {...moto} href="/rifas/1" />);
    expect(screen.getByRole("link")).not.toHaveClass("cl-rifa--vertical");
    rerender(<TarjetaRifa {...moto} href="/rifas/1" formato="vertical" />);
    expect(screen.getByRole("link")).toHaveClass("cl-rifa", "cl-rifa--vertical");
    expect(screen.getByText("$ 80.000")).toHaveClass("cl-rifa__valor");
    expect(screen.getByText("Sortea el 15/01/2027")).toBeInTheDocument();
  });

  it("vertical como botón solo lleva contenido en línea", () => {
    render(<TarjetaRifa {...moto} boletos="1.000 boletos" foto={null} formato="vertical" alPresionar={() => undefined} />);
    const boton = screen.getByRole("button");
    expect(boton.querySelector("dl, h3, p, section")).toBeNull();
    expect(screen.getByText("$ 80.000")).toHaveClass("cl-rifa__valor");
  });

  it("con guardar, el botón queda fuera del enlace y cada uno hace lo suyo", async () => {
    const alGuardar = vi.fn();
    const alPresionar = vi.fn();
    const guardar = (
      <button type="button" aria-label="Guardar" onClick={alGuardar}>
        G
      </button>
    );
    const { rerender } = render(<TarjetaRifa {...moto} formato="vertical" href="/rifas/1" guardar={guardar} />);
    expect(screen.getByRole("article")).toHaveClass("cl-rifa--con-guardar");
    const enlace = screen.getByRole("link", { name: moto.titulo });
    expect(enlace).toHaveAttribute("href", "/rifas/1");
    expect(enlace).not.toContainElement(screen.getByRole("button", { name: "Guardar" }));
    rerender(<TarjetaRifa {...moto} formato="vertical" alPresionar={alPresionar} guardar={guardar} />);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(alGuardar).toHaveBeenCalledOnce();
    expect(alPresionar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: moto.titulo }));
    expect(alPresionar).toHaveBeenCalledOnce();
  });

  it("sin foto, el marcador usa el ícono de la categoría", () => {
    const dibujo = (el: Element) => el.querySelector(".cl-foto__caja svg")?.innerHTML;
    const a = render(<TarjetaRifa {...moto} categoria="celular" />).container;
    const b = render(<TarjetaRifa {...moto} />).container;
    expect(dibujo(a)).toBeDefined();
    expect(dibujo(a)).not.toBe(dibujo(b));
  });

  it("la foto, sea lo que sea, va dentro del hueco que impone la proporción", () => {
    const { container, rerender } = render(<TarjetaRifa {...moto} formato="vertical" foto={<img src="/alta.jpg" alt="Moto azul" />} />);
    expect(screen.getByRole("img", { name: "Moto azul" }).parentElement).toHaveClass("cl-rifa__foto");
    rerender(<TarjetaRifa {...moto} formato="vertical" foto={<svg viewBox="0 0 10 40" />} />);
    expect(container.querySelector("svg")?.parentElement).toHaveClass("cl-rifa__foto");
    rerender(<TarjetaRifa {...moto} destacada />);
    expect(container.querySelector(".cl-foto")?.parentElement).toHaveClass("cl-rifa__foto");
  });

  it("«catalogo»: compacta, con el sello al pie; destacada, el Trébol va en el bloque de la derecha", () => {
    const { container, rerender } = render(
      <TarjetaRifa titulo="Nevera" precio="$ 10.000" fechaSorteo="15/01/2027" vendidos={450} total={1000} formato="catalogo" href="/r/1" guardar={<button type="button">Guardar</button>} />,
    );
    const tarjeta = container.firstElementChild!;
    expect(tarjeta).toHaveClass("cl-rifa--catalogo", "cl-rifa--con-guardar");
    expect(tarjeta).not.toHaveClass("cl-rifa--vertical");
    expect(tarjeta.querySelector(".cl-rifa__cuerpo")!.lastElementChild!.querySelector(".cl-sello")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Nevera" })).toHaveAttribute("href", "/r/1");
    rerender(<TarjetaRifa titulo="Nevera" precio="$ 10.000" fechaSorteo="15/01/2027" formato="catalogo" destacada href="/r/1" />);
    expect(container.firstElementChild).toHaveClass("cl-rifa--ancha");
    expect(container.firstElementChild).not.toHaveClass("cl-bloque--trebol");
    expect(container.querySelector(".cl-rifa__cuerpo")).toHaveClass("cl-bloque--trebol");
    expect(screen.getByText("Elegir números")).toBeInTheDocument();
  });
});
