/** «En vivo ahora» y «Próximos» en Rifas, y la entrada en la ficha: solo si hay. */
import { conInvitado } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { almacenInvitado } from "@/datos/invitado";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import { EntradaEnVivo, EnVivoEnRifas } from "@/pantallas/vivo/lista";
import { repoCon, sinConexion } from "../compra2026/ayuda";
import { limpiar, MOTO, pintar, rutas } from "../f1/ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("../compra2026/ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

beforeEach(() => {
  /* Un martes: el de ejemplo sale el sábado, y con la fecha de verdad diría «mañana» los viernes. */
  jest.useFakeTimers({ now: new Date("2027-01-05T10:00:00-05:00"), advanceTimers: true });
  limpiar();
});
afterEach(() => jest.useRealTimers());

it("muestra quién está al aire y quién sale después, y deja recordarlo", async () => {
  const r = repoCon();
  const recordar = jest.spyOn(r, "recordarEnVivo");
  await pintar(<EnVivoEnRifas vuelta={0} />, { repositorio: r });
  expect(await screen.findByText("En vivo ahora")).toBeTruthy();
  expect(screen.getByText("128 viendo")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /^En vivo: / }));
  expect(rutas.push).toHaveBeenCalledWith(`/rifa/${MOTO}/en-vivo`);
  expect(screen.getByText("Próximos")).toBeTruthy();
  expect(screen.getByText(/^Sábado \d+ de \w+, 7:00 p\. m\.$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /^Recordarme: / }));
  expect(await screen.findByRole("button", { name: /^Te lo recordamos: / })).toBeTruthy();
  expect(recordar).toHaveBeenCalledWith("portatil-14", true);
});

it("en Rifas va arriba de la lista y se quita al filtrar por categoría", async () => {
  await pintar(<C1Rifas />, { repositorio: repoCon() });
  expect(await screen.findByText("En vivo ahora")).toBeTruthy();
  await fireEvent.press(await screen.findByRole("button", { name: "Motos" }));
  await waitFor(() => expect(screen.queryByText("En vivo ahora")).toBeNull());
});

it("sin cuenta, recordar pide entrar", async () => {
  await pintar(<EnVivoEnRifas vuelta={0} />, { repositorio: conInvitado(repoCon({}, { sesionIniciada: false }), almacenInvitado) });
  await fireEvent.press(await screen.findByRole("button", { name: /^Recordarme: / }));
  expect(screen.getByText("Entra para que te lo recordemos")).toBeTruthy();
});

it("sin nada al aire ni programado, o si no carga, no se ve", async () => {
  for (const r of [repoCon({}, { vivo: { escenas: {} } }), repoCon({ enVivos: sinConexion })]) {
    const pedir = jest.spyOn(r, "enVivos");
    await pintar(<EnVivoEnRifas vuelta={0} />, { repositorio: r });
    await waitFor(() => expect(pedir).toHaveBeenCalled());
    expect(screen.queryByText("En vivo ahora")).toBeNull();
    expect(screen.queryByText("Próximos")).toBeNull();
    await screen.unmount();
  }
});

it("la ficha dice que está en vivo, o cuándo sale, y lleva allá", async () => {
  await pintar(<EntradaEnVivo rifaId={MOTO} />, { repositorio: repoCon() });
  await fireEvent.press(await screen.findByRole("button", { name: "En vivo ahora" }));
  expect(rutas.push).toHaveBeenCalledWith(`/rifa/${MOTO}/en-vivo`);
  await screen.unmount();
  await pintar(<EntradaEnVivo rifaId="portatil-14" />, { repositorio: repoCon() });
  expect(await screen.findByRole("button", { name: /^Sale en vivo el sábado/ })).toBeTruthy();
  await screen.unmount();
  const r = repoCon({}, { vivo: { escenas: {} } });
  const pedir = jest.spyOn(r, "enVivo");
  await pintar(<EntradaEnVivo rifaId={MOTO} />, { repositorio: r });
  await waitFor(() => expect(pedir).toHaveBeenCalled());
  expect(screen.queryByTestId("entrada-en-vivo")).toBeNull();
});
