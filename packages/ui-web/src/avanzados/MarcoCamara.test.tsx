import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MarcoCamara } from "./MarcoCamara";

describe("MarcoCamara", () => {
  it("listo: pone la vista de la app, la guía con cuatro esquinas y la instrucción como estado", () => {
    const { container } = render(
      <MarcoCamara modo="qr" estado="listo" instruccion="Apunta al QR del talón del boleto" alUsarArchivo={() => {}}>
        <video data-testid="vista" />
      </MarcoCamara>,
    );
    expect(screen.getByRole("region", { name: "Cámara para el QR" })).toHaveClass("cl-camara", "cl-negativo", "is-listo");
    expect(screen.getByTestId("vista")).toBeInTheDocument();
    expect(container.querySelectorAll(".cl-camara__esquina")).toHaveLength(4);
    expect(container.querySelector(".cl-camara__guia")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Apunta al QR del talón del boleto");
  });

  it("siempre ofrece subir un archivo, y entrega el archivo elegido", async () => {
    const alUsarArchivo = vi.fn();
    const { container } = render(<MarcoCamara modo="documento" estado="denegado" instruccion="Ubica tu cédula" alUsarArchivo={alUsarArchivo} />);
    expect(screen.getByRole("button", { name: "Subir un archivo" })).toBeInTheDocument();
    const entrada = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(entrada).toHaveAttribute("accept", "image/*,application/pdf");
    const archivo = new File(["x"], "cedula.jpg", { type: "image/jpeg" });
    await userEvent.upload(entrada, archivo);
    expect(alUsarArchivo).toHaveBeenCalledWith(archivo);
  });

  it("pidiendo permiso: dice para qué y ofrece permitir; sin vista de cámara", async () => {
    const alPermitir = vi.fn();
    render(
      <MarcoCamara modo="rostro" estado="pidiendo-permiso" instruccion="Mira de frente" alPermitir={alPermitir}>
        <video data-testid="vista" />
      </MarcoCamara>,
    );
    expect(screen.queryByTestId("vista")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Necesitamos tu cámara" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Permitir la cámara" }));
    expect(alPermitir).toHaveBeenCalled();
  });

  it("error: lo dice en texto con ícono, sin rojo, y deja reintentar", async () => {
    const alReintentar = vi.fn();
    const { container } = render(
      <MarcoCamara modo="qr" estado="error" instruccion="Apunta al QR" mensajeError="El QR está borroso." alReintentar={alReintentar} />,
    );
    expect(screen.getByRole("heading", { name: "No pudimos leer el QR" })).toBeInTheDocument();
    expect(screen.getByText("El QR está borroso.")).toBeInTheDocument();
    expect(container.querySelector(".cl-texto-error")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(alReintentar).toHaveBeenCalled();
  });

  it("leyendo: avisa ocupado, dice «Leyendo…» y dibuja el barrido (que se apaga con reducir movimiento en CSS)", () => {
    const { container } = render(<MarcoCamara modo="qr" estado="leyendo" instruccion="No muevas el celular" />);
    expect(screen.getByRole("region")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Leyendo… No muevas el celular");
    expect(container.querySelector(".cl-camara__barrido")).toBeInTheDocument();
  });

  it("rostro usa un óvalo en lugar de esquinas", () => {
    const { container } = render(<MarcoCamara modo="rostro" estado="listo" instruccion="Mira de frente" />);
    expect(container.querySelector(".cl-camara__ovalo")).toBeInTheDocument();
    expect(container.querySelectorAll(".cl-camara__esquina")).toHaveLength(0);
  });
});
