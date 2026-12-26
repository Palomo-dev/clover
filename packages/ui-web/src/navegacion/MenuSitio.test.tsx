import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BarraSitio, MenuSitio, type SeccionSitio } from "./MenuSitio";

const secciones: SeccionSitio[] = [
  { clave: "rifas", etiqueta: "Rifas", icono: "rifas", href: "/rifas" },
  { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes", href: "/mensajes", insignia: 2 },
];
const secundarias: SeccionSitio[] = [{ clave: "verificar", etiqueta: "Verificar un boleto", icono: "verificado", href: "/verificar" }];
const inicio = { href: "/rifas", etiqueta: "Clover, ir a Rifas" };

describe("MenuSitio", () => {
  it("enlaza secciones y secundarias, marca la activa y lee la cuenta", () => {
    render(<MenuSitio secciones={secciones} secundarias={secundarias} activa="rifas" inicio={inicio} />);
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(nav).getByRole("link", { name: "Rifas" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Mensajes (2 sin leer)" })).toHaveAttribute("href", "/mensajes");
    expect(screen.getByRole("link", { name: "Verificar un boleto" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Clover, ir a Rifas" })).toHaveAttribute("href", "/rifas");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("se contrae y se abre con el mismo botón", async () => {
    const alContraer = vi.fn();
    const { rerender } = render(<MenuSitio secciones={secciones} inicio={inicio} alContraer={alContraer} />);
    const boton = screen.getByRole("button", { name: "Contraer menú" });
    expect(boton).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(boton);
    expect(alContraer).toHaveBeenCalledWith(true);
    rerender(<MenuSitio secciones={secciones} inicio={inicio} contraido alContraer={alContraer} />);
    expect(screen.getByRole("button", { name: "Abrir menú" })).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú" }));
    expect(alContraer).toHaveBeenLastCalledWith(false);
  });

  it("contraído conserva los nombres accesibles y asoma la burbuja con el foco", () => {
    const { container } = render(<MenuSitio secciones={secciones} inicio={inicio} contraido oscuro />);
    expect(screen.getByRole("navigation")).toHaveClass("is-contraido", "cl-menu-sitio--oscuro", "cl-negativo");
    fireEvent.focus(screen.getByRole("link", { name: "Rifas" }));
    expect(container.querySelector(".cl-menu-sitio__burbuja")).toHaveTextContent("Rifas");
    fireEvent.blur(screen.getByRole("link", { name: "Rifas" }));
    expect(container.querySelector(".cl-menu-sitio__burbuja")).toBeNull();
  });

  it("deja un lugar para el botón de crear de rifadores", () => {
    render(<MenuSitio secciones={secciones} inicio={inicio} encabezado={<a href="/crear">Crear</a>} />);
    expect(screen.getByRole("link", { name: "Crear" })).toBeInTheDocument();
  });
});

describe("Secciones sin dato y con acción", () => {
  it("la cuenta en null se ve como «—» y se lee «sin dato»", () => {
    const { container } = render(<MenuSitio secciones={[{ clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes", href: "/mensajes", insignia: null }]} inicio={inicio} />);
    expect(screen.getByRole("link", { name: "Mensajes (sin dato)" })).toBeInTheDocument();
    expect(container.querySelector(".cl-menu-sitio__insignia")).toHaveTextContent("—");
  });

  it("con alPresionar es un botón que abre algo, no un enlace", async () => {
    const abrir = vi.fn();
    render(<BarraSitio secciones={[...secciones, { clave: "crear", etiqueta: "Crear", icono: "mas", href: "/crear", accion: true, alPresionar: abrir }]} />);
    const boton = screen.getByRole("button", { name: "Crear" });
    expect(boton).toHaveClass("cl-barra-sitio__accion");
    await userEvent.click(boton);
    expect(abrir).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link", { name: "Crear" })).toBeNull();
  });
});

describe("BarraSitio", () => {
  it("las mismas secciones, sobre vidrio, con la acción sin nombre a la vista", () => {
    render(<BarraSitio secciones={[...secciones, { clave: "crear", etiqueta: "Crear", icono: "mas", href: "/crear", accion: true }]} activa="mensajes" apilada />);
    expect(screen.getByRole("navigation", { name: "Principal" })).toHaveClass("cl-vidrio--claro", "cl-barra-sitio--apilada");
    expect(screen.getByRole("link", { name: "Mensajes (2 sin leer)" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Crear" })).toHaveClass("cl-barra-sitio__accion");
  });
});
