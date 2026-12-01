import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CargaArchivo } from "./CargaArchivo";

describe("CargaArchivo", () => {
  it("vacío: título, ayuda y botón para tomar la foto", async () => {
    const alElegir = vi.fn();
    render(<CargaArchivo titulo="Sube la cédula por ambas caras" ayuda="JPG o PDF, máximo 10 MB" alElegir={alElegir} />);
    expect(screen.getByText("Sube la cédula por ambas caras").closest(".cl-carga")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Tomar foto" }));
    expect(alElegir).toHaveBeenCalledOnce();
  });

  it("listo: nombre del archivo y botón de eliminar con nombre accesible", async () => {
    const alEliminar = vi.fn();
    render(
      <CargaArchivo
        titulo="Factura"
        estado="listo"
        icono="factura"
        nombreArchivo="factura_yamaha_mt03.pdf"
        detalleArchivo="1,2 MB · subido 28/11/2026"
        alElegir={() => undefined}
        alEliminar={alEliminar}
      />,
    );
    expect(screen.getByText("factura_yamaha_mt03.pdf")).toHaveClass("cl-archivo__nombre");
    await userEvent.click(screen.getByRole("button", { name: "Eliminar factura_yamaha_mt03.pdf" }));
    expect(alEliminar).toHaveBeenCalledOnce();
  });

  it("cargando y error", () => {
    const { rerender } = render(<CargaArchivo titulo="Póliza" estado="cargando" alElegir={() => undefined} />);
    expect(screen.getByRole("button", { name: /Subiendo/ })).toHaveAttribute("aria-busy", "true");
    rerender(<CargaArchivo titulo="Póliza" estado="error" error="La foto salió borrosa." alElegir={() => undefined} />);
    expect(screen.getByRole("alert")).toHaveTextContent("La foto salió borrosa.");
  });
});
