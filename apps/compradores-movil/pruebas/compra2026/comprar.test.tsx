/** Comprar: combos, compra mínima, ciudad, catálogo por lugar y ubicación al reservar. */
import { ErrorDatos } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, ScrollView } from "react-native";
import { olvidarPreferencias, leerPreferencia } from "@/datos/preferencias";
import { olvidarCiudad } from "@/estado/ciudad";
import { compra } from "@/pantallas/f1/comun/compra";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import C2Ficha from "@/pantallas/f1/C2Ficha";
import C4Numeros from "@/pantallas/f1/C4Numeros";
import C6Pago from "@/pantallas/f1/C6Pago";
import Ciudad from "@/pantallas/compra2026/Ciudad";
import { olvidarViaje } from "@/pantallas/compra2026/lugar";
import { conParametros, limpiar, MOTO, rutas } from "../f1/ayuda";
import { COMBO, MINIMO, NEVERA_MEDELLIN, permisos, pintarNuevo as pintar, repoCon, sinConexion } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("./ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

const CALI = { latitud: 3.43, longitud: -76.52, precision: 20 };
const MEDELLIN = { latitud: 6.246, longitud: -75.58, precision: 20 };

beforeEach(() => {
  limpiar();
  olvidarPreferencias();
  olvidarCiudad();
  olvidarViaje();
  Object.assign(permisos().__permiso, { estado: "sin_preguntar", ubicacion: null });
});

describe("catálogo", () => {
  it("usa la ciudad del registro y no pide la ubicación al abrir", async () => {
    await pintar(<C1Rifas />);
    expect(await screen.findByRole("button", { name: "Ciudad: Medellín. Cambiar" })).toBeTruthy();
    expect(permisos().__permiso.solicitar).not.toHaveBeenCalled();
  });

  it("se cambia de ciudad escribiéndola y queda guardada", async () => {
    await pintar(<C1Rifas />);
    await fireEvent.press(await screen.findByRole("button", { name: "Ciudad: Medellín. Cambiar" }));
    await fireEvent.changeText(await screen.findByPlaceholderText("Busca tu municipio"), "cali");
    await fireEvent.press(await screen.findByRole("radio", { name: /^Cali/ }));
    expect(await screen.findByRole("button", { name: "Ciudad: Cali. Cambiar" })).toBeTruthy();
    expect(screen.getByText("Ahora ves las rifas de Cali.")).toBeTruthy();
    expect(leerPreferencia("ciudad")).toContain("76001");
  });

  it("dice si no encontró el municipio o si falló la búsqueda", async () => {
    const repo = repoCon({ buscarMunicipios: jest.fn(async () => []) });
    await pintar(<C1Rifas />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: /^Ciudad:/ }));
    await fireEvent.changeText(await screen.findByPlaceholderText("Busca tu municipio"), "xxxx");
    expect(await screen.findByText("No encontramos ese municipio. Revisa cómo lo escribiste.")).toBeTruthy();
    repo.buscarMunicipios = sinConexion;
    await fireEvent.changeText(screen.getByPlaceholderText("Busca tu municipio"), "xxxxy");
    expect(await screen.findByText("No pudimos buscar. Revisa tu conexión.")).toBeTruthy();
  });
});

describe("elegir la ciudad", () => {
  it("solo mira la ubicación cuando se toca el botón; sin permiso queda la lista", async () => {
    permisos().__permiso.solicitar.mockResolvedValueOnce("denegado");
    await pintar(<Ciudad />);
    expect(permisos().__permiso.solicitar).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole("button", { name: "Usar mi ubicación" }));
    expect(await screen.findByText("No tenemos permiso para ver tu ubicación. Elige tu ciudad en la lista.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Elegir mi ciudad" }));
    expect(await screen.findByPlaceholderText("Busca tu municipio")).toBeTruthy();
  });

  it.each([
    ["Descubrir", { de: "descubrir" }, "/descubrir"],
    ["Rifas", {}, "/rifas?orden=cerca"],
  ])("al elegirla desde %s vuelve allá", async (_nombre, parametros, destino) => {
    conParametros(parametros);
    await pintar(<Ciudad />);
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir mi ciudad" }));
    await fireEvent.changeText(await screen.findByPlaceholderText("Busca tu municipio"), "bello");
    await fireEvent.press(await screen.findByText(/^Bello/));
    expect(rutas.dismissTo).toHaveBeenCalledWith(destino);
  });
});

