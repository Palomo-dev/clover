/**
 * Comprar y volver: las pestañas quedan montadas, así que Boletos, Rifas, el perfil del rifador, el boleto y Descubrir
 * tienen que pedir otra vez al regresar. Y lo vendido nunca se dice «0 %» si ya se vendió algo.
 */
import type { BoletoConRifa, RepositorioCompradores, Rifa } from "@clover/datos-compradores";
import { act, screen, waitFor, within } from "@testing-library/react-native";
import * as Router from "expo-router";
import C17Descubrir from "@/pantallas/f1/C17Descubrir";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import C2Ficha from "@/pantallas/f1/C2Ficha";
import C10DetalleBoleto from "@/pantallas/f2/C10DetalleBoleto";
import C12Ganaste from "@/pantallas/f2/C12Ganaste";
import C9Boletos from "@/pantallas/f2/C9Boletos";
import C19Rifador from "@/pantallas/f3/C19Rifador";
import { conParametros, limpiar, MOTO, pintar } from "../f1/ayuda";
import { crearRepoPrueba } from "../utilidades";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react") as { useEffect: (f: () => () => void, d: unknown[]) => void };
  const focos = new Set<() => void>();
  return {
    ...(jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => object }).fabricaRouter(),
    __focos: focos,
    useFocusEffect: (cb: () => void) =>
      useEffect(() => {
        focos.add(cb);
        cb();
        return () => void focos.delete(cb);
      }, [cb]),
  };
});
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: () => (jest.requireActual("react") as { useState: <T>(f: () => T) => [T] }).useState(() => ({ play: () => {}, pause: () => {}, addListener: () => ({ remove: () => {} }) }))[0],
}));

/** Regresa a la pantalla que se quedó montada. */
const volver = () => act(async () => (Router as unknown as { __focos: Set<() => void> }).__focos.forEach((f) => f()));

const mil = (rifa: Rifa, vendidos: number): Rifa => ({ ...rifa, cantidadBoletos: 1000, vendidos, reservados: 0 });

beforeEach(limpiar);

it("el premio muestra el paso nuevo al volver de escoger «en persona»", async () => {
  const base = crearRepoPrueba();
  const hecho = await base.reclamo("b-0058");
  const pendiente = { ...hecho, modalidadIdentidad: undefined, entrega: undefined, pasos: { identidad: "pendiente" as const, entrega: "pendiente" as const, declaracion: "pendiente" as const } };
  let reclamo: typeof hecho = pendiente;
  conParametros({ boletoId: "b-0058" });
  await pintar(<C12Ganaste />, { repositorio: { ...base, reclamo: async () => reclamo } });
  expect(await screen.findByText("Verificar mi identidad")).toBeTruthy();
  reclamo = { ...pendiente, modalidadIdentidad: "en_persona", identidadVista: false, enLaApp: "disponible", pasos: { ...pendiente.pasos, identidad: "hecho" } };
  await volver();
  expect(await screen.findByText("En persona")).toBeTruthy();
  expect(screen.queryByText("Verificar mi identidad")).toBeNull();
});

describe("Boletos después de comprar", () => {
  const conCompras = async () => {
    const base = crearRepoPrueba();
    const [primero, ...resto] = await base.boletos();
    const antes = [primero!, ...resto];
    const { rifa, rifador } = await base.rifa("carro-electrico-2027");
    const nuevos: BoletoConRifa[] = ["0011", "0012", "0013", "0014"].map((numero) => ({ ...primero!, rifa, rifador, boleto: { ...primero!.boleto, id: `b-${numero}`, rifaId: rifa.id, numero, estado: "en_venta" } }));
    return { base, antes, despues: [...antes, ...nuevos], rifa };
  };

  it("al volver salen los nuevos, agrupados por su rifa, y el total los cuenta", async () => {
    const { base, antes, despues, rifa } = await conCompras();
    let lista = antes;
    await pintar(<C9Boletos />, { repositorio: { ...base, boletos: async () => lista } });
    expect(await screen.findByText("4 rifas · 4 boletos")).toBeTruthy();
    expect(screen.queryByTestId(`grupo-${rifa.id}`)).toBeNull();
    lista = despues;
    await volver();
    expect(await screen.findByText("5 rifas · 8 boletos")).toBeTruthy();
    expect(within(screen.getByTestId(`grupo-${rifa.id}`)).getAllByLabelText(/^Abrir el boleto 0+1[1-4]$/)).toHaveLength(4);
  });

  it("si al volver no hay conexión, queda la lista de antes y se avisa", async () => {
    const { base, antes } = await conCompras();
    let falla = false;
    await pintar(<C9Boletos />, { repositorio: { ...base, boletos: async () => (falla ? Promise.reject(new Error("red")) : antes) } });
    await screen.findByText("4 rifas · 4 boletos");
    falla = true;
    await volver();
    expect(await screen.findByText("No pudimos actualizar. Revisa tu conexión.")).toBeTruthy();
    expect(screen.getByText("4 rifas · 4 boletos")).toBeTruthy();
    falla = false;
    await volver();
    await waitFor(() => expect(screen.queryByText("No pudimos actualizar. Revisa tu conexión.")).toBeNull());
  });

  it("una respuesta vieja que llega tarde no borra los boletos nuevos", async () => {
    const { base, antes, despues } = await conCompras();
    const llegadas: ((l: BoletoConRifa[]) => void)[] = [];
    await pintar(<C9Boletos />, { repositorio: { ...base, boletos: () => new Promise<BoletoConRifa[]>((listo) => llegadas.push(listo)) } });
    await volver();
    await act(async () => llegadas[1]!(despues));
    expect(await screen.findByText("5 rifas · 8 boletos")).toBeTruthy();
    await act(async () => llegadas[0]!(antes));
    expect(screen.getByText("5 rifas · 8 boletos")).toBeTruthy();
  });

  it("la tarjeta del premio dice con cuántos boletos jugó: el total cuadra con lo que se ve", async () => {
    const { base, antes } = await conCompras();
    const ganador = antes.find((b) => b.boleto.estado === "ganador")!;
    const otros = Array.from({ length: 9 }, (_, i): BoletoConRifa => ({ ...ganador, boleto: { ...ganador.boleto, id: `n-${i}`, numero: `090${i}`, estado: "no_ganador" } }));
    await pintar(<C9Boletos />, { repositorio: { ...base, boletos: async () => [ganador, ...otros] } });
    expect(await screen.findByText("1 rifa · 10 boletos")).toBeTruthy();
    expect(screen.getByText("Jugaste con 10 boletos")).toBeTruthy();
  });
});

