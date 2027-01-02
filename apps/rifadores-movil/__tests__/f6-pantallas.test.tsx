import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { crearRepositorioEjemplo, type Liquidacion as DatosLiquidacion, type ReglasRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import * as DocumentPicker from "expo-document-picker";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { TEXTO_FALTA } from "@/flujos/f6/logica";
import MisRifas from "../app/(pestanas)/mis-rifas";
import Historial from "../app/cuenta/historial";
import PreguntasFrecuentes from "../app/cuenta/preguntas-frecuentes";
import Entrega from "../app/rifa/[id]/entrega";
import PantallaLiquidacion from "../app/rifa/[id]/liquidacion";
import Panel from "../app/rifa/[id]/panel";
import Sorteo from "../app/rifa/[id]/sorteo";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock copiado de base.test.tsx
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
const elegirArchivo = DocumentPicker.getDocumentAsync as jest.Mock;

let mockParametros: Record<string, string> = {};
const mockEmpujar = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useSegments: () => ["rifa"],
  useIsFocused: () => true,
  // Al entrar a la pantalla, una vez.
  useFocusEffect: (f: () => void) => (jest.requireActual("react") as { useEffect: (e: () => void, d: unknown[]) => void }).useEffect(() => f(), [f]),
  router: { push: (r: string) => mockEmpujar(r), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
}));

/** Repositorio de ejemplo con otras reglas (y, si se da, otra liquidación), para ver que nada está escrito a mano. */
async function repoCon(cambios: Partial<ReglasRifa>, liquidacion?: (l: DatosLiquidacion) => DatosLiquidacion) {
  const repo = crearRepositorioEjemplo({ cincoGarantias: true });
  const reglas = await repo.obtenerReglas();
  jest.spyOn(repo, "obtenerReglas").mockResolvedValue({ ...reglas, ...cambios });
  if (liquidacion) {
    const l = await repo.obtenerLiquidacion("RF-00142");
    jest.spyOn(repo, "obtenerLiquidacion").mockResolvedValue(liquidacion(l!));
  }
  return repo;
}

function montar(nodo: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>{nodo}</ProveedorApp>
    </ProveedorRepositorio>,
  );
}

/** Toca varios botones seguidos, cada uno cuando aparece. */
async function pasar(...textos: string[]) {
  for (const t of textos) await fireEvent.press(await screen.findByText(t));
}

beforeEach(() => {
  mockParametros = {};
  mockEmpujar.mockClear();
});

// La máquina de revisión corre varias suites a la vez: más margen que los 5 s por defecto.
jest.setTimeout(60_000);

describe("R14 · compradores con el servidor", () => {
  it("pide la lista por persona, distingue a quienes no tienen alias y ordena y busca en el servidor", async () => {
    const base = crearRepositorioEjemplo();
    const persona = (clave: string, alias: string, boletos: number) => ({ clave, alias, boletos, ultimaCompra: "2026-12-01T10:00:00-05:00" });
    const listarCompradores = jest.fn(async (_id: string, f?: { alias?: string }) =>
      f?.alias ? { items: [persona("c", "ana.m", 130)], total: 1 } : { items: [persona("a", "Comprador", 1), persona("b", "Comprador", 2), persona("c", "ana.m", 130)], total: 3 },
    );
    const ventas = await base.obtenerVentas("RF-00142");
    mockParametros = { id: "RF-00142", seccion: "compradores" };
    await montar(<Panel />, { ...base, origen: "api", listarCompradores, obtenerVentas: async () => ({ ...ventas, compradoresDistintos: 3 }) });
    expect(await screen.findByText("130 boletos")).toBeTruthy();
    expect(screen.getAllByText("Comprador")).toHaveLength(2);
    await fireEvent.press(screen.getByText("Más boletos"));
    await waitFor(() => expect(listarCompradores).toHaveBeenLastCalledWith("RF-00142", expect.objectContaining({ orden: "boletos" })));
    await fireEvent.press(screen.getByText("Ver los 3"));
    await fireEvent.changeText(await screen.findByLabelText("Buscar por alias"), "ana");
    expect(await screen.findByText("1 de 1")).toBeTruthy();
    expect(listarCompradores).toHaveBeenLastCalledWith("RF-00142", expect.objectContaining({ alias: "ana" }));
  });
});

