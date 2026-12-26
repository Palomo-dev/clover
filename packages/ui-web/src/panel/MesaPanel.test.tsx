import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AreaPanel, BarraLote, CabeceraPanel, ColaPanel, FilaCola, MesaPanel, Paginacion } from "./MesaPanel";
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
        <AreaPanel
          cabecera={<CabeceraPanel titulo="Revisión de rifas" descripcion="14 por revisar" alertas={5} alVerAlertas={() => undefined} />}
          cola={
            <ColaPanel etiqueta="Rifas por revisar">
              <FilaCola titulo="Moto Yamaha" detalle="RF-0001" dato="Hoy" elegida href="/rifas/1" />
              <FilaCola titulo="iPhone 17 Pro" alElegir={() => undefined} />
            </ColaPanel>
          }
        >
          <p>Detalle</p>
        </AreaPanel>
      </MesaPanel>,
    );
    const mesa = screen.getByRole("region", { name: "Revisión de rifas" });
    expect(mesa).toHaveClass("cl-mesa-panel");
    expect(mesa).not.toHaveClass("cl-mesa-panel--completa");
    expect(screen.getByRole("heading", { level: 1, name: "Revisión de rifas" })).toBeInTheDocument();
    expect(mesa).toHaveAttribute("data-cl-tema", "panel");
    expect(screen.getByText("14 por revisar")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Alertas, 5 sin ver" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Moto Yamaha/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "iPhone 17 Pro" })).not.toHaveAttribute("aria-current");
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
  it("marca la sección actual, agrupa con rótulos y dice las cuentas", () => {
    render(<MenuLateral secciones={secciones} activa="rifas" usuario={{ nombre: "Andrea Mejía", rol: "Revisora de rifas" }} />);
    const nav = screen.getByRole("navigation", { name: "Menú" });
    expect(nav).toHaveClass("cl-menu-lateral");
    expect(screen.getByRole("link", { name: /Revisión de rifas/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tablero" })).not.toHaveAttribute("aria-current");
    expect(screen.getAllByText("Operación")).toHaveLength(1);
    expect(screen.getByText("Dinero")).toBeInTheDocument();
    expect(nav).toHaveClass("cl-menu-lateral--panel");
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

describe("MenuLateral contraído", () => {
  it("conserva los nombres y se puede abrir", async () => {
    const alContraer = vi.fn();
    render(<MenuLateral secciones={secciones} activa="rifas" contraido alContraer={alContraer} apariencia="autoridad" />);
    expect(screen.getByRole("link", { name: "Perfiles 23 pendientes" })).toHaveAttribute("data-nombre", "Perfiles · 23 pendientes");
    const boton = screen.getByRole("button", { name: "Abrir menú", expanded: false });
    await userEvent.click(boton);
    expect(alContraer).toHaveBeenCalledWith(false);
  });
});

describe("BarraLote", () => {
  it("dice qué espera decisión y trae sus botones", () => {
    render(
      <BarraLote texto="2 cambios sin guardar">
        <button type="button">Guardar</button>
      </BarraLote>,
    );
    expect(screen.getByRole("group", { name: "2 cambios sin guardar" })).toContainElement(screen.getByRole("button", { name: "Guardar" }));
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
