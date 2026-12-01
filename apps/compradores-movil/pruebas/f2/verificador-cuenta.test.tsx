import { fireEvent, render, screen } from "@testing-library/react-native";
import C15Verificador from "@/pantallas/f2/C15Verificador";
import C16Cuenta from "@/pantallas/f2/C16Cuenta";
import C16Permiso from "@/pantallas/f2/C16Permiso";
import C16Reclamo from "@/pantallas/f2/C16Reclamo";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, relojDeLaHistoria, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());

beforeEach(() => {
  relojDeLaHistoria();
  jest.clearAllMocks();
  parametros({});
});
afterEach(() => jest.useRealTimers());

describe("C15 · Verificador público", () => {
  it("funciona sin sesión: escribe el código y verifica un boleto válido", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ sesion: async () => null })}>
        <C15Verificador />
      </ProveedorDePrueba>,
    );
    expect(screen.getByLabelText("Cerrar")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("campo-codigo"), "clv04277kq2");
    expect(screen.getByDisplayValue("CLV-0427-7KQ2")).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificar"));
    expect(await screen.findByText("Boleto válido")).toBeTruthy();
    expect(screen.getByText("Laura R.")).toBeTruthy();
    expect(screen.getByText("Participa en el sorteo")).toBeTruthy();
    expect(screen.getByText("Historial de la rifa")).toBeTruthy();
    expect(screen.getByText("Desde el 05/11/2026 · 640 de 1.000 vendidos")).toBeTruthy();
  });

  it("código no válido y boleto anulado (sin titular)", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C15Verificador />
      </ProveedorDePrueba>,
    );
    await fireEvent.changeText(screen.getByTestId("campo-codigo"), "CLV-0427-7KQ9");
    await fireEvent.press(screen.getByText("Verificar"));
    expect(await screen.findByText("No encontramos ese código")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("campo-codigo"), "CLV-0311-9TX4");
    await fireEvent.press(screen.getByText("Verificar"));
    expect(await screen.findByText("Boleto anulado")).toBeTruthy();
    expect(screen.getByText("La pasarela de pagos revirtió el pago. El número volvió a quedar disponible.")).toBeTruthy();
    expect(screen.queryByText("Titular")).toBeNull();
  });

  it("desde el enlace del QR muestra el resultado sin tocar «Verificar»", async () => {
    parametros({ codigo: "CLV-0058-3MZ8" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C15Verificador />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Boleto válido")).toBeTruthy();
    expect(screen.getByText("Sorteada el 26/11/2026")).toBeTruthy();
    expect(screen.getByText("Premio mayor 4058, serie 117 · ganó el 0058")).toBeTruthy();
  });

  it("«Escanear el QR» abre el escáner", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C15Verificador />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(screen.getByText("Escanear el QR"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificar/escaner");
  });
});

describe("C16 · Cuenta y soporte", () => {
  it("muestra los datos, las notificaciones y los reclamos", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("laura@ejemplo.com")).toBeTruthy();
    expect(screen.getByText("C.C. terminada en 4821")).toBeTruthy();
    expect(screen.getByText("Resultados de mis sorteos")).toBeTruthy();
    expect(screen.getByText("REC-2026-0031")).toBeTruthy();
    expect(screen.getByText("Respuesta antes del 19/12/2026")).toBeTruthy();
    expect(screen.getByText("Resuelto")).toBeTruthy();
  });

  it("eliminar la cuenta con boletos activos queda bloqueado", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Eliminar mi cuenta"));
    expect(await screen.findByText("Todavía no puedes eliminar tu cuenta")).toBeTruthy();
    expect(screen.getByText(/Tienes 2 boletos con sorteo pendiente y un premio por reclamar\./)).toBeTruthy();
  });

  it("abrir un reclamo preseleccionado desde el premio y enviarlo", async () => {
    parametros({ tipo: "entrega", boletoId: "b-0058" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Reclamo />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByLabelText("Rifa relacionada (opcional): Nevera Samsung 400 L · 0058")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("campo-que-paso"), "No me han confirmado la hora de la entrega de la nevera.");
    await fireEvent.press(screen.getByTestId("enviar-reclamo"));
    expect(await screen.findByText("Recibimos tu reclamo")).toBeTruthy();
    expect(screen.getByText(/Tu número es REC-2026-0047\. Te respondemos a laura@ejemplo\.com en máximo 15 días hábiles, antes del 21\/12\/2026\./)).toBeTruthy();
  });

  it("permiso de notificaciones: «Ahora no» vuelve sin pedir el permiso", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Permiso />
      </ProveedorDePrueba>,
    );
    expect(screen.getByText("Te avisamos lo importante")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ahora no"));
    expect(routerMock().back).toHaveBeenCalled();
  });
});