describe("flujo 6 · pantallas", () => {
  it("con la API, mientras se confirma el resultado no inventa cuáles son las fuentes ni cómo van", async () => {
    const base = crearRepositorioEjemplo();
    const rifa = await base.obtenerRifa("RF-00142");
    const repo: RepositorioRifadores = {
      ...base,
      origen: "api",
      obtenerRifa: () => Promise.resolve({ ...rifa, estado: "Ventas cerradas", fechaSorteo: "2026-01-09" }),
      obtenerResultado: () => Promise.resolve(null),
    };
    mockParametros = { id: "RF-00142" };
    await montar(<Sorteo />, repo);
    expect(await screen.findByText("Estamos confirmando el resultado")).toBeTruthy();
    expect(screen.getByText("La registra una persona de Clover")).toBeTruthy();
    expect(screen.queryByText("Consultando…")).toBeNull();
    expect(screen.queryByText(/Sitio web/)).toBeNull();
  });

  it("Mis rifas abre el panel de la rifa en venta", async () => {
    await montar(<MisRifas />);
    const fila = await screen.findByLabelText(/Moto Yamaha MT-03 2027, En venta/);
    await fireEvent.press(fila);
    expect(mockEmpujar).toHaveBeenCalledWith("/rifa/RF-00142/panel");
  });

  it("con las primeras ventas Mis rifas dice «Menos del 1 %», no «0 %»", async () => {
    const base = crearRepositorioEjemplo();
    await montar(<MisRifas />, { ...base, listarRifas: async () => (await base.listarRifas()).map((r) => ({ ...r, vendidos: Math.min(r.vendidos, 4) })) });
    expect((await screen.findAllByText("Menos del 1 %")).length).toBeGreaterThan(0);
    expect(screen.queryByText("0 %")).toBeNull();
  });

  it("R14 pinta las ventas en vivo y cuándo cierran", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />);
    expect(await screen.findByLabelText("64 % vendido: 640 de 1.000 vendidos")).toBeTruthy();
    expect(screen.getByText("$ 51.200.000")).toBeTruthy();
    expect(screen.getByText("Hoy: 38 boletos · $ 3.040.000")).toBeTruthy();
    // A-01: día hábil anterior, sin «horas antes».
    expect(screen.getByText("Cierran las ventas")).toBeTruthy();
    expect(screen.getByText("14/01/2027 · 23:00, el día hábil anterior al sorteo")).toBeTruthy();
    expect(screen.queryByText(/horas antes/)).toBeNull();
    expect(screen.getByText("Un reservado vuelve a quedar disponible si no se paga en 10 minutos.")).toBeTruthy();
    // La moto es «Verificada por Clover»: ni derechos pagados ni autorización.
    expect(screen.queryByText("Derechos pagados")).toBeNull();
    expect(screen.queryByText(/^Autorización/)).toBeNull();
  });

  it("R14 de una rifa con cinco garantías muestra el comprobante de los derechos", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />, crearRepositorioEjemplo({ cincoGarantias: true }));
    expect(await screen.findByText("$ 11.200.000 · N.º 000000")).toBeTruthy();
  });

  it("R14 tiene el mapa por bloques y el enlace en sus pestañas", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<Panel />);
    await fireEvent.press(await screen.findByRole("tab", { name: "Números" }));
    expect(screen.getAllByLabelText(/^Números 0000 a 0099: \d+ vendidos/)).toHaveLength(1);
    await fireEvent.press(screen.getByRole("tab", { name: "Compartir" }));
    expect(screen.getByText("goclover.app/r/mdv-mt03-2027")).toBeTruthy();
  });

  it("R14 abre el bloque del número buscado y dice su estado", async () => {
    mockParametros = { id: "RF-00142", variante: "bloque", seccion: "mapa" };
    await montar(<Panel />);
    expect(await screen.findByLabelText("Números 0400 a 0499")).toBeTruthy();
    expect(await screen.findByLabelText("Número 0427, Vendido, 30/11/2026 · 09:32")).toBeTruthy();
    expect(screen.getByLabelText("Comprador: laura.r")).toBeTruthy();
  });

  it("R14 sin ventas muestra el estado vacío de compradores", async () => {
    mockParametros = { id: "RF-00142", variante: "sin-ventas" };
    await montar(<Panel />);
    expect(await screen.findByText("Tu rifa ya está en venta")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Compradores" }));
    expect(screen.getByText("Aún no tienes compradores")).toBeTruthy();
  });

  it("R14 con las ventas cerradas dice la fecha de cierre de la rifa", async () => {
    mockParametros = { id: "RF-00142", variante: "cerradas" };
    await montar(<Panel />);
    expect(await screen.findByText("14/01 · 23:00")).toBeTruthy();
    expect(screen.getByText("100 boletos sin vender no participan")).toBeTruthy();
    expect(screen.queryByText(/horas antes/)).toBeNull();
  });

  it("R14 con 100.000 boletos arma el mapa en niveles sin pintar cada número", async () => {
    mockParametros = { id: "RF-00150", seccion: "mapa" };
    await montar(<Panel />);
    expect(await screen.findByText("00000–09999")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Números 30000 a 39999/));
    expect(await screen.findByText("30000–30999")).toBeTruthy();
  });

  it("R15 muestra el ganador verificado con las cifras que cuentan", async () => {
    mockParametros = { id: "RF-00142", variante: "verificado" };
    await montar(<Sorteo />);
    expect(await screen.findByLabelText(/^Ganó el boleto 0427\. Laura Restrepo\./)).toBeTruthy();
    expect(screen.getByText(/^Cuentan las últimas tres cifras: 427\./)).toBeTruthy();
    await fireEvent.press(screen.getByText("Cómo se elige al ganador"));
    expect(await screen.findByText("El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.")).toBeTruthy();
  });

  it("R15 con las ventas cerradas usa el cierre de la rifa y el reporte sale después", async () => {
    mockParametros = { id: "RF-00142", variante: "cerradas" };
    await montar(<Sorteo />, crearRepositorioEjemplo({ cincoGarantias: true }));
    expect(await screen.findByLabelText("Se cerraron las ventas, hecho, 14/01/2027 · 23:00")).toBeTruthy();
    expect(screen.getByText("900 vendidos, 100 sin vender")).toBeTruthy();
    expect(screen.getByText("Los 100 boletos sin vender no participan en el sorteo.")).toBeTruthy();
  });

  it("R15 dice el plazo del ganador para reclamar desde las reglas", async () => {
    mockParametros = { id: "RF-00142", variante: "resultado" };
    await montar(<Sorteo />, await repoCon({ plazoReclamoPremio: { dias: 365, origen: "ley" } }));
    expect(await screen.findByText(/Tiene hasta el 15\/01\/2028 para reclamar el premio\./)).toBeTruthy();
  });

  it("R15 con el número sin vender dice que no hubo ganador y propone otra fecha", async () => {
    mockParametros = { id: "RF-00142", variante: "sin-vender" };
    await montar(<Sorteo />, crearRepositorioEjemplo({ cincoGarantias: true }));
    expect(await screen.findByText("Nadie tenía ese boleto")).toBeTruthy();
    expect(screen.getByText("No hay ganador en este intento. Tu rifa sigue y los 900 boletos vendidos vuelven a participar.")).toBeTruthy();
    expect(screen.getByText("Proponer una fecha")).toBeTruthy();
    expect(screen.queryByText(/se sortea de nuevo/)).toBeNull();
    expect(screen.queryByText("Coordinar la entrega")).toBeNull();
  });

  it("R15 con número y serie explica cómo sale el ganador", async () => {
    mockParametros = { id: "RF-00150", variante: "verificado" };
    await montar(<Sorteo />);
    expect(await screen.findByLabelText(/^Ganó el boleto 35427\./)).toBeTruthy();
    expect(screen.getByText(/La última cifra de la serie 123 y las cuatro cifras del número 5427/)).toBeTruthy();
  });

  it("R16 pide lo que falta en el acta y registra la entrega", async () => {
    mockParametros = { id: "RF-00142", variante: "en-curso" };
    const repo = crearRepositorioEjemplo();
    const espia = jest.spyOn(repo, "registrarEntrega");
    await montar(<Entrega />, repo);
    await pasar("Seguir con las fotos", "Seguir con las firmas", "Seguir", "Registrar la entrega");
    expect(screen.getByText("Te faltan 5 cosas")).toBeTruthy();
    expect(espia).not.toHaveBeenCalled();
    // Cada cosa que falta lleva a su paso, y allá se señala.
    await pasar("Ver lo que falta");
    expect(screen.getByText("Fotos de la entrega")).toBeTruthy();
    expect(screen.getByText(TEXTO_FALTA.fotoPremio)).toBeTruthy();
  });

  it("R16 lee el plazo de entrega de las reglas", async () => {
    mockParametros = { id: "RF-00142", variante: "pendiente" };
    await montar(<Entrega />, await repoCon({ plazoEntregaDias: 45 }));
    expect(await screen.findByText("Debe ser antes del 01/03/2027, 45 días desde que Clover verificó a quien ganó.")).toBeTruthy();
  });

  it("R16 dice el plazo de la declaración jurada y acepta solo PDF", async () => {
    mockParametros = { id: "RF-00142", variante: "en-curso", seccion: "declaracion" };
    await montar(<Entrega />, await repoCon({ plazoDeclaracionDiasHabiles: 7 }));
    expect(
      await screen.findByText(/Puedes subirla después, hasta 7 días hábiles después del acta\.$/),
    ).toBeTruthy();
    expect(screen.getAllByText("Solo PDF, hasta 10 MB.").length).toBeGreaterThan(0);

    elegirArchivo.mockResolvedValueOnce({ canceled: false, assets: [{ name: "declaracion.jpg", uri: "file:///d.jpg", mimeType: "image/jpeg", size: 2048 }] });
    await fireEvent.press(screen.getByText("Subir el PDF"));
    // En iPhone se abre un instante después, cuando ya no hay otra hoja cerrándose.
    await waitFor(() => expect(elegirArchivo).toHaveBeenLastCalledWith({ type: ["application/pdf"] }));
    expect(await screen.findByText("Este archivo no es PDF. Sube un archivo PDF.")).toBeTruthy();

    elegirArchivo.mockResolvedValueOnce({ canceled: false, assets: [{ name: "declaracion-laura.pdf", uri: "file:///d.pdf", mimeType: "application/pdf", size: 2048 }] });
    await fireEvent.press(screen.getByText("Subir el PDF"));
    expect(await screen.findByText("declaracion-laura.pdf")).toBeTruthy();
    expect(screen.getByLabelText("Cambiar la declaración de Laura, en PDF")).toBeTruthy();
    expect(screen.queryByText("Este archivo no es PDF. Sube un archivo PDF.")).toBeNull();
  });

  it("R16 con el acta completa confirma y queda esperando validación", async () => {
    mockParametros = { id: "RF-00142", variante: "en-curso-lista", seccion: "declaracion" };
    const repo = crearRepositorioEjemplo();
    await montar(<Entrega />, repo);
    await pasar("Registrar la entrega");
    expect(await screen.findByText("¿Registrar la entrega?")).toBeTruthy();
    expect((await repo.obtenerEntrega("RF-00142")).estado).not.toBe("Pendiente de validación");
    // El del diálogo va antes que el de la barra de abajo.
    await fireEvent.press(screen.getAllByText("Registrar la entrega")[0]!);
    expect(await screen.findByText("Clover está revisando tu acta")).toBeTruthy();
    expect((await repo.obtenerEntrega("RF-00142")).estado).toBe("Pendiente de validación");
  });

  it("R17 pinta el desembolso y la doble aprobación", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<PantallaLiquidacion />, crearRepositorioEjemplo({ cincoGarantias: true }));
    expect((await screen.findAllByText("$ 71.672.000")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Transferido").length).toBeGreaterThan(0);
    expect(screen.getByText("La revisan dos personas, por ser más de $ 20.000.000")).toBeTruthy();
    expect(screen.getByText("$ 21.432.000")).toBeTruthy();
    // Sin gastos de administración ni timbre en las reglas, el desglose queda igual.
    expect(screen.queryByText("Gastos de administración")).toBeNull();
    expect(screen.queryByText("Impuesto de timbre")).toBeNull();
  });

  it("R17 de una «Verificada por Clover»: sin adelanto ni devoluciones", async () => {
    mockParametros = { id: "RF-00142" };
    await montar(<PantallaLiquidacion />);
    expect((await screen.findAllByText("$ 64.152.000")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/18\.240\.000/)).toBeNull();
    expect(screen.queryByText(/póliza/i)).toBeNull();
  });

  it("R17 suma los gastos de administración y el timbre cuando las reglas los traen", async () => {
    mockParametros = { id: "RF-00142" };
    const repo = await repoCon(
      { porcentajes: { ...(await crearRepositorioEjemplo().obtenerReglas()).porcentajes, gastosAdministracion: { valor: 1, origen: "ley" }, timbre: { valor: 1, origen: "ley", umbral: 298_794_000 } } },
      (l) => ({ ...l, adelanto: l.adelanto + 112_000, desembolso: l.desembolso + 11_200 }),
    );
    await montar(<PantallaLiquidacion />, repo);
    await pasar("Ver todo");
    expect((await screen.findAllByText("$ 71.683.200")).length).toBeGreaterThan(0);
    expect(screen.getByText("Gastos de administración")).toBeTruthy();
    expect(screen.getByText("Impuesto de timbre")).toBeTruthy();
    expect(screen.getAllByText("+ $ 11.200").length).toBeGreaterThan(0);
    // Un chip de origen por cada grupo con regla: derechos, gastos y timbre (ley) y comisión (supuesto).
    expect(screen.getAllByText("Regla legal").length).toBeGreaterThanOrEqual(3);
  });

  it("R18 cambia de segmento", async () => {
    await montar(<Historial />);
    expect(await screen.findByText("Moto Yamaha XTZ 150 2026")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Documentos" }));
    expect(screen.getByText("Certificado de existencia")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByRole("tab", { name: "Soporte" }));
    });
    expect(screen.getByLabelText(/^Caso (N\.º )?SP-2207/)).toBeTruthy();
  });

  it("R18 un documento muestra sus datos y se baja de su archivo, sin dibujarlo", async () => {
    const base = crearRepositorioEjemplo();
    const descargarDocumento = jest.fn(() => Promise.resolve(null));
    const documento = { id: "certificado_camara", nombre: "Certificado de cámara de comercio", fecha: "2026-12-03", tipo: "certificado_camara" as const, grupo: "empresa" as const, estado: "Verificado", archivo: "ARC-1" };
    mockParametros = { vista: "visor", doc: "certificado_camara" };
    await montar(<Historial />, { ...base, origen: "api", listarDocumentos: () => Promise.resolve([documento]), descargarDocumento });
    expect(await screen.findByText("Verificado")).toBeTruthy();
    expect(screen.queryByLabelText(/Dibujo del documento/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Descargar" }));
    await waitFor(() => expect(descargarDocumento).toHaveBeenCalledWith({ clave: "archivo", archivo: "ARC-1" }));
  });
});

it("una pregunta frecuente se abre para leer la respuesta", async () => {
  await montar(<PreguntasFrecuentes />);
  await fireEvent.press(await screen.findByRole("button", { name: "¿Cuánto cobra Clover?" }));
  expect(screen.getByText(/La comisión de Clover es/)).toBeTruthy();
});
