import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, Text } from "react-native";
import { color } from "@clover/tokens";
import { MarcoCamara, tamanoGuia } from "./MarcoCamara";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

const oculto = { includeHiddenElements: true } as const;

afterEach(() => jest.restoreAllMocks());

describe("MarcoCamara", () => {
  it("pide el permiso y ofrece subir un archivo", async () => {
    const alPermitir = jest.fn();
    const alUsarArchivo = jest.fn();
    await render(
      <MarcoCamara modo="qr" estado="pidiendo-permiso" instruccion="Apunta al QR del talón del boleto" alPermitir={alPermitir} alUsarArchivo={alUsarArchivo} />,
    );
    expect(screen.getByText("Necesitamos tu cámara")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Permitir la cámara" }));
    expect(alPermitir).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Subir un archivo" }));
    expect(alUsarArchivo).toHaveBeenCalled();
    // La instrucción se lee aunque no haya visor.
    expect(screen.getByLabelText("Apunta al QR del talón del boleto")).toBeTruthy();
  });

  it("con el permiso negado lleva a ajustes, deja reintentar y subir un archivo", async () => {
    await render(
      <MarcoCamara
        modo="documento"
        estado="denegado"
        instruccion="Ubica el frente de tu cédula"
        alAbrirAjustes={() => undefined}
        alReintentar={() => undefined}
        alUsarArchivo={() => undefined}
      />,
    );
    expect(screen.getByText("La cámara está bloqueada")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir ajustes" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Intentar de nuevo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Subir un archivo" })).toBeTruthy();
  });

  it("listo: muestra la cámara de la app, la guía con esquina ganadora y la instrucción en texto", async () => {
    await render(
      <MarcoCamara modo="qr" estado="listo" instruccion="Apunta al QR del talón del boleto" alUsarArchivo={() => undefined}>
        <Text>vista de cámara</Text>
      </MarcoCamara>,
    );
    expect(screen.getByText("vista de cámara")).toBeTruthy();
    expect(screen.getByTestId("marco-instruccion")).toBeTruthy();
    const ganadora = StyleSheet.flatten(screen.getByTestId("marco-esquina-ganadora", oculto).props.style);
    expect(ganadora.borderTopRightRadius).toBe(0);
    expect(ganadora.borderColor).toBe(color.papel);
  });

  it("el rostro usa un óvalo", async () => {
    await render(<MarcoCamara modo="rostro" estado="listo" instruccion="Mira de frente" />);
    expect(screen.getByTestId("marco-ovalo", oculto)).toBeTruthy();
  });

  it("el error se dice con ícono y palabra, sin rojo, y deja reintentar", async () => {
    const alReintentar = jest.fn();
    await render(
      <MarcoCamara modo="qr" estado="error" instruccion="Apunta al QR" mensajeError="El QR está borroso" alReintentar={alReintentar} />,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("No pudimos leer el QR")).toBeTruthy();
    expect(screen.getByText("El QR está borroso")).toBeTruthy();
    const arbol = JSON.stringify(screen.toJSON());
    expect(arbol).not.toContain(color.error);
    expect(arbol).not.toContain("#FF6B6B");
    await fireEvent.press(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(alReintentar).toHaveBeenCalled();
  });

  it("leyendo: la guía pasa a verde y el barrido se mueve si no se pidió reducir movimiento", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    await render(<MarcoCamara modo="qr" estado="leyendo" instruccion="No muevas el teléfono" />);
    expect(screen.getByText("Leyendo…")).toBeTruthy();
    expect(await screen.findByTestId("marco-barrido-animado", oculto)).toBeTruthy();
    const ganadora = StyleSheet.flatten(screen.getByTestId("marco-esquina-ganadora", oculto).props.style);
    expect(ganadora.borderColor).toBe(color.verdeTrebol);
  });

  it("leyendo: con reducir movimiento el barrido queda quieto", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    await render(<MarcoCamara modo="qr" estado="leyendo" instruccion="No muevas el teléfono" />);
    expect(await screen.findByTestId("marco-barrido-quieto", oculto)).toBeTruthy();
  });

  it("la guía cambia de forma según el modo", () => {
    expect(tamanoGuia("qr", 320, 360)).toEqual({ w: 205, h: 205 });
    const doc = tamanoGuia("documento", 320, 360);
    expect(doc.w / doc.h).toBeCloseTo(1.586, 1);
    const rostro = tamanoGuia("rostro", 320, 360);
    expect(rostro.h).toBeGreaterThan(rostro.w);
  });
});
