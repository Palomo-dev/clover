/** La foto del serial y la ciudad se llenan solas para ayudar: nada obliga, nada pisa lo que la persona escribió. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { HOY_CREACION, crearRepositorioEjemplo, type BorradorRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import { archivoLista, cambiarF5, leerF5 } from "@/flujos/f5/almacen";
import Evidencias from "../app/crear-rifa/evidencias";
import PerfilPublico from "../app/cuenta/perfil-publico";

jest.setTimeout(60_000);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@/datos/selector", () => ({
  abrirArchivos: async () => ({ canceled: false, assets: [{ name: "serial.jpg", size: 2048, uri: "file:///serial.jpg", mimeType: "image/jpeg" }] }),
}));
const mockPermiso = { granted: false };
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  getForegroundPermissionsAsync: async () => ({ ...mockPermiso, status: mockPermiso.granted ? "granted" : "undetermined", canAskAgain: true }),
  requestForegroundPermissionsAsync: async () => {
    mockPermiso.granted = true;
    return { granted: true, status: "granted", canAskAgain: true };
  },
  getLastKnownPositionAsync: async () => ({ coords: { latitude: 3.45, longitude: -76.53 } }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ getParent: () => null, addListener: () => () => undefined }),
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
  useSegments: () => [],
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));

const IMEI = "490154203237518";

async function montar(nodo: ReactNode, cambios: Partial<RepositorioRifadores>) {
  const repo: RepositorioRifadores = { ...crearRepositorioEjemplo({ latencia: 0 }), origen: "api", ...cambios };
  await render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>
        <ProveedorBorrador hoy={HOY_CREACION}>{nodo}</ProveedorBorrador>
      </ProveedorApp>
    </ProveedorRepositorio>,
  );
}

describe("R10 · la foto del serial", () => {
  const borrador = {
    id: "RF-00001",
    paso: 5,
    actualizado: "2026-12-29T10:00:00-05:00",
    premio: { nombre: "Teléfono", categoria: "Celulares", valor: 3_000_000, fotos: 0, tieneVideo: false },
    evidencias: (["factura", "serial", "propiedad"] as const).map((id) => ({ id, nombre: id, estado: "Pendiente" })),
  } as unknown as BorradorRifa;

  async function conFoto(leerSerial: RepositorioRifadores["leerSerial"], escrito = "") {
    cambiarF5({ cargas: {}, vin: escrito, motor: "", serialLeido: null });
    await montar(<Evidencias />, {
      obtenerBorrador: async () => borrador,
      guardarBorrador: async (b) => b,
      subirArchivo: async () => ({ referencia: "ARC-1" }) as Awaited<ReturnType<RepositorioRifadores["subirArchivo"]>>,
      leerSerial,
    });
    await screen.findByLabelText("IMEI");
    if (escrito) await fireEvent.changeText(screen.getByLabelText("IMEI"), escrito);
    await fireEvent.press(await screen.findByText("Agregar foto del serial"));
    await fireEvent.press(await screen.findByText("Elegir un archivo"));
  }

  it("llena el IMEI vacío y dice si es el de la factura", async () => {
    const leer = jest.fn(async () => ({ serial: IMEI, enFactura: "coincide" as const }));
    await conFoto(leer);
    await waitFor(() => expect(leerF5().vin).toBe(IMEI));
    expect(leer).toHaveBeenCalledWith("RF-00001", "ARC-1", {});
    expect(await screen.findByText("Lo leímos de la foto. Es el mismo de la factura.")).toBeTruthy();
  });

  it("no pisa lo que la persona escribió", async () => {
    await conFoto(async () => ({ serial: IMEI }), "356938035643809");
    expect(await screen.findByText(`En la foto leímos ${IMEI}. Si el tuyo está bien, sigue.`)).toBeTruthy();
    expect(leerF5().vin).toBe("356938035643809");
  });

  it("si falla la lectura, la foto queda y no sale ningún error", async () => {
    await conFoto(async () => {
      throw new Error("sin red");
    });
    await waitFor(() => expect(leerF5().serialLeido).toBeNull());
    await waitFor(() => expect(leerF5().cargas.chasis?.estado).toBe("lista"));
    expect(leerF5().vin).toBe("");
  });
});

describe("R10 · una factura que no sirve", () => {
  it("se dice en su tarjeta y sale del borrador, que se sigue guardando", async () => {
    cambiarF5({ cargas: {}, vin: "", motor: "", serialLeido: null, lectura: "ninguna", facturaLeida: null });
    const guardados: BorradorRifa[] = [];
    await montar(<Evidencias />, {
      obtenerBorrador: async () =>
        ({
          id: "RF-00001", paso: 5, actualizado: "2026-12-30T10:00:00-05:00", premio: { nombre: "Bicicleta", categoria: "Bicicletas y deporte", valor: 3_200_000, fotos: 0, tieneVideo: false },
          evidencias: (["factura", "serial", "propiedad"] as const).map((id) => ({ id, nombre: id, estado: "Pendiente" })),
        }) as unknown as BorradorRifa,
      guardarBorrador: async (b) => {
        guardados.push(b);
        return b;
      },
    });
    await screen.findByLabelText("Número de serie");
    const poner = (estado: "lista" | "ilegible") => act(async () => cambiarF5({ cargas: { factura: { ...archivoLista("factura.pdf", 900, { referencia: "ARC-MALA" }), estado } } }));
    const deFactura = () => guardados[guardados.length - 1]?.evidencias.find((e) => e.id === "factura");
    await poner("lista");
    await waitFor(() => expect(deFactura()?.archivo).toBe("ARC-MALA"), { timeout: 3000 });
    await poner("ilegible");
    await waitFor(() => expect(deFactura()).toMatchObject({ estado: "Pendiente", archivo: undefined }), { timeout: 3000 });
  });
});

describe("Perfil público · la ciudad", () => {
  beforeEach(() => {
    mockPermiso.granted = false;
  });
  const sinCiudad = async (cambios: Partial<RepositorioRifadores>) => {
    const rifador = { ...(await crearRepositorioEjemplo().obtenerRifador()), ciudad: "" };
    await montar(<PerfilPublico />, { obtenerRifador: async () => rifador, ...cambios });
  };

  it("propone la de la cédula y no la guarda sola", async () => {
    const actualizarPerfil = jest.fn();
    await sinCiudad({ sugerirCiudad: async (p) => (p ? "Cali" : "Envigado"), actualizarPerfil });
    expect(await screen.findByText("Es la de tu cédula. Cámbiala si vives en otra.")).toBeTruthy();
    expect(screen.getAllByText("Envigado").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Elige tu ciudad\./)).toBeNull();
    expect(actualizarPerfil).not.toHaveBeenCalled();
  });

  it("«Usar mi ubicación» pide permiso y pone la ciudad donde está", async () => {
    await sinCiudad({ sugerirCiudad: async (p) => (p ? "Cali" : null) });
    await fireEvent.press(await screen.findByText("Usar mi ubicación"));
    expect(await screen.findByText("Es donde estás ahora. Cámbiala si no es la tuya.")).toBeTruthy();
  });

  it("sin propuesta, el motivo se dice una sola vez", async () => {
    await sinCiudad({ sugerirCiudad: async () => null });
    await screen.findByText("Usar mi ubicación");
    expect(screen.queryByText("Elige tu ciudad.")).toBeNull(); // el rojo bajo el campo espera a que lo toque; el motivo va junto al botón
  });
});
