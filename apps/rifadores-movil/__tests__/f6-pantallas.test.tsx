import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { crearRepositorioEjemplo, type RepositorioRifadores } from "@clover/datos-rifadores";
import { Alert } from "react-native";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import MisRifas from "../app/(pestanas)/mis-rifas";
import Historial from "../app/cuenta/historial";
import Entrega from "../app/rifa/[id]/entrega";
import Liquidacion from "../app/rifa/[id]/liquidacion";
import Panel from "../app/rifa/[id]/panel";
import Sorteo from "../app/rifa/[id]/sorteo";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock copiado de base.test.tsx
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

let mockParametros: Record<string, string> = {};
const mockEmpujar = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  router: { push: (r: string) => mockEmpujar(r), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
}));

function montar(nodo: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>{nodo}</ProveedorApp>
    </ProveedorRepositorio>,
  );
}

beforeEach(() => {
  mockParametros = {};
  mockEmpujar.mockClear();
});

// La máquina de revisión corre varias suites a la vez: más margen que los 5 s por defecto.
jest.setTimeout(60_000);

describe("flujo 6 · pantallas", () => {
  it("Mis rifas abre el panel de la rifa en venta", async () => {
    await montar(<MisRifas />);
    const fila = await screen.findByLabelText(/Moto Yamaha MT-03 2027, En venta/);
    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00142/panel");
  });

  it("R14 pinta las ventas en vivo, la cuenta regresiva y el mapa por bloques", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />);
    expect((await screen.findAllByText("640")).length).toBeGreaterThan(0);
    expect(screen.getByText("$ 51.200.000")).toBeTruthy();
    expect(screen.getByText("38 boletos · $ 3.040.000")).toBeTruthy();
    // La cuenta corre con el reloj real desde 46 días 10:19:00.
    expect(screen.getByText(/^46 días 10:1\d:\d\d$/)).toBeTruthy();
    expect(screen.getByText("$ 11.200.000 · Comprobante N.º 000000")).toBeTruthy();
    expect(screen.getByText("Toca un bloque para ver sus 100 números.")).toBeTruthy();
    expect(screen.getAllByLabelText(/^Números 0000 a 0099: \d+ vendidos/)).toHaveLength(1);
    expect(screen.getByText("clover.co/r/mdv-mt03-2027")).toBeTruthy();
  });

  it("R14 abre el bloque del número buscado y dice su estado", async () => {
    mockParametros = { id: "RF-00142", variante: "bloque" };
    await montar(<Panel />);
    expect(await screen.findByText("Números 0400 a 0499")).toBeTruthy();
    expect(await screen.findByText("N.º 0427 · Vendido · laura.r · 30/11/2026 · 09:32")).toBeTruthy();
  });

  it("R14 sin ventas muestra el estado vacío de compradores", async () => {
    mockParametros = { id: "RF-00142", variante: "sin-ventas" };
    await montar(<Panel />);
    expect(await screen.findByText("Aún no hay ventas")).toBeTruthy();
    expect(screen.getByText(/^55 días 10:1\d:\d\d$/)).toBeTruthy();
  });

  it("R14 con 100.000 boletos arma el mapa en niveles sin pintar cada número", async () => {
    mockParametros = { id: "RF-00150" };
    await montar(<Panel />);
    expect(await screen.findByText("Toca un bloque para ver sus 10.000 números.")).toBeTruthy();
    expect(screen.getByText("00000–09999")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Números 30000 a 39999/));
    expect(await screen.findByText("30000–30999")).toBeTruthy();
  });

  it("R15 muestra el ganador verificado con las cifras que cuentan", async () => {
    mockParametros = { id: "RF-00142", variante: "verificado" };
    await montar(<Sorteo />);
    expect((await screen.findAllByText("N.º 0427")).length).toBeGreaterThan(0);
    expect(screen.getByText("Laura Restrepo")).toBeTruthy();
    expect(screen.getByText("Cuentan las últimas tres cifras: 427")).toBeTruthy();
    expect(screen.getByText("El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.")).toBeTruthy();
  });

  it("R15 con número y serie explica cómo sale el ganador", async () => {
    mockParametros = { id: "RF-00150", variante: "verificado" };
    await montar(<Sorteo />);
    expect((await screen.findAllByText("N.º 35427")).length).toBeGreaterThan(0);
    expect(screen.getByText(/La última cifra de la serie 123 y las cuatro cifras del número 5427/)).toBeTruthy();
  });

  it("R16 pide lo que falta en el acta y registra la entrega", async () => {
    mockParametros = { id: "RF-00142", variante: "en-curso" };
    const repo = crearRepositorioEjemplo();
    const espia = jest.spyOn(repo, "registrarEntrega");
    await montar(<Entrega />, repo);
    await fireEvent.press(await screen.findByText("Registrar la entrega"));
    expect(screen.getByText("Te faltan 5 datos para registrar la entrega.")).toBeTruthy();
    expect(espia).not.toHaveBeenCalled();
  });

  it("R16 con el acta completa confirma y queda esperando validación", async () => {
    mockParametros = { id: "RF-00142", variante: "en-curso-lista" };
    const repo = crearRepositorioEjemplo();
    const alerta = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, botones) => {
      botones?.find((b) => b.text === "Registrar")?.onPress?.();
    });
    await montar(<Entrega />, repo);
    await fireEvent.press(await screen.findByText("Registrar la entrega"));
    expect(alerta).toHaveBeenCalledWith("¿Registrar la entrega?", expect.any(String), expect.any(Array));
    expect(await screen.findByText("Esperando validación")).toBeTruthy();
    expect((await repo.obtenerEntrega("RF-00142")).estado).toBe("Pendiente de validación");
    alerta.mockRestore();
  });

  it("R17 pinta el desembolso y la doble aprobación", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Liquidacion />);
    expect((await screen.findAllByText("$ 71.672.000")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Transferido").length).toBeGreaterThan(0);
    expect(screen.getByText("Con doble aprobación, por ser más de $ 20.000.000.")).toBeTruthy();
    expect(screen.getByText("$ 21.432.000")).toBeTruthy();
  });

  it("R18 cambia de segmento", async () => {
    await montar(<Historial />);
    expect(await screen.findByText("Moto Yamaha XTZ 150 2026")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Documentos" }));
    expect(screen.getByText("Certificado de cámara de comercio")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByRole("tab", { name: "Soporte" }));
    });
    expect(screen.getByText("Caso N.º SP-0003")).toBeTruthy();
  });
});
