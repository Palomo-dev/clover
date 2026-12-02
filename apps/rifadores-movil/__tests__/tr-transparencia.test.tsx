import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { HOY_CREACION, REGLAS, crearRepositorioEjemplo, type ReglasRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import { SELLO_MOTO_DEMORADOS } from "@clover/datos-rifadores/ejemplo";
import { Share } from "react-native";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import { listaCantidades, opcionesTipoSorteo, tamanosConLoteria, tamanosSoloAleatorio, validarDiaHora } from "@/flujos/f5/tipo-sorteo";
import { pasosDia, textoFalta } from "@/flujos/f6/DiaSorteo";
import { textoDemorados, textoSellados } from "@/flujos/f6/sello";
import SorteoCrear from "../app/crear-rifa/sorteo";
import Resumen from "../app/crear-rifa/resumen";
import Panel from "../app/rifa/[id]/panel";
import Sello from "../app/rifa/[id]/sello";
import SorteoRifa from "../app/rifa/[id]/sorteo";

jest.setTimeout(60_000);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

let mockParametros: Record<string, string> = {};
const mockEmpujar = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => null }),
  useIsFocused: () => true,
  router: { push: (r: unknown) => mockEmpujar(r), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
}));

async function repoConReglas(cambios: Partial<ReglasRifa>) {
  const repo = crearRepositorioEjemplo();
  const reglas = await repo.obtenerReglas();
  jest.spyOn(repo, "obtenerReglas").mockResolvedValue({ ...reglas, ...cambios });
  return repo;
}

function montar(nodo: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>
        <ProveedorBorrador hoy={HOY_CREACION}>{nodo}</ProveedorBorrador>
      </ProveedorApp>
    </ProveedorRepositorio>,
  );
}

beforeEach(() => {
  mockParametros = {};
  mockEmpujar.mockClear();
});

// ---------------------------------------------------------------- TR1

describe("TR1 · tipo de sorteo (lógica)", () => {
  it("los tamaños salen del catálogo y de tiposPermitidos", () => {
    expect(listaCantidades(tamanosConLoteria(REGLAS, true))).toBe("100, 1.000 o 10.000");
    expect(listaCantidades(tamanosSoloAleatorio(REGLAS, true))).toBe("100.000");
    // Fuera de ensayo el tamaño «por validar» no se ofrece.
    expect(tamanosSoloAleatorio(REGLAS, false)).toEqual([]);
    expect(opcionesTipoSorteo(1000, REGLAS)).toMatchObject({ loteria: true, aleatorio: true, aleatorioPronto: false });
    expect(opcionesTipoSorteo(100_000, REGLAS)).toMatchObject({ loteria: false, aleatorio: true });
    expect(opcionesTipoSorteo(1000, { ...REGLAS, sorteoAleatorio: { disponible: false } })).toMatchObject({ loteria: true, aleatorio: false, aleatorioPronto: true });
    expect(opcionesTipoSorteo(1000, { ...REGLAS, sorteoAleatorio: undefined })).toMatchObject({ aleatorio: false, aleatorioPronto: true });
  });

  it("valida el día a más de los días mínimos y la hora dentro de la ventana", () => {
    const l = { hoy: "2026-11-10", dias: 30, minimos: 30, desde: "08:00", hasta: "22:00" };
    expect(validarDiaHora({ fecha: "05/02/2027", hora: "20:00" }, l)).toEqual({});
    expect(validarDiaHora({ fecha: "01/12/2026", hora: "23:30" }, l)).toEqual({
      fecha: "Elige una fecha a más de 30 días. Se cuentan desde la solicitud de autorización.",
      hora: "Entre las 08:00 y las 22:00.",
    });
    expect(validarDiaHora({ fecha: "31/02/2027", hora: "8" }, l)).toEqual({ fecha: "Escribe la fecha así: dd/mm/aaaa.", hora: "Escribe la hora así: hh:mm." });
  });
});

