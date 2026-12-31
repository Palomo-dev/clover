import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ErrorRepositorio, HOY_CREACION, crearRepositorioEjemplo, type RepositorioRifadores } from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import Numeros from "../app/crear-rifa/numeros";
import Resumen from "../app/crear-rifa/resumen";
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
  useSegments: () => [],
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
    expect((await screen.findAllByText("$ 59.440.000"))[0]).toBeTruthy();
    expect(screen.getAllByText(/18\.240\.000/).length).toBeGreaterThan(0);
    expect(screen.getByText(/35\.408\.000/)).toBeTruthy();
    expect(screen.getByText(/Son estimaciones\./)).toBeTruthy();
    expect(screen.getByText("Del 0000 al 0999. Ganan las tres últimas cifras del premio mayor.")).toBeTruthy();
  });

  it("R8 incumple el 30 % con $ 120.000 y no muestra las cuentas", async () => {
    mockParametros = { variante: "incumple" };
    await montar(<Numeros />);
    expect(await screen.findByText("No cumple. Faltan $ 4.000.000 de valor en el premio.")).toBeTruthy();
    expect(screen.getByText("Las cuentas aparecen cuando cumplas la regla del 30 %")).toBeTruthy();
    expect(screen.queryByText("Las cuentas")).toBeNull();
    expect(screen.queryByLabelText("Siguiente")).toBeNull();
    expect(screen.getByLabelText("Ajustar el precio")).toBeTruthy();
  });

  it("R8 en ensayo ofrece el tamaño «por validar» del catálogo con su nota", async () => {
    mockParametros = { variante: "normal" };
    await montar(<Numeros />);
    await fireEvent.press(await screen.findByText("100.000"));
    expect(await screen.findByText(/Falta que el operador apruebe este tamaño/)).toBeTruthy();
  });

  it("R12 pide las dos casillas antes de abrir el pago", async () => {
    mockParametros = { variante: "sin-marcar" };
    await montar(<Resumen />);
    expect(await screen.findByText("Marca las dos casillas para seguir.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Pagar y enviar"));
    expect(screen.queryByText("Ir a mi banco")).toBeNull();
    await fireEvent.press(screen.getByText("Leí y acepto el reglamento y los términos."));
    await fireEvent.press(screen.getByText("Pagar y enviar"));
    expect(await screen.findByText("Ir a mi banco")).toBeTruthy();
  });

  it("R12 paga, envía la rifa y muestra el comprobante", async () => {
    mockParametros = { variante: "pasarela" };
    await montar(<Resumen />);
    await fireEvent.press(await screen.findByText("Ir a mi banco"));
    expect(await screen.findByText("Ver cómo va la revisión", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByLabelText("Pagaste: $ 18.240.000")).toBeTruthy();
  });

  it("R12 dice lo que falta y lleva al primer paso incompleto", async () => {
    mockParametros = { variante: "faltan" };
    await montar(<Resumen />);
    expect(await screen.findByText("Te faltan 4 cosas para enviarla")).toBeTruthy();
    expect(screen.queryByText("Pagar y enviar")).toBeNull();
    await fireEvent.press(screen.getByText("Completar lo que falta"));
    expect(mockEmpujar).toHaveBeenCalledWith({ pathname: "/crear-rifa/sorteo", params: { desde: "resumen" } });
  });

  it("R12 si se cae la conexión al pagar, no ofrece pagar otra vez sin revisar", async () => {
    const repo = crearRepositorioEjemplo();
    repo.pagarYEnviar = () => Promise.reject(new ErrorRepositorio("red", "Sin conexión"));
    mockParametros = { variante: "pasarela" };
    await montar(<Resumen />, repo);
    await fireEvent.press(await screen.findByText("Ir a mi banco"));
    expect(await screen.findByText("Revisar el estado del pago", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText("Intentar de nuevo")).toBeNull();
    await fireEvent.press(screen.getByText("Revisar el estado del pago"));
    expect(await screen.findByText("Tu banco aún no confirma el pago. Te avisamos apenas llegue.")).toBeTruthy();
  });

  it("R13 en revisión: el paso actual se nombra sin depender del color", async () => {
    mockParametros = { id: "RF-00142", variante: "en-revision" };
    await montar(<Revision />);
    expect(await screen.findByText("La estamos revisando")).toBeTruthy();
    expect(screen.getByLabelText("En revisión, en curso, Desde el 10/11/2026")).toBeTruthy();
    expect(screen.getByText("El equipo de Clover revisa tu identidad, el premio y las evidencias. Si falta algo, te avisamos aquí y por correo.")).toBeTruthy();
    expect(screen.getByText("Cuando la publiques, hasta el 14/01/2027 a las 23:00")).toBeTruthy();
  });

  it("R13 con observaciones lleva a corregir la factura", async () => {
    mockParametros = { id: "RF-00142", variante: "observaciones" };
    await montar(<Revision />);
    expect(await screen.findByText("Qué corregir")).toBeTruthy();
    await fireEvent.press(screen.getByText("Corregir"));
    expect(mockEmpujar).toHaveBeenCalledWith({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: "RF-00142" } });
  });

  it("R13 autorizada muestra el número, las cinco garantías y publica", async () => {
    mockParametros = { id: "RF-00142", variante: "autorizada" };
    await montar(<Revision />, crearRepositorioEjemplo({ cincoGarantias: true }));
    expect(await screen.findByText("Lo que verán los compradores")).toBeTruthy();
    expect(screen.getByLabelText("5 garantías, Res. 0000 de 2026")).toBeTruthy();
    expect(screen.getByText("Pedimos la factura legible.")).toBeTruthy();
    expect(screen.queryByText("Esta rifa no tiene todavía autorización de operador.")).toBeNull();
    await fireEvent.press(screen.getByText("Publicar rifa"));
    expect(await screen.findByText(/^Después de publicarla no puedes cambiar el premio/)).toBeTruthy();
    expect(screen.getByLabelText("Boletos: 1.000 a $ 80.000")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText("Publicar ahora"));
    });
    expect(await screen.findByText("Tu rifa está al aire")).toBeTruthy();
    expect(screen.getByText("Ver el panel de ventas")).toBeTruthy();
  });

  it("R13 sin número de autorización dice «Verificada por Clover» y lo aclara", async () => {
    mockParametros = { id: "RF-00142", variante: "aprobada" };
    await montar(<Revision />);
    expect(await screen.findByText("Esta rifa no tiene todavía autorización de operador.")).toBeTruthy();
    expect(screen.getAllByLabelText("Verificada por Clover").length).toBeGreaterThan(0);
    expect(screen.queryByText("Autorizada")).toBeNull();
    expect(screen.queryByText(/5 garantías/)).toBeNull();
  });
});
