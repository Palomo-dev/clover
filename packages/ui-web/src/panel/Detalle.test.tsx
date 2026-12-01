import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Acciones, Datos, Detalle, Documentos, SoloLectura } from "./Detalle";
import { Cifra } from "./Cifra";

describe("Detalle", () => {
  it("es un complementario nombrado por su título, con referencia en mono", () => {
    render(
      <Detalle referencia="RF-0001 · Motos del Valle S.A.S." titulo="Moto Yamaha MT-03 2027" acciones={<Acciones><button>Aprobar</button></Acciones>}>
        <p>cuerpo</p>
      </Detalle>,
    );
    const detalle = screen.getByRole("complementary", { name: "Moto Yamaha MT-03 2027" });
    expect(detalle).toHaveClass("cl-detalle");
    expect(screen.getByText("RF-0001 · Motos del Valle S.A.S.")).toHaveClass("cl-dato");
    expect(screen.getByRole("group", { name: "Acciones" })).toHaveClass("cl-acciones");
  });
});

describe("Datos", () => {
  it("usa una lista de definiciones y pone en mono los valores de dato", () => {
    render(
      <Datos
        filas={[
          { etiqueta: "Valor del premio", valor: "$ 32.000.000", mono: true, nota: "40 % del total" },
          { etiqueta: "Lotería", valor: "Lotería de Medellín" },
        ]}
      />,
    );
    expect(screen.getAllByRole("term")).toHaveLength(2);
    expect(screen.getByText("$ 32.000.000")).toHaveClass("cl-dato");
    expect(screen.getByText("Lotería de Medellín")).not.toHaveClass("cl-dato");
    expect(screen.getByText("Valor del premio").tagName).toBe("DT");
  });
});

describe("Documentos", () => {
  it("cada evidencia que se abre es un botón con nombre", async () => {
    const alAbrir = vi.fn();
    render(
      <Documentos
        items={[
          { clave: "factura", nombre: "Factura", icono: "factura", alAbrir },
          { clave: "poliza", nombre: "Póliza", icono: "poliza", href: "/poliza.pdf" },
          { clave: "fotos", nombre: "Fotos (6)", icono: "imagen" },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir Factura" }));
    expect(alAbrir).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Abrir Póliza" })).toHaveAttribute("href", "/poliza.pdf");
    expect(screen.getByText("Fotos (6)").tagName).toBe("FIGCAPTION");
  });
});

describe("SoloLectura", () => {
  it("dice «Solo lectura» con ícono decorativo", () => {
    const { container } = render(<SoloLectura />);
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(container.firstChild).toHaveClass("cl-solo-lectura");
  });
});

describe("Cifra", () => {
  it("valor en mono sin abreviar y cambio bueno en Verde Texto, nunca Verde Trébol", () => {
    render(<Cifra valor="$ 51.200.000" etiqueta="Ventas de la semana" cambio="+12 % frente a la semana pasada" cambioBueno />);
    expect(screen.getByText("$ 51.200.000")).toHaveClass("cl-cifra__valor");
    expect(screen.getByText("+12 % frente a la semana pasada")).toHaveClass("cl-texto-verde");
  });
});
