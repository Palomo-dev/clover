/** Sin cuenta (pedido del usuario, 26/12/2026): seguir, guardar e intereses funcionan; escribir pide cuenta y retoma lo que iba a hacer. */
import { conInvitado, leerInvitado, type RepositorioCompradores } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { usePathname } from "expo-router";
import { Text } from "react-native";
import { almacenInvitado } from "@/datos/invitado";
import { leerPreferencia, olvidarPreferencias } from "@/datos/preferencias";
import { useApp } from "@/estado/app";
import { CuentaParaSeguir } from "@/estado/CuentaParaSeguir";
import C18Intereses from "@/pantallas/f1/C18Intereses";
import C19Rifador from "@/pantallas/f3/C19Rifador";
import C20Preguntas from "@/pantallas/f3/C20Preguntas";
import { crearRepoPrueba } from "../utilidades";
import { conParametros, limpiar, MOTO, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

const RIFADOR = "celulares-del-eje";
const enEquipo = () => leerInvitado(leerPreferencia("invitado"));
const sinCuenta = (): RepositorioCompradores => conInvitado(crearRepoPrueba({ sesionIniciada: false }), almacenInvitado);

/** El ingreso de mentira: al entrar, la ruta deja de ser «/ingreso» y hay sesión. */
function Ingreso({ repo }: { repo: RepositorioCompradores }) {
  const { setSesion, sesion } = useApp();
  const entrar = async () => {
    await repo.verificarCodigo("laura@ejemplo.com", "123456");
    (usePathname as jest.Mock).mockReturnValue("/rifador");
    setSesion(await repo.sesion());
  };
  return <Text onPress={() => void entrar()}>{sesion ? "Con cuenta" : "Entrar"}</Text>;
}

beforeEach(() => {
  limpiar();
  olvidarPreferencias();
  (usePathname as jest.Mock).mockReturnValue("/rifador");
});

it("guarda los intereses en el teléfono y sigue a Descubrir, sin error", async () => {
  await pintar(<C18Intereses />, { repositorio: sinCuenta(), primerIngreso: true });
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Hogar" }));
  await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith("/descubrir"));
  expect(enEquipo().intereses).toEqual(["Hogar"]);
});

it("sigue a un rifador y dice dónde quedó; al volver a abrir el perfil lo sigue", async () => {
  conParametros({ id: RIFADOR });
  await pintar(<C19Rifador />, { repositorio: sinCuenta() });
  await fireEvent.press(await screen.findByText("Seguir"));
  expect(await screen.findByText("Siguiendo")).toBeTruthy();
  await waitFor(() => expect(enEquipo().siguiendo).toEqual([RIFADOR]));
  expect(await screen.findByText("Quedó en este celular. Cuando crees tu cuenta, pasa a ella.")).toBeTruthy();
  await screen.unmount();
  await pintar(<C19Rifador />, { repositorio: sinCuenta() });
  expect(await screen.findByText("Siguiendo")).toBeTruthy();
});

it("escribirle dice para qué es la cuenta y, al ingresar, abre la conversación", async () => {
  conParametros({ id: RIFADOR });
  const repo = sinCuenta();
  await repo.seguir(RIFADOR, true);
  const arbol = (
    <>
      <C19Rifador />
      <CuentaParaSeguir />
      <Ingreso repo={repo} />
    </>
  );
  await pintar(arbol, { repositorio: repo });
  await fireEvent.press(await screen.findByText("Escribirle"));
  expect(await screen.findByText("Necesitas una cuenta")).toBeTruthy();
  expect(rutas.push).not.toHaveBeenCalled();
  (usePathname as jest.Mock).mockReturnValue("/ingreso");
  await fireEvent.press(screen.getByRole("button", { name: "Crear cuenta o ingresar" }));
  expect(rutas.push).toHaveBeenCalledWith("/ingreso");
  await fireEvent.press(screen.getByText("Entrar"));
  expect(await screen.findByText("Con cuenta")).toBeTruthy();
  await waitFor(() => expect(JSON.stringify(rutas.push.mock.lastCall)).toMatch(/chat/), { timeout: 5000 });
  expect(enEquipo().siguiendo).toEqual([]);
  expect((await repo.sesion())?.siguiendo).toContain(RIFADOR);
});

it("«Ahora no» cierra la hoja y no lleva a ninguna parte; preguntar también la muestra", async () => {
  conParametros({ id: MOTO });
  await pintar(
    <>
      <C20Preguntas />
      <CuentaParaSeguir />
    </>,
    { repositorio: sinCuenta() },
  );
  await screen.findByText("18 preguntas");
  await fireEvent.press(screen.getByRole("button", { name: "Hacer una pregunta" }));
  expect(await screen.findByText("Necesitas una cuenta")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Ahora no" }));
  await waitFor(() => expect(screen.queryByText("Necesitas una cuenta")).toBeNull());
  expect(rutas.push).not.toHaveBeenCalled();
});
