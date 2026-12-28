import { ErrorDatos } from "@clover/datos-compradores";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import C15Verificador, { historialPasos } from "@/pantallas/f2/C15Verificador";
import C16Cuenta from "@/pantallas/f2/C16Cuenta";
import C16Permiso from "@/pantallas/f2/C16Permiso";
import C16Reclamo from "@/pantallas/f2/C16Reclamo";
import C16ReclamoDetalle from "@/pantallas/f2/C16ReclamoDetalle";
import C16Reclamos from "@/pantallas/f2/C16Reclamos";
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
    expect(await screen.findByText("Es real")).toBeTruthy();
    expect(screen.getByText("Laura R.")).toBeTruthy();
    expect(screen.getByText("CLV-0427-7KQ2 · Participa en el sorteo")).toBeTruthy();
    expect(screen.getByText("Historia de la rifa")).toBeTruthy();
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
    await fireEvent.changeText(await screen.findByTestId("campo-codigo"), "CLV-0311-9TX4");
    await fireEvent.press(screen.getByText("Verificar"));
    expect(await screen.findByText("Está anulado")).toBeTruthy();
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
    expect(await screen.findByText("Es real")).toBeTruthy();
    expect(screen.getByText("CLV-0058-3MZ8 · Es el boleto ganador")).toBeTruthy();
    expect(screen.getByText("Premio mayor 4058, serie 117 · ganó el 0058")).toBeTruthy();
  });

  it("un paso sin fecha no tumba la pantalla", () => {
    const pasos = historialPasos(
      [
        { titulo: "Revisada y aprobada por Clover", fecha: "", hecho: true },
        { titulo: "En venta", fecha: "2026-12-01T08:00:00-05:00", hecho: true, enCurso: true },
        { titulo: "Cierre de ventas", fecha: "", hecho: false },
        { titulo: "Otro paso", fecha: "", hecho: false },
      ],
      null,
      "Medellín",
    );
    expect(pasos.map((p) => p.texto)).toEqual(["Rifador y premio verificados", "Desde el 01/12/2026", "", ""]);
  });

  it("«Escanear» abre el escáner", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C15Verificador />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(screen.getByText("Escanear"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificar/escaner");
  });
});

describe("C16 · Cuenta y soporte", () => {
  it("muestra los datos, las notificaciones y lleva a los reclamos", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("laura@ejemplo.com")).toBeTruthy();
    expect(screen.getByText("C.C. terminada en 4821")).toBeTruthy();
    expect(screen.getByText("Resultados de mis boletos")).toBeTruthy();
    expect(screen.getByText("Idioma y país")).toBeTruthy();
    expect(screen.getByText("Preguntas frecuentes")).toBeTruthy();
    await fireEvent.press(screen.getByText("Mis reclamos"));
    expect(routerMock().push).toHaveBeenCalledWith("/reclamo");
  });

  it.each([
    ["boletos por sortear", "cuenta_con_boletos", "No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa."],
    ["rifas en curso", "cuenta_con_rifas", "No puedes eliminar tu cuenta mientras tengas rifas en curso."],
    ["otra falla", "desconocido", "No pudimos eliminar tu cuenta. Intenta de nuevo en un momento."],
  ])("si el servidor no deja eliminarla (%s), dice por qué y la sesión sigue", async (_, codigo, texto) => {
    const eliminarCuenta = jest.fn(async () => Promise.reject(new ErrorDatos(codigo as ErrorDatos["codigo"], "no")));
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => [], eliminarCuenta })}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Eliminar mi cuenta"));
    await fireEvent.changeText(await screen.findByLabelText("Escribe ELIMINAR para confirmar"), "ELIMINAR");
    await fireEvent.press(screen.getAllByText("Eliminar mi cuenta").at(-1)!);
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(eliminarCuenta).toHaveBeenCalledTimes(1);
    expect(routerMock().replace).not.toHaveBeenCalled();
  });

  it("sin escribir ELIMINAR no se elimina nada", async () => {
    const eliminarCuenta = jest.fn(async () => undefined);
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => [], eliminarCuenta })}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Eliminar mi cuenta"));
    await screen.findByLabelText("Escribe ELIMINAR para confirmar");
    await fireEvent.press(screen.getAllByText("Eliminar mi cuenta").at(-1)!);
    expect(eliminarCuenta).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Escribe ELIMINAR para confirmar"), "ELIMINAR");
    await fireEvent.press(screen.getAllByText("Eliminar mi cuenta").at(-1)!);
    await waitFor(() => expect(eliminarCuenta).toHaveBeenCalledTimes(1));
  });

  it("cambiar el correo pide el código y, si está en uso, lo dice", async () => {
    const pedir = jest.fn(async (d: string) => (d === "usado@ejemplo.com" ? Promise.reject(new ErrorDatos("destino_en_uso", "x")) : { enviadoA: "l•••@ejemplo.com" }));
    const real = repoCon();
    const confirmar = jest.fn(async (d: string) => ({ ...(await real.cuenta()).comprador, correo: d }));
    await render(
      <ProveedorDePrueba repositorio={repoCon({ pedirCambioContacto: pedir, confirmarCambioContacto: confirmar } as never)}>
        <C16Cuenta />
      </ProveedorDePrueba>,
    );
    await fireEvent.press((await screen.findAllByText("Cambiar")).at(1)!);
    await fireEvent.changeText(await screen.findByLabelText("Correo nuevo"), "usado@ejemplo.com");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("Ese correo ya es de otra cuenta. Usa otro o ingresa con esa cuenta.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Correo nuevo"), "nueva@ejemplo.com");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("Lo enviamos al correo l•••@ejemplo.com.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Código de 6 cifras"), "123456");
    await waitFor(() => expect(confirmar).toHaveBeenCalledWith("nueva@ejemplo.com", "123456"));
    expect(await screen.findByText("nueva@ejemplo.com")).toBeTruthy();
  });

  it("los reclamos van en su lista y cada uno se abre", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Reclamos />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByLabelText(/REC-2026-0031/));
    expect(routerMock().push).toHaveBeenCalledWith("/reclamo/REC-2026-0031");
    expect(screen.getByText("Resuelto")).toBeTruthy();
  });

  it("sin reclamos lo dice, y uno que no existe no se confunde con una falla", async () => {
    const real = await repoCon().cuenta();
    const vista = await render(
      <ProveedorDePrueba repositorio={repoCon({ cuenta: async () => ({ ...real, reclamos: [] }) })}>
        <C16Reclamos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("No tienes reclamos")).toBeTruthy();
    await vista.unmount();
    parametros({ id: "REC-0" });
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamoCuenta: async () => Promise.reject(new ErrorDatos("no_encontrado", "x")) })}>
        <C16ReclamoDetalle />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("No encontramos este reclamo")).toBeTruthy();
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
    expect(screen.getByText(/^Es el REC-2026-0047\. Te respondemos antes del 21\/12\/2026/)).toBeTruthy();
  });

  it("permiso de notificaciones: «Ahora no» vuelve sin pedir el permiso", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C16Permiso />
      </ProveedorDePrueba>,
    );
    expect(screen.getByText("¿Te avisamos el resultado?")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ahora no"));
    expect(routerMock().back).toHaveBeenCalled();
  });
});
