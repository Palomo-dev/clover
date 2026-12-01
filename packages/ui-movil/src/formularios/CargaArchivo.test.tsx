import { fireEvent, render, screen } from "@testing-library/react-native";
import { CargaArchivo } from "./CargaArchivo";

describe("CargaArchivo", () => {
  it("vacío: pide el archivo con un botón", async () => {
    const alElegir = jest.fn();
    await render(<CargaArchivo titulo="Sube la cédula" ayuda="JPG o PDF, máximo 10 MB" alElegir={alElegir} />);
    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
    expect(alElegir).toHaveBeenCalled();
  });

  it("listo: muestra el nombre y deja quitarlo", async () => {
    const alQuitar = jest.fn();
    await render(
      <CargaArchivo titulo="Factura" estado="listo" nombreArchivo="factura.pdf" alElegir={() => undefined} alEliminar={alQuitar} />,
    );
    expect(screen.getByText("factura.pdf")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Eliminar factura.pdf" }));
    expect(alQuitar).toHaveBeenCalled();
  });

  it("error: dice qué pasó y ofrece reintentar", async () => {
    await render(<CargaArchivo titulo="Póliza" estado="error" error="El archivo pesa 14 MB." alElegir={() => undefined} />);
    expect(screen.getByText("El archivo pesa 14 MB.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Intentar de nuevo" })).toBeTruthy();
  });
});
