import { fireEvent, render, screen } from "@testing-library/react-native";
import { HOY_CREACION, crearRepositorioEjemplo, type RepositorioRifadores } from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import Numeros from "../app/crear-rifa/numeros";
import Revision from "../app/rifa/[id]/revision";

jest.setTimeout(60_000);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

let mockParametros: Record<string, string> = {};
const mockEmpujar = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => null }),
  useIsFocused: () => true,
  router: { push: (r: unknown) => mockEmpujar(r), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
}));

function montar(nodo: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>
        <ProveedorBorrador hoy={HOY_CREACION}>{nodo}</ProveedorBorrador>
      </ProveedorApp>
    </ProveedorRepositorio>,
  );
}

beforeEach(() => {
  mockParametros = {};
  mockEmpujar.mockClear();
});

describe("flujo 5 · pantallas", () => {
  it("R8 pinta las cuentas de la moto con los porcentajes del repositorio", async () => {
    mockParametros = { variante: "normal" };
    await montar(<Numeros />);
    expect(await screen.findByText("$ 18.240.000")).toBeTruthy();
    expect(screen.getByText("$ 59.440.000")).toBeTruthy();
    expect(screen.getByText("$ 35.408.000")).toBeTruthy();
    expect(screen.getByText("Porcentajes de ejemplo. Los valores finales los confirma Clover.")).toBeTruthy();
    expect(screen.getByText("Boletos del N.º 0000 al N.º 0999. Gana el que coincida con las tres últimas cifras del premio mayor.")).toBeTruthy();
  });

  it("R8 incumple el 40 % con $ 90.000 y deshabilita «Siguiente»", async () => {
    mockParametros = { variante: "incumple" };
    await montar(<Numeros />);
    expect(
      await screen.findByText("Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos."),
    ).toBeTruthy();
    expect(screen.getByText("Ajusta el precio o la cantidad para seguir.")).toBeTruthy();
    expect(screen.getByLabelText("Siguiente").props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByText("$ 18.240.000")).toBeNull();
  });

  it("R8 en ensayo ofrece el tamaño «por validar» del catálogo con su nota", async () => {
    mockParametros = { variante: "normal" };
    await montar(<Numeros />);
    await fireEvent.press(await screen.findByText("100.000"));
    expect(await screen.findByText("Tamaño en validación con el operador. Por ahora solo en ensayo.")).toBeTruthy();
  });

  it("R13 en revisión: el paso actual se nombra sin depender del color", async () => {
    mockParametros = { id: "RF-00142", variante: "en-revision" };
    await montar(<Revision />);
    expect(await screen.findByText("Ahora")).toBeTruthy();
    expect(screen.getByLabelText("En revisión, paso actual")).toBeTruthy();
    expect(screen.getByText("Revisamos el premio, las evidencias, la póliza y tu pago. Si falta algo, te avisamos aquí y por correo.")).toBeTruthy();
    expect(screen.getByText("Desde que la publiques hasta el 14/01/2027 · 23:00.")).toBeTruthy();
  });

  it("R13 con observaciones lleva a corregir la factura", async () => {
    mockParametros = { id: "RF-00142", variante: "observaciones" };
    await montar(<Revision />);
    expect(await screen.findByText("Qué corregir")).toBeTruthy();
    await fireEvent.press(screen.getByText("Corregir"));
    expect(mockEmpujar).toHaveBeenCalledWith({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: "RF-00142" } });
  });

  it("R13 autorizada muestra la resolución, el sello y la hoja «¿Publicar la rifa?»", async () => {
    mockParametros = { id: "RF-00142", variante: "autorizada" };
    await montar(<Revision />);
    expect(await screen.findByText("Así verán tu sello de garantías")).toBeTruthy();
    expect(screen.getByText("Autorizada · Res. 0000 de 2026")).toBeTruthy();
    expect(screen.getByText("Pedimos la factura legible.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Publicar rifa"));
    expect(await screen.findByText("Saldrá en Descubrir y en Rifas, y se abren las ventas.")).toBeTruthy();
    expect(screen.getByText("1.000 a $ 80.000")).toBeTruthy();
  });
});