describe("ficha", () => {
  it("un combo muestra cada premio y su valor", async () => {
    conParametros({ id: COMBO });
    await pintar(<C2Ficha />);
    expect((await screen.findAllByText("Apartamento en Bello")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Renault Kwid 2027").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Moto Honda CB 125F").length).toBeGreaterThan(0);
  });

  it("con compra mínima dice desde cuántos y por qué", async () => {
    conParametros({ id: MINIMO });
    await pintar(<C2Ficha />);
    await fireEvent.press(await screen.findByRole("button", { name: /Se compra desde 5 boletos/ }));
    expect(await screen.findByText(/cada pago tiene un costo fijo/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver rifas sin mínimo" }));
    expect(rutas.navigate).toHaveBeenCalledWith("/rifas?minimo=no");
  });
});

describe("compra mínima", () => {
  it("arranca con cinco al azar y reserva los cinco", async () => {
    conParametros({ rifaId: MINIMO });
    const repo = await pintar(<C4Numeros />);
    const espia = jest.spyOn(repo, "reservar");
    await fireEvent.press(await screen.findByRole("button", { name: /^Reservar 5/ }));
    await waitFor(() => expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\//)));
    expect(espia.mock.calls[0]?.[1]).toHaveLength(5);
  });

  it("si se va un número, lo dice y completa al azar los cinco", async () => {
    conParametros({ rifaId: MINIMO });
    const base = repoCon();
    let ido = "";
    const reservar = jest.fn(async (id: string, numeros: string[]) => {
      if (!ido) {
        ido = numeros[0] ?? "";
        throw new ErrorDatos("no_disponible", "Ya no está", { numeros: [ido] });
      }
      return repoCon().reservar(id, numeros);
    });
    base.reservar = reservar as typeof base.reservar;
    await pintar(<C4Numeros />, { repositorio: base });
    await fireEvent.press(await screen.findByRole("button", { name: /^Reservar 5/ }));
    expect(await screen.findByText(/se nos fue$/)).toBeTruthy();
    expect(screen.getByText(/te falta 1 para completar 5\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cambiarlo al azar" }));
    await waitFor(() => expect(screen.queryByText(ido)).toBeNull());
    await fireEvent.press(await screen.findByRole("button", { name: /^Reservar 5/ }));
    await waitFor(() => expect(reservar).toHaveBeenCalledTimes(2));
    expect(reservar.mock.calls[1]?.[1]).toHaveLength(5);
    expect(reservar.mock.calls[1]?.[1]).not.toContain(ido);
  });
});

describe("ubicación al reservar", () => {
  const conUbicacion = () => {
    const base = repoCon();
    const original = base.reservar.bind(base);
    const reservar = jest.fn(async (...a: Parameters<typeof original>) => {
      if (!a[2]?.ubicacion) throw new ErrorDatos("ubicacion_requerida", "Confirma dónde estás.");
      return original(...a);
    });
    base.reservar = reservar;
    return { base, reservar };
  };
  const llegar = async (base: ReturnType<typeof repoCon>) => {
    const [libre = ""] = await base.alAzar(NEVERA_MEDELLIN, 1);
    compra.guardarSeleccion(NEVERA_MEDELLIN, [libre]);
    conParametros({ rifaId: NEVERA_MEDELLIN });
    await pintar(<C4Numeros />, { repositorio: base });
    await fireEvent.press(await screen.findByRole("button", { name: /^Reservar/ }));
    expect(await screen.findByText("Confirma que estás en Medellín")).toBeTruthy();
    expect(permisos().__permiso.solicitar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Usar mi ubicación" }));
  };

  it("en el lugar de la rifa, reserva con la ubicación", async () => {
    permisos().__permiso.ubicacion = MEDELLIN;
    const { base, reservar } = conUbicacion();
    await llegar(base);
    await waitFor(() => expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\//)));
    expect(reservar).toHaveBeenLastCalledWith(NEVERA_MEDELLIN, [expect.any(String)], { ubicacion: MEDELLIN });
  });

  it("en otra ciudad no reserva y ofrece las rifas de allá", async () => {
    permisos().__permiso.ubicacion = CALI;
    const { base, reservar } = conUbicacion();
    await llegar(base);
    expect(await screen.findByText("Estás en Cali")).toBeTruthy();
    expect(reservar).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Ver rifas para Cali" }));
    expect(rutas.navigate).toHaveBeenCalledWith("/rifas?orden=cerca");
  });

  it("si el servidor responde por donde vive, pregunta dónde está antes de decir que no", async () => {
    permisos().__permiso.ubicacion = MEDELLIN;
    const base = repoCon();
    const original = base.reservar.bind(base);
    base.reservar = jest.fn(async (...a: Parameters<typeof original>) => {
      if (!a[2]?.ubicacion) throw new ErrorDatos("fuera_de_lugar", "Esta rifa solo se vende en Medellín.", { tuLugar: { municipio: "76001", municipioNombre: "Cali", origen: "registro" } });
      return original(...a);
    });
    await llegar(base);
    await waitFor(() => expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\//)));
    expect(screen.queryByText("Vives en Cali")).toBeNull();
  });

  it("si la ubicación llega poco exacta, no dice que está en otra ciudad", async () => {
    permisos().__permiso.ubicacion = { ...CALI, precision: 90_000 };
    const { base, reservar } = conUbicacion();
    await llegar(base);
    expect(await screen.findByText("No sabemos en qué municipio estás")).toBeTruthy();
    expect(reservar).toHaveBeenCalledTimes(1);
  });

  it("sin permiso dice cómo activarla y deja reintentar", async () => {
    permisos().__permiso.solicitar.mockResolvedValueOnce("denegado");
    const { base, reservar } = conUbicacion();
    await llegar(base);
    expect(await screen.findByText("No pudimos ver tu ubicación")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Abrir ajustes" }));
    expect(permisos().abrirAjustesTelefono).toHaveBeenCalled();
    expect(reservar).toHaveBeenCalledTimes(1);
  });
});

describe("la hoja del medio de pago", () => {
  const abrir = async () => {
    const repo = repoCon();
    const r = await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    conParametros({ reserva: r.id });
    compra.setMedio("nequi");
    await pintar(<C6Pago />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: /^Pagar/ }));
    return screen.findByLabelText(/^Celular/);
  };

  it("deja escribir el celular y lo separa", async () => {
    const campo = await abrir();
    await fireEvent.changeText(campo, "3001234567");
    expect(screen.getByDisplayValue("300 123 4567")).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue("300 123 4567"), "300 123 456");
    expect(screen.getByDisplayValue("300 123 456")).toBeTruthy();
  });

  it("la X la cierra de una vez, sin preguntar, para elegir otro medio", async () => {
    await abrir();
    await fireEvent.press(screen.getByRole("button", { name: /^Cerrar/ }));
    expect(screen.queryByText("¿Cancelar el pago?")).toBeNull();
    await waitFor(() => expect(screen.queryByLabelText(/^Celular/)).toBeNull());
    expect(screen.getByRole("button", { name: /^Medio de pago: Nequi/ })).toBeTruthy();
  });
});

describe("pagar un combo", () => {
  it("no deja pagar hasta confirmar el lugar y la mayoría de edad", async () => {
    const repo = repoCon();
    const r = await repo.reservar(COMBO, await repo.alAzar(COMBO, 1));
    conParametros({ reserva: r.id });
    await pintar(<C6Pago />, { repositorio: repo });
    const decir = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    const llevar = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (a: unknown) => void }, "scrollTo").mockImplementation(() => undefined);
    await fireEvent.press(await screen.findByRole("button", { name: /^Pagar/ }));
    expect(screen.getByText("Confírmalo para pagar.")).toBeTruthy();
    /* La casilla puede estar fuera de la pantalla: se baja hasta ella y se dice. */
    expect(llevar).toHaveBeenCalledTimes(1);
    expect(decir).toHaveBeenCalledWith("Confírmalo para pagar.");
    expect(screen.queryByText("¿Cancelar el pago?")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Pagar/ })).toHaveLength(1);
    await fireEvent.press(screen.getByRole("checkbox"));
    expect(screen.queryByText("Confírmalo para pagar.")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Pagar/ }));
    /* Se vende solo en Antioquia: antes de la pasarela confirma dónde está. */
    expect(await screen.findByText("Confirma que estás en Antioquia")).toBeTruthy();
  });
});

it("una rifa normal no pide mínimo ni ubicación", async () => {
  conParametros({ id: MOTO });
  await pintar(<C2Ficha />);
  await screen.findAllByText(/Moto Yamaha/);
  expect(screen.queryByText(/Se compra desde/)).toBeNull();
});
