/** «Tu control»: cada estado de la cuenta muestra lo suyo, y nada deja comprar cuando no se puede. */
import { type RepositorioCompradores } from "@clover/datos-compradores";
import { ESCENAS_CONTROL, type EscenaControl } from "@clover/datos-compradores/ejemplo";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ComponentType } from "react";
import Actividad from "@/pantallas/control/Actividad";
import Autoexclusion from "@/pantallas/control/Autoexclusion";
import Ayuda, { AyudaOtra } from "@/pantallas/control/Ayuda";
import Control from "@/pantallas/control/Control";
import Limite from "@/pantallas/control/Limite";
import Pausa from "@/pantallas/control/Pausa";
import Volver from "@/pantallas/control/Volver";
import C9Boletos from "@/pantallas/f2/C9Boletos";
import C24Mensajes from "@/pantallas/f3/C24Mensajes";
import C2Ficha from "@/pantallas/f1/C2Ficha";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import { olvidarPausa } from "@/estado/control";
import { fijarIdioma } from "@/idiomas";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

jest.mock("expo-router", () => (jest.requireActual("./simulado") as { fabrica: () => unknown }).fabrica());
const simulado = () => (jest.requireMock("expo-router") as { __estado: { router: Record<string, jest.Mock>; parametros: { actuales: Record<string, string> } } }).__estado;

const HOY = new Date("2026-12-23T18:20:00-05:00");
async function abrir(Pantalla: ComponentType, control?: EscenaControl, params: Record<string, string> = {}): Promise<RepositorioCompradores> {
  simulado().parametros.actuales = params;
  const repo = crearRepoPrueba({ ahora: () => HOY, ...(control ? { control } : {}) });
  await render(
    <ProveedorDePrueba repositorio={repo}>
      <Pantalla />
    </ProveedorDePrueba>,
  );
  return repo;
}
const tocar = async (nombre: string | RegExp) => fireEvent.press(await screen.findByRole("button", { name: nombre }));

beforeEach(() => jest.clearAllMocks());
// La pausa queda anotada en el celular: si no se olvida, la prueba siguiente la encuentra terminada según el día de hoy.
afterEach(() =>
  act(() => {
    olvidarPausa();
    fijarIdioma("es");
  }),
);

describe("pantalla principal", () => {
  it("toda cuenta empieza sin límites y se los ofrece", async () => {
    await abrir(Control);
    expect(await screen.findByText("Tú decides hasta dónde")).toBeTruthy();
  });
  it.each(ESCENAS_CONTROL.map((e) => [e]))("«%s» se pinta sin fallar", async (escena) => {
    await abrir(Control, escena);
    await waitFor(() => expect(screen.queryByText("Cargando tu control")).toBeNull());
    expect(screen.queryByText("No pudimos cargar tu control")).toBeNull();
    expect(screen.toJSON()).toBeTruthy();
  });
  it("en México habla en pesos mexicanos y con la línea de allá", async () => {
    await abrir(Control, "mx");
    expect((await screen.findAllByText(/MXN/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/800 911 2000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/106/)).toBeNull();
  });
  it("sale en inglés", async () => {
    await act(() => fijarIdioma("en"));
    await abrir(Control, "limites");
    expect(await screen.findByText("If you need to stop")).toBeTruthy();
    expect(screen.queryByText("Si necesitas parar")).toBeNull();
  });
});

describe("poner un límite", () => {
  it("no trae ningún valor elegido y rige de una vez", async () => {
    const repo = await abrir(Limite, undefined, { periodo: "mes" });
    const boton = await screen.findByRole("button", { name: "Continuar" });
    expect(boton.props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(/Tu límite por mes/), "750000");
    await tocar("Continuar");
    await tocar("Poner este límite");
    await waitFor(async () => expect((await repo.control()).limites.map((l) => [l.periodo, l.valor])).toEqual([["mes", 750_000]]));
  });
});

describe("pausa y autoexclusión", () => {
  it("la pausa se elige y empieza ya", async () => {
    const repo = await abrir(Pausa);
    await fireEvent.press(await screen.findByRole("radio", { name: /^7 días/ }));
    await tocar("Continuar");
    await tocar("Empezar la pausa");
    await waitFor(async () => expect((await repo.control()).estado).toBe("pausa"));
  });
  it("la autoexclusión pide plazo, confirmación y código", async () => {
    const repo = await abrir(Autoexclusion);
    await tocar("Elegir por cuánto tiempo");
    await fireEvent.press(await screen.findByRole("radio", { name: /^6 meses/ }));
    await tocar(/Continuar|Seguir/);
    await fireEvent.press(await screen.findByRole("checkbox"));
    await tocar(/Continuar|Seguir|Enviar/);
    await fireEvent.changeText(await screen.findByLabelText(/Código de 6 cifras/), "482190");
    const activar = screen.queryByRole("button", { name: "Activar la autoexclusión" });
    if (activar) await fireEvent.press(activar);
    expect(await screen.findByText("Listo. Quedó activa")).toBeTruthy();
    expect((await repo.control()).estado).toBe("autoexclusion");
  });
  it("al cumplirse el tiempo se puede pedir volver, con un límite", async () => {
    await abrir(Volver, "cumplida");
    expect(await screen.findByText("Vuelve con un límite")).toBeTruthy();
  });
});

describe("el resto de la app cuando no se puede comprar", () => {
  it("con la autoexclusión activa, Boletos lo dice y no invita a ver rifas", async () => {
    await abrir(C9Boletos, "excluido");
    expect(await screen.findByText("Autoexclusión activa")).toBeTruthy();
    expect(screen.queryByText("Descubrir rifas")).toBeNull();
  });
  it("Mensajes silencia grupos y canales, y no deja escribir a rifadores", async () => {
    await abrir(C24Mensajes, "excluido");
    expect(await screen.findByText("Silenciados")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nuevo mensaje" })).toBeNull();
  });
  it("la rifa en la que ya tiene boleto se ve, pero no ofrece comprar más", async () => {
    await abrir(C2Ficha, "excluido", { id: "moto-yamaha-mt03" });
    expect(await screen.findByText("Tus boletos siguen en juego")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Elegir números/ })).toBeNull();
  });
  it("Rifas no muestra ninguna en pausa", async () => {
    await abrir(C1Rifas, "pausa");
    expect(await screen.findByText("Aquí no hay rifas por ahora")).toBeTruthy();
  });
});

it.each<[string, ComponentType, string]>([
  ["Actividad", Actividad, "Compras del mes"],
  ["Ayuda", Ayuda, "Señales para parar"],
  ["Ayuda para otra persona", AyudaOtra, "Cómo ayudar a alguien"],
])("%s", async (_, Pantalla, titulo) => {
  await abrir(Pantalla, "gasto");
  expect((await screen.findAllByText(titulo)).length).toBeGreaterThan(0);
});