describe("TR1 · tipo de sorteo (pantalla)", () => {
  it("con 1.000 boletos ofrece los dos tipos y no muestra costo", async () => {
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />);
    const loteria = await screen.findByRole("radio", { name: /^Con una lotería tradicional/ });
    const aleatorio = screen.getByRole("radio", { name: /^Con número aleatorio en vivo/ });
    await waitFor(() => expect(loteria.props.accessibilityState).toMatchObject({ checked: true, disabled: false }));
    expect(aleatorio.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(screen.getByText("Rifas de 100, 1.000 o 10.000 boletos.")).toBeTruthy();
    expect(screen.getByText("Cualquier tamaño del catálogo, también 100.000 boletos.")).toBeTruthy();
    expect(screen.getByText("Lotería y fecha")).toBeTruthy();
    expect(screen.queryByText(/costo/i)).toBeNull();
    expect(screen.queryByText(/por cotizar/)).toBeNull();
  });

  it("al elegir número aleatorio guarda el tipo en el borrador y pide día y hora", async () => {
    const repo = crearRepositorioEjemplo();
    const guardar = jest.spyOn(repo, "guardarBorrador");
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    const aleatorio = await screen.findByRole("radio", { name: /^Con número aleatorio en vivo/ });
    await fireEvent.press(aleatorio);
    expect(await screen.findByText("Día y hora del sorteo")).toBeTruthy();
    expect(screen.getByText("Lo que implica")).toBeTruthy();
    expect(screen.queryByText("Lotería y fecha")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Fecha"), "05/02/2027");
    await fireEvent.changeText(screen.getByLabelText("Hora"), "20:00");
    await waitFor(() => expect(guardar.mock.calls.at(-1)?.[0]).toMatchObject({ tipoSorteo: "aleatorio", fechaSorteo: "2027-02-05", horaSorteo: "20:00", loteria: undefined }), {
      timeout: 5000,
    });
  });

  it("con 100.000 boletos solo se puede con número aleatorio", async () => {
    mockParametros = { variante: "tipo-aleatorio" };
    await montar(<SorteoCrear />);
    expect(await screen.findByText("Día y hora del sorteo")).toBeTruthy();
    const loteria = screen.getByRole("radio", { name: /^Con una lotería tradicional/ });
    expect(loteria.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("radio", { name: /^Con número aleatorio en vivo/ }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("No disponible para 100.000 boletos: el premio mayor tiene 4 cifras.")).toBeTruthy();
    expect(screen.getByText("Tu rifa tiene 100.000 boletos: solo se puede con número aleatorio.")).toBeTruthy();
    expect(screen.getByText("Entre las 08:00 y las 22:00, a más de 30 días. Las ventas cierran el día hábil anterior al sorteo.")).toBeTruthy();
    expect(screen.queryByText("Costo del sorteo")).toBeNull();
  });

  it("con disponible:false la opción aleatoria se ve apagada con «Pronto» y «Avisarme cuando esté»", async () => {
    const repo = await repoConReglas({ sorteoAleatorio: { disponible: false } });
    const avisar = jest.spyOn(repo, "avisarSorteoAleatorio");
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    const aleatorio = await screen.findByRole("radio", { name: /^Con número aleatorio en vivo/ });
    expect(aleatorio.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
    expect(screen.getByText("Pronto")).toBeTruthy();
    expect(screen.getByText("Mientras tanto, las rifas de 100.000 boletos no se pueden crear.")).toBeTruthy();
    expect(screen.queryByText(/costo/i)).toBeNull();
    expect(screen.queryByText(/Variante/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Avisarme cuando esté" }));
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Te avisamos cuando esté disponible.")).toBeTruthy();
  });

  it("si las reglas traen el costo, se muestra con formatearPesos", async () => {
    const repo = await repoConReglas({ sorteoAleatorio: { disponible: true, horaDesde: "08:00", horaHasta: "22:00", costo: 350_000 } });
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    expect(await screen.findByText("Tiene un costo por sorteo: $ 350.000.")).toBeTruthy();
  });

  it("R12 refleja el número aleatorio en el bloque «Sorteo», sin lotería", async () => {
    mockParametros = { variante: "aleatorio" };
    await montar(<Resumen />);
    expect(await screen.findByText("Número aleatorio en vivo", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByText("Viernes 05/02/2027 · 20:00")).toBeTruthy();
    expect(screen.queryByText("Lotería")).toBeNull();
    expect(screen.getByText("Últimas tres cifras del número al azar")).toBeTruthy();
  });
});

// ---------------------------------------------------------------- TR2

describe("TR2 · día del sorteo", () => {
  it("lógica: cuenta regresiva y pasos con fecha", () => {
    expect(textoFalta(3 * 3600 + 12 * 60)).toBe("3 h 12 min");
    expect(textoFalta(3 * 3600 + 11 * 60 + 57)).toBe("3 h 12 min");
    expect(textoFalta(45 * 60)).toBe("45 min");
    expect(textoFalta(2 * 86_400 + 5)).toBe("2 días");
    const pasos = pasosDia(
      [
        { paso: "a", titulo: "Ventas cerradas", estado: "hecho", fecha: "2027-02-04T20:00:00-05:00", detalle: "71.904 de 100.000" },
        { paso: "b", titulo: "Prueba de transmisión", estado: "hecho", fecha: "2027-02-05T14:00:00-05:00", detalle: "canal alterno · sin fallas" },
        { paso: "c", titulo: "Sorteo en vivo", estado: "actual", detalle: "Lo conduce el equipo de Clover a las 20:00." },
      ],
      "2027-02-05",
    );
    expect(pasos.map((p) => [p.detalle, p.nota])).toEqual([
      ["04/02/2027 · 20:00 · 71.904 de 100.000", undefined],
      ["Hoy 14:00 · canal alterno · sin fallas", undefined],
      [undefined, "Lo conduce el equipo de Clover a las 20:00."],
    ]);
  });

  it("preparación: hoy a las 20:00, lista, enlace y avisados", async () => {
    mockParametros = { id: "RF-00231", variante: "preparacion" };
    await montar(<SorteoRifa />);
    expect(await screen.findByText("Hoy a las 20:00")).toBeTruthy();
    expect(screen.getByText("Sorteo de hoy")).toBeTruthy();
    expect(screen.getByText("Todo listo para el sorteo")).toBeTruthy();
    expect(screen.getByText("sorteos.clover.co/RF-00231")).toBeTruthy();
    expect(screen.getByText("También sale en YouTube y Facebook de Clover. Ya avisamos a los 4.812 compradores.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver la transmisión en la página del sorteo" })).toBeTruthy();
    expect(screen.queryByText(/Variante/)).toBeNull();
  });

  it("sin variante, la rifa con número aleatorio abre el día del sorteo con los datos del repositorio", async () => {
    mockParametros = { id: "RF-00231" };
    await montar(<SorteoRifa />);
    expect(await screen.findByText("Todo listo para el sorteo")).toBeTruthy();
    expect(screen.queryByText("Sorteo y resultado")).toBeNull();
  });

  it("en vivo: audiencia y paso a paso", async () => {
    mockParametros = { id: "RF-00231", variante: "en-vivo" };
    await montar(<SorteoRifa />);
    expect(await screen.findByText("Quién lo está viendo")).toBeTruthy();
    expect(screen.getByLabelText("Clover (app y web): 3.218")).toBeTruthy();
    expect(screen.getByLabelText("YouTube: 1.040")).toBeTruthy();
    expect(screen.getByText("4.770")).toBeTruthy();
    expect(screen.getByText("Paso a paso")).toBeTruthy();
    expect(screen.getByText("Esperando el número con su prueba")).toBeTruthy();
    expect(screen.getByText("Res. 0000 de 2026")).toBeTruthy();
  });

  it("con ganador: boleto, número al azar, prueba e ir a la entrega", async () => {
    mockParametros = { id: "RF-00231", variante: "ganador" };
    await montar(<SorteoRifa />);
    expect((await screen.findAllByText("31508")).length).toBeGreaterThan(0);
    expect(screen.getByText("Ana P. · Bucaramanga")).toBeTruthy();
    expect(screen.getByLabelText("Número al azar: …12731508")).toBeTruthy();
    expect(screen.getByText("0x7f3c…a9e1")).toBeTruthy();
    expect(screen.getByText("No tienes que registrar nada")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ir a la entrega del premio" }));
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00231/entrega");
  });

  it("sin vender: envía la reprogramación con la fecha y hora propuestas", async () => {
    const repo = crearRepositorioEjemplo();
    const pedir = jest.spyOn(repo, "pedirReprogramacion");
    mockParametros = { id: "RF-00231", variante: "sin-vender" };
    await montar(<SorteoRifa />, repo);
    expect((await screen.findAllByText("86203")).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Estado: Sin vender · próximo a reprogramar")).toBeTruthy();
    expect(screen.getByLabelText("Nueva fecha propuesta").props.value).toBe("12/02/2027");
    expect(screen.getByLabelText("Boletos que siguen: 71.904")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Nueva fecha propuesta"), "19/02/2027");
    await fireEvent.changeText(screen.getByLabelText("Hora"), "19:00");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar la solicitud" }));
    expect(pedir).toHaveBeenCalledWith("RF-00231", { fecha: "2027-02-19", hora: "19:00" });
    expect(await screen.findByText("Enviaste la solicitud")).toBeTruthy();
    expect(screen.getByLabelText("Nueva fecha propuesta: 19/02/2027 · 19:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar la solicitud" })).toBeNull();
  });

  it("sin vender: no deja enviar una fecha anterior al sorteo", async () => {
    const repo = crearRepositorioEjemplo();
    const pedir = jest.spyOn(repo, "pedirReprogramacion");
    mockParametros = { id: "RF-00231", variante: "sin-vender" };
    await montar(<SorteoRifa />, repo);
    await fireEvent.changeText(await screen.findByLabelText("Nueva fecha propuesta"), "01/02/2027");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar la solicitud" }));
    expect(await screen.findByText("Elige una fecha después del 05/02/2027.")).toBeTruthy();
    expect(pedir).not.toHaveBeenCalled();
  });

  it("R14 de RF-00231 lleva al día del sorteo", async () => {
    mockParametros = { id: "RF-00231" };
    await montar(<Panel />);
    const tarjeta = await screen.findByLabelText(/^Día del sorteo: 05\/02\/2027 · 20:00/);
    await fireEvent.press(tarjeta);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00231/sorteo");
    expect(screen.getAllByText("Número aleatorio en vivo").length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------- TR3

describe("TR3 · sello de los boletos", () => {
  it("textos", () => {
    expect(textoDemorados(1)).toBe("1 boleto con sello demorado");
    expect(textoDemorados(2)).toBe("2 boletos con sello demorado");
    expect(textoSellados({ sellados: 634, vendidos: 640 })).toBe("634 de 640 sellados");
  });

  it("normal: cuenta los sellados y comparte el verificador", async () => {
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />);
    expect(await screen.findByText("Tus 640 boletos vendidos tienen huella")).toBeTruthy();
    expect(screen.getByLabelText("Boletos sellados: 634 de 640")).toBeTruthy();
    expect(screen.getByLabelText("Sellados: 634")).toBeTruthy();
    expect(screen.getByLabelText("Sellando (normal, unas horas): 6")).toBeTruthy();
    expect(screen.getByLabelText("Con sello demorado: 0")).toBeTruthy();
    expect(screen.getByLabelText("Último sello: 30/11/2026 · 23:58")).toBeTruthy();
    expect(screen.queryByText(/Demorados/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Compartir el verificador" }));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({ message: expect.stringContaining("https://clover.co/verificar") });
    compartir.mockRestore();
  });

  it("el reporte de sellos (CSV) se comparte en el teléfono", async () => {
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />);
    await fireEvent.press(await screen.findByRole("button", { name: "Descargar el reporte de sellos (CSV)" }));
    await waitFor(() => expect(compartir).toHaveBeenCalled());
    const mensaje = (compartir.mock.calls[0]?.[0] as { message: string }).message;
    expect(mensaje.split("\n")[0]).toBe("numero,huella,estado,registro,fecha");
    expect(mensaje.trim().split("\n")).toHaveLength(641);
    compartir.mockRestore();
  });

  it("con demorados: aviso arriba, lista con intento y próximo, y las horas de revisión de los datos", async () => {
    const repo = crearRepositorioEjemplo();
    jest.spyOn(repo, "obtenerSello").mockResolvedValue({ ...SELLO_MOTO_DEMORADOS, horasRevision: 48 });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />, repo);
    expect(await screen.findByText("2 boletos con sello demorado")).toBeTruthy();
    expect(screen.getByLabelText("Sellados: 632")).toBeTruthy();
    expect(screen.getByLabelText("Con sello demorado: 2")).toBeTruthy();
    expect(screen.getByLabelText("Boleto 0611: intento 3 de 6. El próximo a las 02:10.")).toBeTruthy();
    expect(screen.getByLabelText("Boleto 0612: intento 3 de 6. El próximo a las 02:10.")).toBeTruthy();
    expect(screen.getByText("Si en 48 horas siguen sin sello, los revisa el equipo de Clover y te avisamos. El sorteo no se mueve por esto.")).toBeTruthy();
    expect(screen.queryByText(/boletos vendidos tienen huella/)).toBeNull();
  });

  it("R14 muestra «N de M sellados» y lleva al sello", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />);
    const tarjeta = await screen.findByLabelText(/^Sello de tus boletos: 634 de 640 sellados/);
    await fireEvent.press(tarjeta);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00142/sello");
  });
});