describe("Lo vendido después de comprar", () => {
  /** Las rifas del ejemplo, con 1.000 boletos y lo vendido que diga `vendidos()`. */
  const conVentas = (vendidos: () => number): RepositorioCompradores => {
    const base = crearRepoPrueba({ vivo: { escenas: {} } });
    return {
      ...base,
      rifas: async (f) => (await base.rifas(f)).map((r) => mil(r, vendidos())),
      rifa: async (id) => {
        const r = await base.rifa(id);
        return { ...r, rifa: mil(r.rifa, vendidos()) };
      },
      rifasDeRifador: async (id) => {
        const r = await base.rifasDeRifador(id);
        return { ...r, activas: r.activas.map((x) => mil(x, vendidos())) };
      },
      descubrirPagina: async (o) => {
        const p = await base.descubrirPagina(o);
        return { ...p, items: p.items.map((x) => ({ ...x, rifa: mil(x.rifa, vendidos()) })) };
      },
      suscribirConteos: () => () => undefined,
    };
  };

  it("la lista de Rifas cambia al volver, y 4 de 1.000 no es «0 %»", async () => {
    let n = 0;
    await pintar(<C1Rifas />, { repositorio: conVentas(() => n) });
    expect((await screen.findAllByText("1.000 disponibles")).length).toBeGreaterThan(0);
    n = 4;
    await volver();
    expect((await screen.findAllByText("996 disponibles")).length).toBeGreaterThan(0);
    expect(screen.queryByText("1.000 disponibles")).toBeNull();
    expect(screen.getAllByText("Menos del 1 %").length).toBeGreaterThan(0);
    expect(screen.queryByText("0 %")).toBeNull();
  });

  it("la ficha dice «Menos del 1 %» y la barra se alcanza a ver", async () => {
    conParametros({ id: MOTO });
    await pintar(<C2Ficha />, { repositorio: conVentas(() => 4) });
    expect(await screen.findByText("Menos del 1 %")).toBeTruthy();
    const barra = screen.getByLabelText(/^Menos del 1 % vendido\. 4 vendidos, 996 disponibles/);
    expect(within(barra).getByTestId("avance")).toHaveStyle({ width: "2%" });
  });

  it("el perfil del rifador se pone al día al volver", async () => {
    let n = 0;
    conParametros({ id: "motos-del-valle" });
    await pintar(<C19Rifador />, { repositorio: conVentas(() => n) });
    await waitFor(() => expect(screen.getAllByLabelText(/, 0 % vendido/).length).toBeGreaterThan(0));
    n = 4;
    await volver();
    await waitFor(() => expect(screen.getAllByLabelText(/, Menos del 1 % vendido/).length).toBeGreaterThan(0));
  });

  it("el boleto abierto muestra los que se compraron después", async () => {
    conParametros({ id: "b-0427" });
    const base = crearRepoPrueba();
    const lista = await base.boletos();
    const mio = lista.find((b) => b.boleto.id === "b-0427")!;
    let mios = lista;
    await pintar(<C10DetalleBoleto />, { repositorio: { ...base, boletos: async () => mios } });
    await screen.findAllByText(/0427/);
    expect(screen.queryByText("0999")).toBeNull();
    mios = [...lista, { ...mio, boleto: { ...mio.boleto, id: "b-0999", numero: "0999" } }];
    await volver();
    expect((await screen.findAllByText("0999")).length).toBeGreaterThan(0);
  });

  it("Descubrir cambia los disponibles del video al volver", async () => {
    let n = 0;
    await pintar(<C17Descubrir />, { repositorio: conVentas(() => n) });
    expect((await screen.findAllByText(/1\.000 disponibles$/)).length).toBeGreaterThan(0);
    n = 4;
    await volver();
    expect((await screen.findAllByText(/996 disponibles$/)).length).toBeGreaterThan(0);
  });
});
