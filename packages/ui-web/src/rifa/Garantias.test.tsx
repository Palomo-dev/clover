import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Garantias, type ItemGarantia } from "./Garantias";

const cinco: ItemGarantia[] = [
  { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S. · identidad y RUT", icono: "verificado", comprobante: "#r" },
  { clave: "premio", titulo: "Premio verificado", detalle: "Factura a su nombre · nuevo", icono: "premio", comprobante: "#p" },
  { clave: "autorizacion", titulo: "Autorización", detalle: "Res. 0000 de 2026", icono: "autorizacion", comprobante: "#a" },
  { clave: "entrega", titulo: "Entrega respaldada", detalle: "Hasta $ 32.000.000", comprobante: "#o" },
  { clave: "derechos", titulo: "Derechos pagados", detalle: "14 % · $ 11.200.000 · 01/12/2026", icono: "derechos-pagados", comprobante: "#d" },
];

describe("Garantias", () => {
  it("completas: lo dice en éxito y cada ítem enlaza a su comprobante", () => {
    render(<Garantias items={cinco} />);
    expect(screen.getByRole("heading", { name: "Garantías" })).toBeInTheDocument();
    expect(screen.getByText("Completas")).toHaveClass("cl-etiqueta--exito");
    expect(screen.getAllByRole("link")).toHaveLength(5);
    expect(screen.getAllByRole("img", { name: "Cumplida" })).toHaveLength(5);
  });

  it("en revisión: dice cuántas faltan e ítems is-pendiente", () => {
    const items = cinco.map((i, n) => ({ ...i, comprobante: undefined, estado: n === 2 || n === 4 ? ("pendiente" as const) : ("listo" as const) }));
    render(<Garantias items={items} />);
    expect(screen.getByText("Faltan 2")).toHaveClass("cl-etiqueta--pendiente");
    expect(screen.getAllByRole("img", { name: "Pendiente" })).toHaveLength(2);
    expect(screen.getByText("Autorización").closest(".cl-garantias__item")).toHaveClass("is-pendiente");
  });

  it("para quien compra lleva el sello del nivel y, sin autorización, lo dice", () => {
    const { rerender } = render(<Garantias nivel="verificada" items={cinco.slice(0, 2)} />);
    expect(screen.getByText("Verificada por Clover")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Esta rifa no tiene todavía autorización de operador.");
    rerender(<Garantias nivel="cinco" items={cinco} />);
    expect(screen.getByText("5 garantías")).toBeInTheDocument();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("con alVer el ítem es un botón", async () => {
    const alVer = vi.fn();
    render(<Garantias items={[{ ...cinco[0]!, comprobante: undefined, alVer }]} />);
    await userEvent.click(screen.getByRole("button", { name: /Rifador verificado/ }));
    expect(alVer).toHaveBeenCalledOnce();
  });
});
