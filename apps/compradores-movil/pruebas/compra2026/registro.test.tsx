/** Registro del jugador: leer la cédula, escribir los datos, menor de edad y el paso desde el pago. */
import { ErrorDatos, type EstadoRegistro } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import C6Pago from "@/pantallas/f1/C6Pago";
import PantallaRegistro, { olvidarRegistroAMedias } from "@/pantallas/compra2026/registro";
import { conBarras, datosDe, fechaEscrita, fechaIso, formularioDe, partirEnDos, porRevisarDe } from "@/pantallas/compra2026/registro-datos";
import { conParametros, limpiar, MOTO, rutas } from "../f1/ayuda";
import { pintarNuevo as pintar, repoCon, sinConexion } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("./ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());
jest.mock("expo-image-picker", () => ({
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: "file:///cedula.jpg", mimeType: "image/jpeg", fileSize: 1000 }] })),
}));

const SIN_REGISTRO: EstadoRegistro = { completo: false, requiereConfirmacion: false };

beforeEach(() => {
  limpiar();
  olvidarRegistroAMedias();
});

describe("del formulario a los datos de la norma", () => {
  it("parte nombres y apellidos sin romper los compuestos", () => {
    expect(partirEnDos("Laura Marcela")).toEqual(["Laura", "Marcela"]);
    expect(partirEnDos("  De la Cruz   Pérez ")).toEqual(["De la Cruz", "Pérez"]);
    expect(partirEnDos("Ana")).toEqual(["Ana", ""]);
    expect(partirEnDos("")).toEqual(["", ""]);
  });

  it("pone las barras de la fecha y la pasa al formato del servidor", () => {
    expect(conBarras("1403")).toBe("14/03");
    expect(conBarras("14032012999")).toBe("14/03/2012");
    expect(fechaIso("14/03/2012")).toBe("2012-03-14");
    expect(fechaIso("14/03")).toBe("14/03");
    expect(fechaEscrita("2012-03-14")).toBe("14/03/2012");
    expect(fechaEscrita(undefined)).toBe("");
  });

  it("no manda vacíos los datos que no se escribieron", () => {
    const d = datosDe({ tipoIdentificacion: "CC", correo: " ana@ejemplo.com ", segundoNombre: "Viejo" }, { ...formularioDe({ primerNombre: "Ana", primerApellido: "Ruiz" }) });
    expect(d).toMatchObject({ primerNombre: "Ana", primerApellido: "Ruiz", correo: "ana@ejemplo.com", autorizaDatos: true });
    expect(Object.keys(d)).not.toEqual(expect.arrayContaining(["segundoNombre"]));
    expect(d).not.toHaveProperty("vencimientoDocumento");
  });

  it("junta en un campo las dudas de los dos nombres", () => {
    expect(porRevisarDe(["primerNombre", "segundoNombre", "genero"])).toEqual(["nombres", "genero"]);
  });
});

describe("leer la cédula", () => {
  const subirLasDos = async () => {
    await fireEvent.press(await screen.findByRole("button", { name: "Subir una foto" }));
    expect(await screen.findByText("Ahora, el respaldo")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Subir una foto" }));
  };

  it("lleva las dos caras y deja los datos leídos para confirmar", async () => {
    const repo = repoCon({ estadoRegistro: async () => SIN_REGISTRO });
    const leer = jest.spyOn(repo, "leerDocumento");
    await pintar(<PantallaRegistro />, { repositorio: repo });
    await subirLasDos();
    expect(await screen.findByLabelText(/^Nombres/)).toBeTruthy();
    expect(leer.mock.calls[0]?.[0]).toMatchObject({ frente: { uri: "file:///cedula.jpg" }, reverso: { uri: "file:///cedula.jpg" } });
  });

  it("si no se alcanza a leer, deja intentar de nuevo o escribirlos", async () => {
    await pintar(<PantallaRegistro />, { repositorio: repoCon({ estadoRegistro: async () => SIN_REGISTRO }, { lecturaDocumento: "ilegible" }) });
    await subirLasDos();
    expect(await screen.findByText("No se alcanza a leer")).toBeTruthy();
    await fireEvent.press(screen.getByText("Prefiero escribirlos"));
    expect(await screen.findByLabelText(/^Nombres/)).toBeTruthy();
  });

  it("sin conexión no dice que la foto salió mal", async () => {
    await pintar(<PantallaRegistro />, { repositorio: repoCon({ estadoRegistro: async () => SIN_REGISTRO, leerDocumento: sinConexion }) });
    await subirLasDos();
    expect(await screen.findByText("Revisa tu conexión e intenta de nuevo.")).toBeTruthy();
  });

  it("si la cédula es de un menor, se cierra ahí y no deja escribirlos", async () => {
    const menor = async () => Promise.reject(new ErrorDatos("menor_de_edad", "Para jugar en Clover debes tener 18 años o más."));
    await pintar(<PantallaRegistro />, { repositorio: repoCon({ estadoRegistro: async () => SIN_REGISTRO, leerDocumento: menor }) });
    await subirLasDos();
    expect(await screen.findByText("Aún no puedes comprar")).toBeTruthy();
    expect(screen.queryByText("Prefiero escribirlos")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Ir a Descubrir" }));
    expect(rutas.navigate).toHaveBeenCalledWith("/descubrir");
  });

  it("si no carga, ofrece reintentar", async () => {
    await pintar(<PantallaRegistro />, { repositorio: repoCon({ estadoRegistro: sinConexion }) });
    expect(await screen.findByRole("button", { name: /reintentar|Intentar de nuevo/i })).toBeTruthy();
  });
});

describe("del pago al registro", () => {
  const pagar = async (estado: EstadoRegistro) => {
    const repo = repoCon({ estadoRegistro: async () => estado, modo: "api" } as never);
    const r = await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    conParametros({ reserva: r.id });
    await pintar(<C6Pago />, { repositorio: repo });
    return r.id;
  };

  it("sin registro, lleva a llenarlo antes de la pasarela", async () => {
    const id = await pagar(SIN_REGISTRO);
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(`/compra/${id}/registro`));
  });

  it("con el registro completo, se queda en el pago", async () => {
    await pagar({ completo: true, requiereConfirmacion: false });
    expect(await screen.findByRole("button", { name: /^Pagar/ })).toBeTruthy();
    expect(rutas.replace).not.toHaveBeenCalled();
  });
});
