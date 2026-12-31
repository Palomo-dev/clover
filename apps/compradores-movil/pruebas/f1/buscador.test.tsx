import { ErrorDatos, NADA_HALLADO, type Hallazgo, type RifadorHallado, type RifaHallada } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { leerPreferencia, olvidarPreferencias } from "@/datos/preferencias";
import Buscar from "@/pantallas/buscar/Buscar";
import { recordarBusqueda } from "@/pantallas/buscar/recientes";
import Resultados from "@/pantallas/buscar/Resultados";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import { crearRepoPrueba } from "../utilidades";
import { conParametros, limpiar, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

const CAJA = "Busca un premio o un rifador";
const eh: RifadorHallado = { id: "US-1", nombre: "Electro Hogar Cali S.A.S.", iniciales: "EH", alias: "electrohogar", ciudad: "Cali", verificado: true, rifasEnVenta: 2, loSigo: false };
const lavadora: RifaHallada = { id: "RF-00142", nombre: "Lavadora 20 kg", categoria: "Electrodomésticos", rifadorId: "US-1", rifadorNombre: eh.nombre, rifadorVerificado: true, precioBoleto: 45000, fechaSorteo: "2099-01-08T22:30:00-05:00", loteria: "Lotería de Bogotá", estado: "en_venta", estadoTexto: "En venta" };
const lista = <T,>(...items: T[]) => ({ items, total: items.length });
const hallazgo = (h: Partial<Hallazgo>): Hallazgo => ({ ...NADA_HALLADO, palabras: ["electro"], ...h });

function repoCon(buscar: (q: string) => Hallazgo | Error) {
  const repo = crearRepoPrueba();
  repo.buscar = jest.fn((q: string) => {
    const r = buscar(q);
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  });
  return repo;
}
async function escribir(q: string, buscar: (q: string) => Hallazgo | Error) {
  const repositorio = await pintar(<Buscar />, { repositorio: repoCon(buscar) });
  await fireEvent.changeText(screen.getByLabelText(CAJA), q);
  return repositorio;
}

beforeEach(() => {
  limpiar();
  olvidarPreferencias();
});

describe("Buscador", () => {
  it("la caja de Rifas abre el buscador", async () => {
    await pintar(<C1Rifas />);
    await fireEvent.press(await screen.findByRole("button", { name: CAJA }));
    expect(rutas.push).toHaveBeenCalledWith("/buscar");
  });

  it("la primera vez muestra qué se puede buscar; después, lo que buscó, y se puede borrar", async () => {
    await pintar(<Buscar />);
    expect(screen.getByText("También puedes buscar por")).toBeTruthy();
    expect(screen.queryByText("Lo que buscaste")).toBeNull();
    recordarBusqueda("lavadora");
    recordarBusqueda("iphone");
    expect(await screen.findByText("Lo que buscaste")).toBeTruthy();
    expect(screen.getByText("Lo que buscas se guarda solo en este celular.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar iphone" }));
    expect(leerPreferencia("busquedas")).toBe('["lavadora"]');
    await fireEvent.press(screen.getByRole("link", { name: "Borrar todo" }));
    await waitFor(() => expect(screen.queryByText("Lo que buscaste")).toBeNull());
  });

  it("una categoría abre Rifas con ella puesta", async () => {
    await pintar(<Buscar />);
    await fireEvent.press(screen.getByRole("button", { name: "Motos" }));
    expect(rutas.dismissTo).toHaveBeenCalledWith({ pathname: "/rifas", params: expect.objectContaining({ categoria: "Motos" }) as unknown });
  });

  it("al escribir salen rifadores y rifas; al tocar una, la abre y recuerda lo buscado", async () => {
    await escribir("electro", () => hallazgo({ rifadores: lista(eh), rifas: { items: [lavadora], total: 9 } }));
    expect(await screen.findByRole("button", { name: "Electro Hogar Cali S.A.S., Verificado, electrohogar, Cali, 2 rifas" })).toBeTruthy();
    const fila = screen.getByRole("button", { name: /^Lavadora 20 kg, Electro Hogar Cali S\.A\.S\., Sortea en / });
    await fireEvent.press(screen.getByRole("button", { name: "Ver todo lo de «electro»" }));
    expect(rutas.push).toHaveBeenLastCalledWith({ pathname: "/resultados", params: { q: "electro", ver: "rifas" } });
    await fireEvent.press(fila);
    expect(rutas.push).toHaveBeenLastCalledWith({ pathname: "/rifa/[id]", params: { id: "RF-00142" } });
    expect(leerPreferencia("busquedas")).toBe('["electro"]');
  });

  it("un rifador sin rifas sale igual y se puede seguir", async () => {
    const repo = await escribir("electro", () => hallazgo({ rifadores: lista({ ...eh, rifasEnVenta: 0 }), parecidas: { son: "parecidas", rifas: [lavadora], rifadores: [] } }));
    repo.seguir = jest.fn(() => Promise.resolve());
    expect(await screen.findByText("Hoy no tiene rifas en venta")).toBeTruthy();
    expect(screen.getByText("Rifas parecidas")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Seguir, Electro Hogar Cali S.A.S." }));
    expect(await screen.findByRole("button", { name: "Siguiendo, Electro Hogar Cali S.A.S." })).toBeTruthy();
    expect(repo.seguir).toHaveBeenCalledWith("US-1", true);
  });

  it("con una letra mal dice qué buscó y deja buscar tal cual", async () => {
    const repo = await escribir("labadora", () => hallazgo({ palabras: ["lavadora"], corregido: "lavadora", rifas: lista(lavadora) }));
    expect(await screen.findByText(/Mostramos resultados de/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Buscar «labadora» tal como está" }));
    await waitFor(() => expect(repo.buscar).toHaveBeenLastCalledWith("labadora", expect.objectContaining({ exacto: true })));
  });

  it("por código muestra la rifa en grande", async () => {
    await escribir("rf 142", () => hallazgo({ palabras: [], rifas: lista(lavadora), rifadores: lista(eh) }));
    expect(await screen.findByText("Rifa RF-00142")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver la rifa" }));
    expect(rutas.push).toHaveBeenCalledWith({ pathname: "/rifa/[id]", params: { id: "RF-00142" } });
  });

  it("sin nada igual ofrece otras y al Asistente, sin llamarlas parecidas si no lo son", async () => {
    await escribir("bicicleta", () => hallazgo({ parecidas: { son: "otras", rifas: [lavadora], rifadores: [] } }));
    expect(await screen.findByText("No encontramos «bicicleta»")).toBeTruthy();
    expect(screen.getByText("Otras rifas")).toBeTruthy();
    expect(screen.queryByText("Esto es lo más parecido.")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Preguntarle" }));
    expect(rutas.push).toHaveBeenCalledWith("/asistente");
  });

  it("sin conexión busca en lo último que cargó y lo dice", async () => {
    const repo = repoCon(() => new ErrorDatos("sin_conexion", "Sin conexión."));
    repo.buscarEnLoCargado = () => hallazgo({ palabras: ["lavadora"], rifas: lista(lavadora) });
    await pintar(<Buscar />, { repositorio: repo });
    await fireEvent.changeText(screen.getByLabelText(CAJA), "lavadora");
    expect(await screen.findByText("Sin conexión.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Lavadora 20 kg/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Volver a intentar" })).toBeTruthy();
  });

  it("si falla, lo escrito sigue ahí y se puede reintentar", async () => {
    let falla = true;
    await escribir("electro", () => (falla ? new ErrorDatos("desconocido", "x") : hallazgo({ rifas: lista(lavadora) })));
    expect(await screen.findByText("No pudimos buscar")).toBeTruthy();
    expect(screen.getByLabelText(CAJA).props.value).toBe("electro");
    falla = false;
    await fireEvent.press(screen.getByRole("button", { name: "Volver a intentar" }));
    expect(await screen.findByRole("button", { name: /^Lavadora 20 kg/ })).toBeTruthy();
  });
});

describe("Ver todo", () => {
  it("cambia entre rifas y rifadores, trae más al bajar y deja seguir", async () => {
    conParametros({ q: "electro", ver: "rifas" });
    const repositorio = crearRepoPrueba();
    const otra = { ...lavadora, id: "RF-00143", nombre: "Nevera 400 L" };
    repositorio.buscar = jest.fn((_q: string, o?: { pagina?: number }) =>
      Promise.resolve(hallazgo(o?.pagina === 2 ? { rifas: { items: [otra], total: 2 } } : { rifas: { items: [lavadora], total: 2, siguiente: 2 }, rifadores: lista(eh) })),
    );
    repositorio.seguir = jest.fn(() => Promise.resolve());
    await pintar(<Resultados />, { repositorio });
    expect(await screen.findByRole("button", { name: "Rifas · 2" })).toBeTruthy();
    await fireEvent(screen.getByTestId("lista-hallada"), "endReached");
    expect(await screen.findByRole("button", { name: /^Nevera 400 L/ })).toBeTruthy();
    expect(repositorio.buscar).toHaveBeenLastCalledWith("electro", expect.objectContaining({ solo: "rifas", pagina: 2 }));
    await fireEvent.press(screen.getByRole("button", { name: "Rifadores · 1" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Seguir, Electro Hogar Cali S.A.S." }));
    expect(await screen.findByRole("button", { name: "Siguiendo, Electro Hogar Cali S.A.S." })).toBeTruthy();
    expect(repositorio.seguir).toHaveBeenCalledWith("US-1", true);
  });

  it("la caja vuelve al buscador con lo escrito", async () => {
    conParametros({ q: "electro", ver: "rifas" });
    await pintar(<Resultados />, { repositorio: repoCon(() => hallazgo({ rifas: lista(lavadora) })) });
    await fireEvent.press(await screen.findByRole("button", { name: CAJA }));
    expect(rutas.dismissTo).toHaveBeenCalledWith({ pathname: "/buscar", params: expect.objectContaining({ q: "electro" }) as unknown });
  });
});
