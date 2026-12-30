/** Recibir: combo premio por premio, código de entrega, respaldo, sorteo y recordatorio. */
import { ErrorDatos } from "@clover/datos-compradores";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import C14Entrega from "@/pantallas/f2/C14Entrega";
import C11Resultado from "@/pantallas/f2/C11Resultado";
import C15Verificador from "@/pantallas/f2/C15Verificador";
import Respaldo from "@/pantallas/compra2026/Respaldo";
import RespaldoPremio from "@/pantallas/compra2026/RespaldoPremio";
import Sorteo from "@/pantallas/compra2026/Sorteo";
import { rutaDeEnlace } from "@/pantallas/cuenta/rutas";
import { conParametros, limpiar, MOTO, rutas } from "../f1/ayuda";
import { pintarNuevo as pintar, repoCon, sinConexion } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("./ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

jest.mock("expo-image-picker", () => ({
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: "file:///firma.jpg", mimeType: "image/jpeg", fileSize: 1000 }] })),
}));

beforeEach(limpiar);
afterEach(() => jest.useRealTimers());

/** Solo cambia la fecha: los temporizadores siguen siendo los de verdad, porque la pantalla tiene animaciones que no terminan. */
const RELOJES = ["hrtime", "nextTick", "performance", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout"] as const;
const fijarHoy = (hoy: string) => jest.useFakeTimers({ now: new Date(hoy), doNotFake: [...RELOJES] });

describe("código de entrega", () => {
  const ver = async (boletoId: string, repo = repoCon()) => {
    conParametros({ boletoId });
    await pintar(<C14Entrega />, { repositorio: repo });
    return within(await screen.findByTestId("tarjeta-codigo"));
  };

  it("se muestra al pedirlo, y al pedir otro avisa que el anterior ya no sirve", async () => {
    const tarjeta = await ver("b-0058-acordado");
    expect(tarjeta.getByText("Muéstralo solo cuando tengas el premio en tus manos.")).toBeTruthy();
    expect(screen.queryByTestId("codigo-entrega")).toBeNull();
    await fireEvent.press(tarjeta.getByRole("button", { name: "Ver mi código" }));
    const primero = (await screen.findByTestId("codigo-entrega")).props.children as string;
    expect(primero).toMatch(/^[0-9A-Z]{4}-?[0-9A-Z]{4}$/);
    expect(screen.getByTestId("codigo-entrega").props.accessibilityLabel).toBe(`Tu código es ${primero.split("").join(" ")}`);
    await fireEvent.press(tarjeta.getByRole("button", { name: "Pedir otro código" }));
    expect(await screen.findByText(/Este es tu código nuevo\. El anterior ya no sirve\./)).toBeTruthy();
  });

  it("usado no ofrece otro; bloqueado deja pedir uno nuevo", async () => {
    const usado = await ver("b-0058-codigo-usado");
    expect(usado.getByText("Ya usaste tu código de entrega")).toBeTruthy();
    expect(usado.queryByRole("button")).toBeNull();
  });

  it("bloqueado por intentos deja pedir uno nuevo", async () => {
    const bloqueado = await ver("b-0058-codigo-bloqueado");
    expect(bloqueado.getByText("Tu código de entrega se bloqueó")).toBeTruthy();
    await fireEvent.press(bloqueado.getByRole("button", { name: "Pedir un código nuevo" }));
    expect(await screen.findByTestId("codigo-entrega")).toBeTruthy();
  });

  it("si falla, dice la razón y no muestra ningún código", async () => {
    const tarjeta = await ver("b-0058-acordado", repoCon({ pedirCodigoEntrega: async () => Promise.reject(new ErrorDatos("paso_no_disponible", "Primero acuerda la entrega.")) }));
    await fireEvent.press(tarjeta.getByRole("button", { name: "Ver mi código" }));
    expect(await screen.findByText("Primero acuerda la entrega.")).toBeTruthy();
    expect(screen.queryByTestId("codigo-entrega")).toBeNull();
  });
});

describe("entrega de un combo", () => {
  const abrir = async (boletoId: string, repo = repoCon()) => {
    conParametros({ boletoId });
    await pintar(<C14Entrega />, { repositorio: repo });
    return repo;
  };

  it("al ganar dice los tres premios y lleva a reclamarlos", async () => {
    conParametros({ id: "combo-apartamento-sorteado", boleto: "b-4427-nuevo" });
    await pintar(<C11Resultado />);
    expect(await screen.findByText("¡Ganaste los 3!")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reclamar mis premios" }));
    expect(rutas.push).toHaveBeenCalledWith("/premio/b-4427-nuevo");
  });

  it("antes del día de la cita muestra la cita, no el recibo", async () => {
    fijarHoy("2027-03-11T22:00:00-05:00");
    await abrir("b-4427");
    await fireEvent.press(await screen.findByRole("button", { name: /Renault Kwid 2027/ }));
    expect(rutas.push).toHaveBeenCalledWith("/premio/b-4427/entrega?premio=pr-carro");
    expect(screen.queryByRole("button", { name: "Sí, recibí el carro" })).toBeNull();
  });

  it("se confirma premio por premio, con todas las casillas", async () => {
    fijarHoy("2027-03-12T10:30:00-05:00");
    const repo = await abrir("b-4427");
    expect(await screen.findByText("Ya vas en 1 de 3")).toBeTruthy();
    const espia = jest.spyOn(repo, "confirmarRecibido");
    await fireEvent.press(screen.getByRole("button", { name: /Renault Kwid 2027/ }));
    const si = await screen.findByRole("button", { name: "Sí, recibí el carro" });
    expect(si).toBeDisabled();
    for (const c of screen.getAllByRole("checkbox")) await fireEvent.press(c);
    await fireEvent.press(screen.getByRole("button", { name: "Sí, recibí el carro" }));
    expect(await screen.findByText("Ya vas en 2 de 3")).toBeTruthy();
    expect(espia).toHaveBeenCalledWith("b-4427", { premioId: "pr-carro" });
  });

  it("si uno no llegó, se pide que respondan por ese", async () => {
    await abrir("b-4427-atrasado");
    await fireEvent.press(await screen.findByRole("button", { name: /Renault Kwid 2027/ }));
    expect(await screen.findByText("¿Con cuál tienes el problema?")).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Renault Kwid 2027/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Pedir que respondan" })).toBeTruthy();
  });

  it("con todo recibido muestra las actas", async () => {
    await abrir("b-4427-listo");
    expect(await screen.findByText("Ya son tuyos los 3")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver las actas" }));
    expect(await screen.findByRole("link", { name: "Ver el acta: Apartamento en Bello" })).toBeTruthy();
  });

  it("si no carga, ofrece reintentar", async () => {
    await abrir("b-4427", repoCon({ reclamo: sinConexion }));
    expect(await screen.findByRole("button", { name: "Intentar de nuevo" })).toBeTruthy();
  });
});

describe("respaldo", () => {
  const publico = async (codigo: string, repo = repoCon()) => {
    conParametros({ codigo });
    await pintar(<Respaldo />, { repositorio: repo });
  };

  it("dice que es un compromiso y no un seguro ni una póliza", async () => {
    await publico("RC-00142");
    expect(await screen.findByText("Si no te entregan, respondemos")).toBeTruthy();
    expect(screen.getByText("No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.")).toBeTruthy();
    expect(screen.queryByText(/legal|autorizada|oficial|Coljuegos/i)).toBeNull();
  });

  it("uno que no existe se distingue de un fallo de conexión", async () => {
    await publico("RC-99999");
    expect(await screen.findByText("Ese respaldo no existe")).toBeTruthy();
  });

  it("sin conexión no dice que no existe", async () => {
    await publico("RC-00142", repoCon({ respaldo: sinConexion }));
    expect(await screen.findByText("No pudimos cargar el respaldo")).toBeTruthy();
    expect(screen.queryByText("Ese respaldo no existe")).toBeNull();
  });

  const caso = async (boletoId: string, repo = repoCon()) => {
    conParametros({ boletoId });
    await pintar(<RespaldoPremio />, { repositorio: repo });
    return repo;
  };

  it("a los 30 días se pide con la dirección completa", async () => {
    const repo = await caso("b-0058-dia30");
    const espia = jest.spyOn(repo, "pedirRespaldo");
    await fireEvent.press(await screen.findByRole("button", { name: "Pedir que Clover responda" }));
    await fireEvent.changeText(await screen.findByLabelText("Dirección de entrega"), "Calle 00 # 00-00, Medellín");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Clover está respondiendo")).toBeTruthy();
    expect(espia.mock.calls[0]?.[1]).toMatchObject({ motivo: "no_entregado", direccion: "Calle 00 # 00-00, Medellín" });
  });

  it("cada momento del caso tiene su pantalla", async () => {
    await caso("b-0058-propuesta");
    expect(await screen.findByText("Encontramos una igual o mejor")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aceptar esta" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Prefiero esperar la original" })).toBeTruthy();
  });

  it("la declaración que falta se sube ahí mismo", async () => {
    const base = repoCon();
    const original = base.respaldoPremio.bind(base);
    const subir = jest.fn(async () => original("b-0058-acordado"));
    const falta = async (...a: Parameters<typeof original>) => {
      const r = await original(...a);
      return { ...r, ...(r.caso ? { caso: { ...r.caso, faltaDeclaracion: true } } : {}) };
    };
    await caso("b-0058-acordado", Object.assign(base, { respaldoPremio: falta, subirDeclaracion: subir }) as never);
    await fireEvent.press(await screen.findByRole("button", { name: "Subir la declaración firmada" }));
    expect(screen.getByText("Ver el formato")).toBeTruthy();
    await fireEvent.press(await screen.findByRole("button", { name: /Elegir de la galería/ }));
    await waitFor(() => expect(subir).toHaveBeenCalledWith("b-0058-acordado", expect.objectContaining({ contenido: expect.objectContaining({ uri: "file:///firma.jpg", tipo: "image/jpeg" }) }), undefined));
    expect(rutas.push).not.toHaveBeenCalled();
  });

  it("lleva la fecha de cada paso y el premio que se aceptó", async () => {
    const base = repoCon();
    const original = base.respaldoPremio.bind(base);
    const con = async (...a: Parameters<typeof original>) => {
      const r = await original(...a);
      if (!r.caso) return r;
      const pasos = r.caso.pasos.map((p, i) => (i === 0 ? { ...p, detalle: undefined, hecho: true, en: "2026-12-26T09:05:00-05:00" } : p));
      return { ...r, caso: { ...r.caso, pasos, propuesta: undefined, equivalenteAceptado: { descripcion: "Nevera LG 420 L", valor: 3_100_000 } } };
    };
    await caso("b-0058-acordado", Object.assign(base, { respaldoPremio: con }) as never);
    expect(await screen.findByText("Lo que aceptaste")).toBeTruthy();
    expect(screen.getByText("Nevera LG 420 L")).toBeTruthy();
    expect(screen.getByText(/26\/12\/2026/)).toBeTruthy();
  });

  it("al terminar dice que Clover cumplió", async () => {
    await caso("b-0058-cumplido");
    expect(await screen.findByText("Clover cumplió")).toBeTruthy();
  });

  it("si no carga, ofrece reintentar", async () => {
    await caso("b-0058-dia30", repoCon({ respaldoPremio: sinConexion }));
    expect(await screen.findByText("No pudimos cargar el respaldo")).toBeTruthy();
  });
});

describe("verificador", () => {
  it("un código RC muestra el respaldo", async () => {
    conParametros({ codigo: "RC-00097" });
    await pintar(<C15Verificador />);
    expect(await screen.findByText("Clover está respondiendo")).toBeTruthy();
  });

  it("un RC inventado avisa que no es de Clover", async () => {
    conParametros({ codigo: "RC-99999" });
    await pintar(<C15Verificador />);
    expect(await screen.findByText("Ese respaldo no existe")).toBeTruthy();
  });

  it("los enlaces y avisos de la web abren la pantalla de la app", () => {
    expect(rutaDeEnlace("https://goclover.app/rc/00142")).toBe("/rc/00142");
    expect(rutaDeEnlace("https://www.goclover.app/respaldos/RC-00142/documento")).toBe("/respaldo/RC-00142/documento");
    expect(rutaDeEnlace(`https://goclover.app/rifas/${MOTO}/sorteo`)).toBe(`/rifa/${MOTO}/sorteo`);
    expect(rutaDeEnlace("https://goclover.app/boletos/b-1/premio/respaldo")).toBe("/premio/b-1/respaldo");
    expect(rutaDeEnlace("https://goclover.app.malo.com/rc/00142")).toBe("https://goclover.app.malo.com/rc/00142");
  });
});

describe("recordar el sorteo", () => {
  it("prende y apaga el aviso con lo que responde el servidor", async () => {
    conParametros({ id: MOTO });
    const recordarSorteo = jest.fn(async (_id: string, activo: boolean) => ({ activo, ...(activo ? { avisaEn: "2027-01-14T09:00:00-05:00" } : {}) }));
    await pintar(<Sorteo />, { repositorio: repoCon({ recordarSorteo: recordarSorteo as never }, { ahora: () => new Date("2026-11-30T10:50:00-05:00") }) });
    await fireEvent.press(await screen.findByRole("button", { name: "Recordarme el sorteo" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Te avisamos el 14/01/2027" }));
    expect(await screen.findByRole("button", { name: "Recordarme el sorteo" })).toBeTruthy();
    expect(recordarSorteo.mock.calls.map((c) => c[1])).toEqual([true, false]);
  });

  it("si no se guarda, lo dice y no queda prendido", async () => {
    conParametros({ id: MOTO });
    await pintar(<Sorteo />, { repositorio: repoCon({ recordarSorteo: sinConexion }) });
    await fireEvent.press(await screen.findByRole("button", { name: "Recordarme el sorteo" }));
    expect(await screen.findByText("No pudimos guardar el aviso. Intenta de nuevo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recordarme el sorteo" })).toBeTruthy();
  });

  describe("con número al azar", () => {
    const TRACER = "yamaha-tracer-9gt";
    const abrir = async (sorteo: "resultado" | "sin_vender", mios?: string[]) => {
      conParametros({ id: TRACER });
      const base = repoCon({}, { transparencia: { sorteo } });
      const original = base.sorteo.bind(base);
      const leer = async (id: string) => ({ ...(await original(id)), ...(mios ? { tusBoletos: mios } : {}) });
      await pintar(<Sorteo />, { repositorio: Object.assign(base, { sorteo: leer, suscribirSorteo: () => () => undefined }) });
    };

    it("dice qué boleto ganó y cómo salió, sin hablar de una lotería", async () => {
      await abrir("resultado");
      expect(await screen.findByText("Ganó el boleto")).toBeTruthy();
      expect(screen.getByText(/^Esta vez no fue el tuyo · /)).toBeTruthy();
      expect(screen.getByText("Sus 5 últimas cifras dan el boleto 31508.")).toBeTruthy();
      expect(screen.queryByText(/Lotería/)).toBeNull();
      expect(screen.queryByRole("button", { name: /Reclamar/ })).toBeNull();
    });

    it("a quien ganó le deja reclamar", async () => {
      await abrir("resultado", ["31508"]);
      expect(await screen.findByText(/^¡Es tuyo! · /)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Reclamar mi premio" }));
      expect(rutas.push).toHaveBeenCalled();
    });

    it("si el número no se vendió, lo dice y ofrece avisar la nueva fecha", async () => {
      await abrir("sin_vender");
      expect(await screen.findByText("No hubo ganador en este intento")).toBeTruthy();
      expect(screen.getByText("Boleto sin vender")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Avisarme la nueva fecha" }));
      expect(await screen.findByRole("button", { name: /^Te avisamos la nueva fecha/ })).toBeTruthy();
    });
  });

  it("si el sorteo no abre, ofrece reintentar", async () => {
    conParametros({ id: MOTO });
    await pintar(<Sorteo />, { repositorio: repoCon({ sorteo: sinConexion }) });
    await waitFor(() => expect(screen.getByText("No pudimos abrir el sorteo")).toBeTruthy());
  });
});
