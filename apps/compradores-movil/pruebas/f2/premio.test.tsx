import { type Reclamo } from "@clover/datos-compradores";
import { reclamos } from "@clover/datos-compradores/ejemplo";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import C12Ganaste from "@/pantallas/f2/C12Ganaste";
import C13Verificacion from "@/pantallas/f2/C13Verificacion";
import C14Entrega from "@/pantallas/f2/C14Entrega";
import { borrarCapturas, guardarCaptura } from "@/pantallas/f2/comun/estado";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, relojDeLaHistoria, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());

const base = reclamos[0]!;
const inicial: Reclamo = {
  ...base,
  pasos: { identidad: "pendiente", entrega: "pendiente", declaracion: "pendiente" },
  entrega: undefined,
};

beforeEach(() => {
  relojDeLaHistoria();
  jest.clearAllMocks();
  parametros({ boletoId: "b-0058" });
});
afterEach(() => jest.useRealTimers());

describe("C12 · Ganaste", () => {
  it("con la historia (identidad y entrega hechas): 2 de 3 y «Ver la entrega»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C12Ganaste />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Ganaste. Ahora reclama tu premio.")).toBeTruthy();
    expect(screen.getByText("2 de 3 pasos")).toBeTruthy();
    expect(screen.getByText("Entrega el 05/12/2026, entre 09:00 y 12:00.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ver la entrega"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058/entrega");
  });

  it("inicial: plazo, aviso antifraude y «Empezar» abre C13", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial })}>
        <C12Ganaste />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Tienes hasta el 26/12/2026 para verificar tu identidad. Te quedan 26 días.")).toBeTruthy();
    expect(screen.getByText("0 de 3 pasos")).toBeTruthy();
    expect(screen.getByText(/Nadie de Clover ni del rifador/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Empezar"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificacion/b-0058");
  });
});

describe("C13 · Verificación del ganador", () => {
  afterEach(() => borrarCapturas("b-0058"));

  it("«Enviar» inactivo dice lo que falta; con fotos y autorización envía y queda en revisión", async () => {
    let enviado = false;
    const repo = repoCon({
      reclamo: async () => inicial,
      enviarVerificacion: async () => {
        enviado = true;
        return { ...inicial, pasos: { ...inicial.pasos, identidad: "en_revision" } };
      },
    });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Faltan: frente de la cédula, respaldo de la cédula, selfie y autorización.")).toBeTruthy();
    await act(async () => {
      guardarCaptura("b-0058", "frente", { uri: "file://frente.jpg" });
      guardarCaptura("b-0058", "reverso", { uri: "file://reverso.jpg" });
      guardarCaptura("b-0058", "selfie", { uri: "file://selfie.jpg" });
    });
    expect(screen.getByText("Falta: autorización.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("autorizo"));
    await fireEvent.press(screen.getByTestId("enviar"));
    expect(await screen.findByText("Recibimos tus fotos")).toBeTruthy();
    expect(enviado).toBe(true);
  });

  it("«Tomar foto» abre el visor de la cédula", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.press((await screen.findAllByText("Tomar foto"))[0]!);
    expect(routerMock().push).toHaveBeenCalledWith({ pathname: "/verificacion/[boletoId]/camara", params: { boletoId: "b-0058", lado: "frente" } });
  });

  it("identidad ya verificada: «Coordinar la entrega»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Identidad verificada")).toBeTruthy();
    await fireEvent.press(screen.getByText("Coordinar la entrega"));
    expect(routerMock().replace).toHaveBeenCalledWith("/premio/b-0058/entrega");
  });
});

describe("C14 · Entrega del premio", () => {
  it("acordada: lo acordado y «Confirmar que lo recibí» inactivo hasta el día", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Lo que acordaron")).toBeTruthy();
    expect(screen.getByText("Tu dirección en Medellín: Calle 00 # 00-00, apto. 000")).toBeTruthy();
    expect(screen.getByText("Se activa el 05/12/2026, cuando subas la declaración jurada.")).toBeTruthy();
    expect(screen.getByText("Subir la declaración firmada")).toBeTruthy();
  });

  it("propuesta del rifador: aceptar la propuesta", async () => {
    const propuesta: Reclamo = { ...base, pasos: { identidad: "hecho", entrega: "pendiente", declaracion: "pendiente" }, entrega: { ...base.entrega!, acordada: false } };
    let aceptada = "";
    const repo = repoCon({
      reclamo: async () => propuesta,
      aceptarEntrega: async (_id, direccion) => {
        aceptada = direccion;
        return { ...propuesta, pasos: { ...propuesta.pasos, entrega: "hecho" }, entrega: { ...propuesta.entrega!, acordada: true } };
      },
    });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Propuesta de Electro Hogar Cali S.A.S.")).toBeTruthy();
    expect(screen.getAllByText("Disponible cuando acuerden la entrega").length).toBe(2);
    await fireEvent.press(screen.getByText("Aceptar la propuesta"));
    expect(await screen.findByText("Lo que acordaron")).toBeTruthy();
    expect(aceptada).toBe("Calle 00 # 00-00, apto. 000");
  });
});
