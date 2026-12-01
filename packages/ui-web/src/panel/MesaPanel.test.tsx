import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AreaPanel, ColaPanel, MesaPanel, Paginacion } from "./MesaPanel";
import { MenuLateral, type SeccionMenu } from "./MenuLateral";

const secciones: SeccionMenu[] = [
  { clave: "tablero", etiqueta: "Tablero", icono: "tablero" },
  { clave: "perfiles", etiqueta: "Perfiles", icono: "usuarios", cuenta: 23, grupo: "Operación" },
  { clave: "rifas", etiqueta: "Revisión de rifas", icono: "rifas", cuenta: 14, grupo: "Operación" },
  { clave: "finanzas", etiqueta: "Finanzas", icono: "finanzas", cuenta: 18, grupo: "Dinero" },
];

describe("MesaPanel", () => {
  it("es una región con nombre, con el menú y el área", () => {
    render(
      <MesaPanel etiqueta="Revisión de rifas" menu={<MenuLateral secciones={secciones} activa="rifas" />}>
        <AreaPanel detalle={<aside>Detalle</aside>}>
          <ColaPanel rotulo="Cola" titulo="Revisión de rifas" resumen="14 por revisar">
            <p>tabla</p>
          </ColaPanel>
        </AreaPanel>
      </MesaPanel>,
    );
    const mesa = screen.getByRole("region", { name: "Revisión de rifas" });
    expect(mesa).toHaveClass("cl-mesa-panel");
    expect(mesa).not.toHaveClass("cl-mesa-panel--completa");
    expect(screen.getByRole("heading", { level: 1, name: "Revisión de rifas" })).toBeInTheDocument();
    expect(screen.getByText("14 por revisar")).toHaveClass("cl-dato");
  });

  it("en la app real ocupa la ventana", () => {
    render(
      <MesaPanel etiqueta="Tablero" completa menu={null}>
        <p>x</p>
      </MesaPanel>,
    );
    expect(screen.getByRole("region", { name: "Tablero" })).toHaveClass("cl-mesa-panel--completa");
  });
});

describe("MenuLateral", () => {
  it("marca la sección actual, agrupa con rótulos y dice las cuentas en mono", () => {
    render(<MenuLateral secciones={secciones} activa="rifas" usuario={{ nombre: "Andrea Mejía", rol: "Revisora de rifas" }} />);
    const nav = screen.getByRole("navigation", { name: "Panel" });
    expect(nav).toHaveClass("cl-menu-lateral");
    expect(screen.getByRole("link", { name: /Revisión de rifas/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tablero" })).not.toHaveAttribute("aria-current");
    expect(screen.getAllByText("Operación")).toHaveLength(1);
    expect(screen.getByText("Dinero")).toHaveClass("cl-rotulo");
    expect(screen.getByRole("link", { name: "Perfiles 23 pendientes" })).toBeInTheDocument();
    expect(screen.getByText("AM")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("img", { name: "Clover" })).toHaveClass("cl-menu-lateral__logo");
  });

  it("llama a alCambiar sin navegar cuando la sección no tiene href", async () => {
    const alCambiar = vi.fn();
    render(<MenuLateral secciones={secciones} activa="rifas" alCambiar={alCambiar} />);
    await userEvent.click(screen.getByRole("link", { name: /Finanzas/ }));
    expect(alCambiar).toHaveBeenCalledWith("finanzas");
  });
});

describe("Paginacion", () => {
  it("deshabilita lo que no se puede y avisa el conteo", async () => {
    const alSiguiente = vi.fn();
    render(<Paginacion texto="1–8 de 14" alSiguiente={alSiguiente} />);
    expect(screen.getByRole("button", { name: "Página anterior" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(alSiguiente).toHaveBeenCalled();
    expect(screen.getByText("1–8 de 14")).toHaveAttribute("aria-live", "polite");
  });
});
