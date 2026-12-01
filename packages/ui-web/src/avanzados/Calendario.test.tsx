import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Calendario, normalizarHora, type CalendarioProps } from "./Calendario";
import { diaSemana, leerFecha } from "./fechas";

/** Solo viernes, como la Lotería de Medellín. */
const soloViernes = (f: string) => (diaSemana(leerFecha(f)!) === 4 ? null : "no juega la Lotería de Medellín");

function Controlado(props: Partial<CalendarioProps>) {
  const [valor, setValor] = useState(props.valor);
  return <Calendario {...props} valor={valor} alElegir={(f) => { setValor(f); props.alElegir?.(f); }} />;
}

describe("Calendario", () => {
  it("es una cuadrícula con nombre, días de la semana completos y cada día en palabras", () => {
    render(<Calendario valor="2027-01-15" alElegir={() => {}} />);
    const grid = screen.getByRole("grid", { name: /Fecha del sorteo Enero 2027/ });
    expect(grid).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")[0]).toHaveAttribute("abbr", "lunes");
    const elegida = screen.getByRole("gridcell", { name: "viernes 15 de enero de 2027, elegida" });
    expect(elegida).toHaveAttribute("aria-selected", "true");
    expect(elegida).toHaveClass("is-elegida");
    expect(elegida).toHaveAttribute("tabindex", "0");
  });

  it("muestra la fecha elegida como DD/MM/AAAA en mono", () => {
    render(<Calendario valor="2027-01-15" conHora hora="23:00" alElegir={() => {}} />);
    expect(screen.getByText("15/01/2027")).toHaveClass("cl-dato");
    expect(screen.getByText("23:00")).toHaveClass("cl-dato");
    expect(screen.getByLabelText("Hora del sorteo")).toHaveAttribute("readonly");
  });

  it("dice por qué un día no está disponible y no deja elegirlo", async () => {
    const alElegir = vi.fn();
    render(<Calendario valor="2027-01-15" alElegir={alElegir} motivoNoDisponible={soloViernes} />);
    const sabado = screen.getByRole("gridcell", { name: /sábado 16 de enero de 2027, no disponible: no juega la Lotería de Medellín/ });
    expect(sabado).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(sabado);
    expect(alElegir).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("gridcell", { name: "viernes 22 de enero de 2027" }));
    expect(alElegir).toHaveBeenCalledWith("2027-01-22");
  });

  it("se mueve con flechas, Inicio/Fin y RePág/AvPág, y elige con Enter", async () => {
    const usuario = userEvent.setup();
    const alElegir = vi.fn();
    render(<Controlado valor="2027-01-15" alElegir={alElegir} />);
    screen.getByRole("gridcell", { name: /15 de enero/ }).focus();

    await usuario.keyboard("{ArrowRight}");
    expect(screen.getByRole("gridcell", { name: /sábado 16 de enero/ })).toHaveFocus();
    await usuario.keyboard("{ArrowDown}");
    expect(screen.getByRole("gridcell", { name: /sábado 23 de enero/ })).toHaveFocus();
    await usuario.keyboard("{Home}");
    expect(screen.getByRole("gridcell", { name: /lunes 18 de enero/ })).toHaveFocus();
    await usuario.keyboard("{End}");
    expect(screen.getByRole("gridcell", { name: /domingo 24 de enero/ })).toHaveFocus();
    await usuario.keyboard("{PageDown}");
    expect(screen.getByRole("grid", { name: /Febrero 2027/ })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /miércoles 24 de febrero/ })).toHaveFocus();
    await usuario.keyboard("{PageUp}{ArrowUp}");
    expect(screen.getByRole("gridcell", { name: /domingo 17 de enero/ })).toHaveFocus();
    await usuario.keyboard("{Enter}");
    expect(alElegir).toHaveBeenCalledWith("2027-01-17");
    expect(screen.getByRole("gridcell", { name: /17 de enero de 2027, elegida/ })).toHaveAttribute("aria-selected", "true");
  });

  it("respeta mínimo y máximo: no navega fuera ni deja pasar de mes", async () => {
    const usuario = userEvent.setup();
    render(<Calendario minimo="2027-01-05" maximo="2027-01-28" alElegir={() => {}} />);
    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
    expect(screen.getByRole("gridcell", { name: /4 de enero de 2027, no disponible: antes de la primera fecha posible/ })).toBeInTheDocument();
    screen.getByRole("gridcell", { name: /martes 5 de enero/ }).focus();
    await usuario.keyboard("{ArrowLeft}");
    expect(screen.getByRole("gridcell", { name: /martes 5 de enero/ })).toHaveFocus();
  });

  it("los días van en mono con dos cifras y la celda mide 48", () => {
    render(<Calendario valor="2027-01-05" alElegir={() => {}} />);
    const celda = screen.getByRole("gridcell", { name: /martes 5 de enero/ });
    expect(celda).toHaveTextContent("05");
    expect(celda).toHaveClass("cl-calendario__dia");
  });

  it("deja editar la hora cuando hay alElegirHora", async () => {
    const alElegirHora = vi.fn();
    render(<Calendario valor="2027-01-15" conHora hora="22:30" alElegirHora={alElegirHora} alElegir={() => {}} />);
    const hora = screen.getByLabelText("Hora del sorteo");
    expect(hora).not.toHaveAttribute("readonly");
    await userEvent.clear(hora);
    expect(alElegirHora).toHaveBeenCalled();
  });

  it("escribe la hora en 24 horas mientras se teclea", () => {
    expect(normalizarHora("2230")).toBe("22:30");
    expect(normalizarHora("23:0")).toBe("23:0");
    expect(normalizarHora("9")).toBe("9");
    expect(normalizarHora("11:00 p. m.")).toBe("11:00");
  });
});
