import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Acciones, Datos, Detalle, Documentos, SoloLectura, ListaReglas, SugerenciaAsistente } from "./Detalle";
import { Cifra } from "./Cifra";

describe("Detalle", () => {
  it("es una región nombrada por su título, con su referencia", () => {
    render(
      <Detalle referencia="RF-0001 · Motos del Valle S.A.S." titulo="Moto Yamaha MT-03 2027" acciones={<Acciones><button>Aprobar</button></Acciones>}>
        <p>cuerpo</p>
      </Detalle>,
    );
    const detalle = screen.getByRole("region", { name: "Moto Yamaha MT-03 2027" });
    expect(detalle).toHaveClass("cl-detalle");
    expect(screen.getByText("RF-0001 · Motos del Valle S.A.S.")).toHaveClass("cl-detalle__referencia");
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
    await userEvent.click(screen.getByRole("button", { name: "Ver Factura" }));
    expect(alAbrir).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Ver Póliza" })).toHaveAttribute("href", "/poliza.pdf");
    expect(screen.getByText("Fotos (6)")).toBeInTheDocument();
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
  it("valor sin abreviar y cambio bueno en Verde Texto, nunca Verde Trébol", () => {
    render(<Cifra valor="$ 51.200.000" etiqueta="Ventas de la semana" cambio="+12 % frente a la semana pasada" cambioBueno />);
    expect(screen.getByText("$ 51.200.000")).toHaveClass("cl-cifra__valor");
    expect(screen.getByText("+12 % frente a la semana pasada")).toHaveClass("cl-texto-verde");
  });
});

describe("ListaReglas", () => {
  it("dice con palabras si cumple, no cumple o falta", () => {
    render(
      <ListaReglas
        reglas={[
          { clave: "a", texto: "El premio vale al menos el 40 %", estado: "cumple" },
          { clave: "b", texto: "La factura muestra el serial", estado: "no-cumple" },
          { clave: "c", texto: "Derechos pagados", estado: "falta" },
        ]}
      />,
    );
    expect(screen.getAllByRole("listitem").map((l) => l.lastChild?.textContent)).toEqual(["Cumple", "No cumple", "Falta"]);
  });
});

describe("SugerenciaAsistente", () => {
  it("siempre aclara que decide una persona", () => {
    render(<SugerenciaAsistente titulo="Pedir la factura con serial" confianza={82} />);
    expect(screen.getByText("Sugerencia del asistente · confianza 82 %")).toBeInTheDocument();
    expect(screen.getByText("Decide una persona. Esta sugerencia no cambia el estado.")).toBeInTheDocument();
  });
});
