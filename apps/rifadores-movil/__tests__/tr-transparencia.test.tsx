import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { HOY_CREACION, REGLAS, crearRepositorioEjemplo, type ReglasRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import { SELLO_MOTO_DEMORADOS } from "@clover/datos-rifadores/ejemplo";
import * as Sharing from "expo-sharing";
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
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    exists = false;
    uri: string;
    constructor(carpeta: string, nombre: string) {
      this.uri = `${carpeta}/${nombre}`;
    }
    create() {}
    async write() {}
    writeSync() {}
    delete() {}
  },
}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

let mockParametros: Record<string, string> = {};
const mockEmpujar = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => null }),
  useIsFocused: () => true,
  useSegments: () => ["rifa"],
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
    const loteria = await screen.findByRole("radio", { name: /^Con una lotería/ });
    const aleatorio = screen.getByRole("radio", { name: /^Con número al azar en vivo/ });
    await waitFor(() => expect(loteria.props.accessibilityState).toMatchObject({ checked: true, disabled: false }));
    expect(aleatorio.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(aleatorio.props.accessibilityLabel).toMatch(/Sirve para cualquier cantidad de boletos/);
    expect(screen.getByLabelText(/^Lotería: Lotería de Medellín/)).toBeTruthy();
    expect(screen.queryByText(/costo/i)).toBeNull();
    expect(screen.queryByText(/por cotizar/)).toBeNull();
  });

  it("al elegir número aleatorio guarda el tipo en el borrador y pide día y hora", async () => {
    const repo = crearRepositorioEjemplo();
    const guardar = jest.spyOn(repo, "guardarBorrador");
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    const aleatorio = await screen.findByRole("radio", { name: /^Con número al azar en vivo/ });
    await fireEvent.press(aleatorio);
    expect(await screen.findByText(/^Si el número cae en un boleto sin vender/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText(/^Lotería: Lotería de Medellín/)).toBeNull());
    while (!screen.queryByTestId("dia-2027-02-05")) await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }));
    await fireEvent.press(screen.getByTestId("dia-2027-02-05"));
    await fireEvent.changeText(screen.getByLabelText("Hora"), "20:00");
    await waitFor(() => expect({ loteria: undefined, ...guardar.mock.calls.at(-1)?.[0] }).toMatchObject({ tipoSorteo: "aleatorio", fechaSorteo: "2027-02-05", horaSorteo: "20:00", loteria: undefined }), {
      timeout: 5000,
    });
  });

  it("con 100.000 boletos solo se puede con número aleatorio", async () => {
    mockParametros = { variante: "tipo-aleatorio" };
    await montar(<SorteoCrear />);
    expect(await screen.findByLabelText("Fecha elegida: viernes 5 de febrero de 2027")).toBeTruthy();
    const loteria = screen.getByRole("radio", { name: /^Con una lotería/ });
    expect(loteria.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("radio", { name: /^Con número al azar en vivo/ }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("No disponible para 100.000 boletos: el premio mayor tiene 4 cifras.")).toBeTruthy();
    expect(screen.getByText("Entre las 08:00 y las 22:00")).toBeTruthy();
    expect(screen.getByText("Las ventas cierran el día hábil anterior al sorteo.")).toBeTruthy();
    expect(screen.queryByText("Costo del sorteo")).toBeNull();
  });

  it("con disponible:false la opción aleatoria se ve apagada con «Pronto» y «Avisarme cuando esté»", async () => {
    const repo = await repoConReglas({ sorteoAleatorio: { disponible: false } });
    const avisar = jest.spyOn(repo, "avisarSorteoAleatorio");
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    const aleatorio = await screen.findByRole("radio", { name: /^Con número al azar en vivo/ });
    expect(aleatorio.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
    expect(screen.getByText("Pronto")).toBeTruthy();
    expect(screen.getByLabelText(/Lo activamos cuando el generador esté aprobado/)).toBeTruthy();
    expect(screen.queryByText(/costo/i)).toBeNull();
    expect(screen.queryByText(/Variante/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Avisarme cuando esté" }));
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Te avisamos cuando esté")).toBeTruthy();
  });

  it("si las reglas traen el costo, se muestra con formatearPesos", async () => {
    const repo = await repoConReglas({ sorteoAleatorio: { disponible: true, horaDesde: "08:00", horaHasta: "22:00", costo: 350_000 } });
    mockParametros = { variante: "tipo-loteria" };
    await montar(<SorteoCrear />, repo);
    expect(await screen.findByRole("radio", { name: /Tiene un costo por sorteo: \$ 350\.000/ })).toBeTruthy();
  });

  it("R12 refleja el número aleatorio en el bloque «Sorteo», sin lotería", async () => {
    mockParametros = { variante: "aleatorio" };
    await montar(<Resumen />);
    expect(await screen.findByText("Número al azar en vivo", {}, { timeout: 8000 })).toBeTruthy();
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
        { paso: "a", titulo: "Ventas cerradas", estado: "hecho", fecha: "2027-02-04T23:00:00-05:00", detalle: "71.904 de 100.000" },
        { paso: "b", titulo: "Prueba de transmisión", estado: "hecho", fecha: "2027-02-05T14:00:00-05:00", detalle: "canal alterno · sin fallas" },
        { paso: "c", titulo: "Sorteo en vivo", estado: "actual", detalle: "Lo conduce el equipo de Clover a las 20:00." },
      ],
      "2027-02-05",
    );
    expect(pasos.map((p) => [p.detalle, p.nota])).toEqual([
      ["04/02/2027 · 23:00 · 71.904 de 100.000", undefined],
      ["Hoy 14:00 · canal alterno · sin fallas", undefined],
      [undefined, "Lo conduce el equipo de Clover a las 20:00."],
    ]);
  });

  it("preparación: hoy a las 20:00, lista, enlace y avisados", async () => {
    mockParametros = { id: "RF-00231", variante: "preparacion" };
    await montar(<SorteoRifa />);
    expect(await screen.findByLabelText(/^Falta 3 h 12 min\. Hoy, 05\/02\/2027 a las 20:00/)).toBeTruthy();
    expect(screen.getByText("Cómo será")).toBeTruthy();
    expect(screen.getByText("goclover.app/sorteos/RF-00231")).toBeTruthy();
    expect(screen.getByText("Ya avisamos a los 4.812 compradores")).toBeTruthy();
    expect(screen.getByText(/También sale en YouTube y Facebook de Clover/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver la transmisión en la página del sorteo" })).toBeTruthy();
    expect(screen.queryByText(/Variante/)).toBeNull();
  });

  it("sin variante, la rifa con número aleatorio abre el día del sorteo con los datos del repositorio", async () => {
    mockParametros = { id: "RF-00231" };
    await montar(<SorteoRifa />);
    expect(await screen.findByText("Cómo será")).toBeTruthy();
    expect(screen.queryByText("Verificación del ganador")).toBeNull();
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
    expect(screen.getByText(/^Res\. 0000 de 2026/)).toBeTruthy();
  });

  it("con ganador: boleto, número al azar, prueba e ir a la entrega", async () => {
    mockParametros = { id: "RF-00231", variante: "ganador" };
    await montar(<SorteoRifa />);
    expect((await screen.findAllByText("31508")).length).toBeGreaterThan(0);
    expect(screen.getByText("Ana P. · Bucaramanga")).toBeTruthy();
    expect(screen.getByText(/^No tienes que registrar nada/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Un número que nadie puede escoger/ }));
    expect(await screen.findByLabelText("Número al azar: …12731508")).toBeTruthy();
    expect(screen.getByText("0x7f3c…a9e1")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ir a la entrega del premio" }));
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00231/entrega");
  });

  it("sin vender: envía la reprogramación con la fecha y hora propuestas", async () => {
    const repo = crearRepositorioEjemplo();
    const pedir = jest.spyOn(repo, "pedirReprogramacion");
    mockParametros = { id: "RF-00231", variante: "sin-vender" };
    await montar(<SorteoRifa />, repo);
    expect((await screen.findAllByText("86203")).length).toBeGreaterThan(0);
    expect(screen.getByText(/no se vendió, así que no hay ganador en este intento\./)).toBeTruthy();
    expect(screen.getByLabelText("Fecha elegida: viernes 12 de febrero de 2027")).toBeTruthy();
    expect(screen.getByText(/^Vuelven a participar los 71\.904 boletos vendidos\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("dia-2027-02-19"));
    await fireEvent.changeText(screen.getByLabelText("Hora"), "19:00");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar la solicitud" }));
    expect(pedir).toHaveBeenCalledWith("RF-00231", { fecha: "2027-02-19", hora: "19:00" });
    expect(await screen.findByText("Enviaste la solicitud")).toBeTruthy();
    expect(screen.getByLabelText("Fecha propuesta: 19/02/2027 · 19:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar la solicitud" })).toBeNull();
  });

  it("sin vender: no deja enviar una fecha anterior al sorteo", async () => {
    const repo = crearRepositorioEjemplo();
    const pedir = jest.spyOn(repo, "pedirReprogramacion");
    mockParametros = { id: "RF-00231", variante: "sin-vender" };
    await montar(<SorteoRifa />, repo);
    const anterior = await screen.findByLabelText(/^lunes 1 de febrero de 2027, no disponible/);
    await fireEvent.press(anterior);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar la solicitud" }));
    // La fecha anterior no se puede elegir: sale la que ya estaba.
    expect(pedir).toHaveBeenCalledWith("RF-00231", { fecha: "2027-02-12", hora: "20:00" });
  });

  it("R14 de RF-00231 lleva al día del sorteo", async () => {
    mockParametros = { id: "RF-00231" };
    await montar(<Panel />);
    const tarjeta = await screen.findByLabelText(/^Sorteo: 05\/02\/2027 · 20:00/);
    // Con las ventas cerradas, el panel ya no cuenta el tiempo ni ofrece compartir.
    expect(screen.getByText("Recaudo final")).toBeTruthy();
    expect(screen.queryByText("Compartir")).toBeNull();
    expect(screen.queryByText("Cierran las ventas en")).toBeNull();
    expect(screen.getByRole("button", { name: "Ver el sorteo" })).toBeTruthy();
    await fireEvent.press(tarjeta);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00231/sorteo");
    expect(screen.getByText("05/02/2027 · 20:00 · Número al azar en vivo")).toBeTruthy();
  });
});

// ---------------------------------------------------------------- TR3

/** En las pruebas no hay lector de archivos del sistema. */
class LectorFalso {
  result = "data:text/csv;base64,bnVtZXJv";
  onload: (() => void) | null = null;
  readAsDataURL() {
    setTimeout(() => this.onload?.(), 0);
  }
}

describe("TR3 · sello de los boletos", () => {
  beforeAll(() => {
    (globalThis as unknown as { FileReader: unknown }).FileReader = LectorFalso;
  });

  it("textos", () => {
    expect(textoDemorados(1)).toBe("1 boleto con sello demorado");
    expect(textoDemorados(2)).toBe("2 boletos con sello demorado");
    expect(textoSellados({ sellados: 634, vendidos: 640 })).toBe("634 de 640 sellados");
  });

  it("normal: cuenta los sellados y comparte el verificador", async () => {
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />);
    expect(await screen.findByLabelText("Boletos sellados: 634 de 640")).toBeTruthy();
    expect(screen.queryByText(/demorado/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Compartir el verificador" }));
    expect(compartir.mock.calls[0]?.[0]).toMatchObject({ message: expect.stringContaining("https://goclover.app/verificar") });
    compartir.mockRestore();
    await fireEvent.press(screen.getByText("Detalle técnico"));
    expect(await screen.findByLabelText("Sellados: 634")).toBeTruthy();
    expect(screen.getByLabelText("En camino: 6")).toBeTruthy();
    expect(screen.getByLabelText("Demorados: 0")).toBeTruthy();
    expect(screen.getByLabelText("Último sello: 30/11/2026 · 23:58")).toBeTruthy();
  });

  it("el reporte de sellos (CSV) lo da el servidor y abre la hoja del sistema", async () => {
    const compartir = Sharing.shareAsync as jest.Mock;
    const repo: RepositorioRifadores = { ...crearRepositorioEjemplo(), origen: "api" };
    const descargar = jest.spyOn(repo, "descargarDocumento").mockResolvedValue({ nombre: "clover-sellos-rf-00142.csv", tipo: "text/csv", contenido: new Blob(["numero,codigo,huella"]) });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />, repo);
    await fireEvent.press(await screen.findByText("Detalle técnico"));
    await fireEvent.press(await screen.findByText(/^Descargar el reporte/));
    await waitFor(() => expect(compartir).toHaveBeenCalled());
    expect(descargar).toHaveBeenCalledWith({ clave: "sellos", rifaId: "RF-00142", formato: "csv" });
    expect(compartir.mock.calls[0]?.[0]).toContain("clover-sellos-rf-00142.csv");
    expect(compartir.mock.calls[0]?.[1]).toMatchObject({ mimeType: "text/csv" });
  });

  it("con demorados: aviso arriba, lista con intento y próximo, y las horas de revisión de los datos", async () => {
    const repo = crearRepositorioEjemplo();
    jest.spyOn(repo, "obtenerSello").mockResolvedValue({ ...SELLO_MOTO_DEMORADOS, horasRevision: 48 });
    mockParametros = { id: "RF-00142" };
    await montar(<Sello />, repo);
    expect(await screen.findByText("2 boletos se demoran en sellarse")).toBeTruthy();
    expect(screen.getByLabelText("Boletos sellados: 632 de 640")).toBeTruthy();
    expect(screen.getByText("6 en camino y 2 demorados.")).toBeTruthy();
    expect(screen.getByLabelText("Boleto 0611: intento 3 de 6. Vuelve a intentar a las 02:10.")).toBeTruthy();
    expect(screen.getByLabelText("Boleto 0612: intento 3 de 6. Vuelve a intentar a las 02:10.")).toBeTruthy();
    expect(screen.getByText("Si en 48 horas siguen sin sello, los revisa el equipo de Clover.")).toBeTruthy();
  });

  it("R14 muestra «N de M sellados» y lleva al sello", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />);
    const tarjeta = await screen.findByLabelText(/^Sello de tus boletos: 634 de 640 sellados/);
    await fireEvent.press(tarjeta);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00142/sello");
  });
});
