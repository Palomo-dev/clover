import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { GraficaBarras } from "./GraficaBarras";
import { GraficaLinea } from "./GraficaLinea";
import { escalaBonita } from "./graficas-comun";
import { formatoPesos } from "./formato";

const ventas = [
  { etiqueta: "24/11", valor: 2_400_000 },
  { etiqueta: "25/11", valor: 3_200_000 },
  { etiqueta: "26/11", valor: 6_400_000 },
  { etiqueta: "27/11", valor: 1_600_000 },
];

describe("escalaBonita", () => {
  it("redondea el tope a 1, 2, 2,5 o 5 × 10ⁿ", () => {
    expect(escalaBonita(6_400_000)).toEqual({ tope: 8_000_000, marcas: [0, 2_000_000, 4_000_000, 6_000_000, 8_000_000] });
    expect(escalaBonita(0).tope).toBe(1);
  });
});

describe("GraficaBarras", () => {
  it("es una figura con título; el dibujo se oculta y la tabla equivalente queda para lectores", () => {
    const { container } = render(<GraficaBarras titulo="Ventas por día" datos={ventas} formato={formatoPesos} nombreEje="Día" />);
    expect(screen.getByRole("figure", { name: "Ventas por día" })).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    const tabla = screen.getByRole("table", { name: "Ventas por día" });
    expect(tabla.parentElement).toHaveClass("cl-solo-lector");
    expect(within(tabla).getByRole("rowheader", { name: "26/11" })).toBeInTheDocument();
    expect(within(tabla).getByRole("cell", { name: "$ 6.400.000" })).toHaveClass("cl-dato");
  });

  it("muestra la tabla a pedido con un botón que dice si está abierta", async () => {
    render(<GraficaBarras titulo="Ventas por día" datos={ventas} />);
    const boton = screen.getByRole("button", { name: "Ver los datos en tabla" });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(boton);
    expect(screen.getByRole("button", { name: "Ocultar la tabla" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("table").parentElement).not.toHaveClass("cl-solo-lector");
  });

  it("solo la barra resaltada usa la clase verde y su valor va escrito, sin abreviar", () => {
    const { container } = render(<GraficaBarras titulo="Ventas" datos={ventas} resaltada={2} formato={formatoPesos} />);
    const barras = container.querySelectorAll(".cl-grafica__barra");
    expect(barras).toHaveLength(4);
    expect(container.querySelectorAll(".cl-grafica__barra.is-resaltada")).toHaveLength(1);
    expect(barras[2]).toHaveClass("is-resaltada");
    const valor = container.querySelector(".cl-grafica__valor");
    expect(valor?.textContent).toBe("$ 6.400.000");
    expect(container.querySelector(".cl-grafica__rejilla text")?.textContent).toBe("$ 0");
  });
});

describe("GraficaLinea", () => {
  const series = [
    { nombre: "Vendidos", resaltada: true, puntos: [{ etiqueta: "Sem 1", valor: 120 }, { etiqueta: "Sem 2", valor: 380 }, { etiqueta: "Sem 3", valor: 640 }] },
    { nombre: "Meta", puntos: [{ etiqueta: "Sem 1", valor: 250 }, { etiqueta: "Sem 2", valor: 500 }, { etiqueta: "Sem 3", valor: 750 }] },
  ];

  it("tabla con una columna por serie y leyenda que distingue por forma de trazo", () => {
    const { container } = render(<GraficaLinea titulo="Avance de ventas" series={series} nombreEje="Semana" tabla="visible" />);
    const tabla = screen.getByRole("table", { name: "Avance de ventas" });
    expect(within(tabla).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Semana", "Vendidos", "Meta"]);
    expect(within(tabla).getByRole("cell", { name: "640" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /tabla/ })).not.toBeInTheDocument();
    const lineas = container.querySelectorAll("polyline");
    expect(lineas[0]).not.toHaveAttribute("stroke-dasharray");
    expect(lineas[1]).toHaveAttribute("stroke-dasharray", "6 4");
    expect(container.querySelectorAll(".cl-grafica__punto.is-resaltado")).toHaveLength(1);
  });
});
