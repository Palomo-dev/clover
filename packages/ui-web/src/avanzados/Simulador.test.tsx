import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Simulador, type CostoSimulador } from "./Simulador";
import { formatoNumero, formatoPesos, formatoPorcentaje } from "./formato";

const costos: CostoSimulador[] = [
  { etiqueta: "Derechos de explotación", valor: (ingresos) => ingresos * 0.14, detalle: "14 % de lo vendido" },
  { etiqueta: "Premio", valor: 32_000_000 },
  { etiqueta: "Póliza", valor: 400_000 },
];

describe("formato", () => {
  it("usa punto de miles, «$ » con espacio y menos tipográfico, sin abreviar", () => {
    expect(formatoPesos(80_000)).toBe("$ 80.000");
    expect(formatoPesos(32_000_000)).toBe("$ 32.000.000");
    expect(formatoPesos(-1_200_000)).toBe("−$ 1.200.000");
    expect(formatoPesos(0)).toBe("$ 0");
    expect(formatoNumero(1000)).toBe("1.000");
    expect(formatoPorcentaje(0.3833, 1)).toBe("38,3 %");
  });
});

describe("Simulador", () => {
  it("calcula ingresos, costos y utilidad en mono", () => {
    render(<Simulador precio={80_000} boletos={1_000} costos={costos} />);
    expect(screen.getByText("1.000 × $ 80.000")).toHaveClass("cl-mono");
    expect(screen.getByText("$ 80.000.000")).toBeInTheDocument();
    expect(screen.getByText("$ 11.200.000")).toBeInTheDocument();
    // 80.000.000 − 11.200.000 − 32.000.000 − 400.000
    expect(screen.getByRole("status")).toHaveTextContent("$ 36.400.000");
    expect(screen.getByText("Utilidad")).toBeInTheDocument();
  });

  it("cambia de escenario con un grupo de radio y flechas", async () => {
    const usuario = userEvent.setup();
    render(<Simulador precio={80_000} boletos={1_000} costos={costos} escenarios={[100, 60]} />);
    const grupo = screen.getByRole("radiogroup", { name: "Escenario de venta" });
    expect(grupo).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Si vende todo" })).toHaveAttribute("aria-checked", "true");
    screen.getByRole("radio", { name: "Si vende todo" }).focus();
    await usuario.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Si vende el 60 %" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Si vende el 60 %" })).toHaveFocus();
    expect(screen.getByText("600 × $ 80.000")).toBeInTheDocument();
    // 48.000.000 − 6.720.000 − 32.000.000 − 400.000
    expect(screen.getByRole("status")).toHaveTextContent("$ 8.880.000");
  });

  it("si pierde, avisa en negro con ícono y palabra, nunca en rojo", () => {
    const { container } = render(<Simulador precio={20_000} boletos={1_000} costos={costos} />);
    expect(screen.getByText("Pérdida")).toBeInTheDocument();
    const aviso = container.querySelector(".cl-aviso");
    expect(aviso).toHaveClass("cl-aviso--tinta");
    expect(aviso?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(aviso).toHaveTextContent(/pierdes \$ 15\.200\.000/);
    expect(container.querySelector(".cl-texto-error, .cl-campo__error")).toBeNull();
  });

  it("avisa si el premio no llega al 40 % del total emitido", () => {
    render(<Simulador precio={80_000} boletos={1_000} costos={[]} premio={30_000_000} minimoPremio={0.4} />);
    expect(screen.getByText("37,5 %")).toBeInTheDocument();
    expect(screen.getByText(/al menos el 40 % del total emitido/)).toBeInTheDocument();
    expect(screen.getByText("$ 32.000.000")).toHaveClass("cl-dato");
  });

  it("con alCambiar, precio y cantidad se editan con etiqueta y en mono", async () => {
    const alCambiar = vi.fn();
    function Envoltura() {
      const [v, setV] = useState({ precio: 80_000, boletos: 1_000 });
      return <Simulador {...v} costos={[]} alCambiar={(c) => { setV(c); alCambiar(c); }} />;
    }
    render(<Envoltura />);
    const precio = screen.getByLabelText("Precio del boleto");
    expect(precio).toHaveValue("80.000");
    await userEvent.clear(precio);
    await userEvent.type(precio, "100000");
    expect(alCambiar).toHaveBeenLastCalledWith({ precio: 100_000, boletos: 1_000 });
    expect(precio).toHaveValue("100.000");
    expect(screen.getByLabelText("Cantidad de boletos")).toHaveValue("1.000");
  });
});
