/**
 * Flujo 5 · cambios de la norma de Coljuegos 2025 (docs/coljuegos/PLAN.md): cierre de ventas que da la API (A-01),
 * días desde la solicitud de autorización (A-16), gastos de administración e impuesto de timbre (A-21) y
 * documentos solo en PDF (A-13).
 */
import { render, screen } from "@testing-library/react-native";
import {
  HOY_CREACION,
  REGLAS,
  crearRepositorioEjemplo,
  formatearPesos,
  simular,
  type ReglasRifa,
  type RepositorioRifadores,
} from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import { diasAntesDelSorteo, textoCierreVentas, tiposSelector, admiteImagenes } from "@/flujos/f5/coljuegos";
import { cuentasR8, filasPagoR12 } from "@/flujos/f5/cuentas";
import { CuentasR8Vista } from "@/flujos/f5/Simulador";
import Sorteo from "../app/crear-rifa/sorteo";
import Evidencias from "../app/crear-rifa/evidencias";

jest.setTimeout(60_000);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

let mockParametros: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParametros,
  useNavigation: () => ({ getParent: () => null }),
  useIsFocused: () => true,
  useSegments: () => [],
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
}));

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
});

const moto = { boletos: 1000, precio: 80_000, valorPremio: 32_000_000 };
/** Reglas con los parámetros de A-21 (en la prueba: con datos de ejemplo no vienen). Umbral bajo para que el timbre aplique. */
const CON_CARGOS: ReglasRifa = {
  ...REGLAS,
  porcentajes: {
    ...REGLAS.porcentajes,
    gastosAdministracion: { valor: 1, origen: "ley" },
    timbre: { valor: 1, origen: "ley", umbral: 10_000_000 },
  },
};
/** «− $ 2.320.000» → -2320000; «+ $ 44.800» → 44800. */
const pesos = (t: string) => {
  const n = Number(t.replace(/\D/g, ""));
  return /^[−-]/.test(t.trim()) ? -n : n;
};

describe("A-21 · gastos de administración e impuesto de timbre", () => {
  it("sin los parámetros, el simulador queda igual que antes", () => {
    const c = cuentasR8({ ...moto, reglas: REGLAS });
    expect(c.filasAdelanto.map((f) => f.concepto)).toEqual(["Derechos de explotación", "Comisión Clover", "Póliza"]);
    expect(c.adelanto).toBe("$\u00a018.240.000");
    expect(c.notaAjuste).toBe("Derechos y comisión se ajustan a lo que vendas al cerrar. La póliza no se devuelve.");
    expect(c.parcial.filas.some((f) => /gastos|timbre/i.test(f.concepto))).toBe(false);
    const r12 = filasPagoR12({ ...moto, polizaPropia: false, reglas: REGLAS });
    expect(r12.filas).toHaveLength(3);
    expect(r12.notaAjuste).toBe("Al cerrar las ventas, ajustamos derechos y comisión a lo que vendas y te devolvemos la diferencia. La póliza no se devuelve.");
  });

  it("con los parámetros suma las dos líneas, cada una con su origen, y cuadra con simular()", () => {
    const c = cuentasR8({ ...moto, reglas: CON_CARGOS });
    const r = simular({ ...moto, porcentajes: CON_CARGOS.porcentajes, escenarioParcial: CON_CARGOS.escenarioParcial });
    const gastos = c.filasAdelanto.find((f) => f.concepto === "Gastos de administración");
    const timbre = c.filasAdelanto.find((f) => f.concepto === "Impuesto de timbre");
    expect(gastos).toMatchObject({ valor: "$\u00a0112.000", origen: "ley", base: "1 % de los derechos" });
    expect(timbre).toMatchObject({ valor: "$\u00a0112.000", origen: "ley" });
    expect(c.adelanto).toBe(formatearPesos(r.adelanto.total));
    expect(c.adelanto).toBe("$\u00a018.464.000");
    expect(c.filasAdelanto.reduce((s, f) => s + pesos(f.valor), 0)).toBe(r.adelanto.total);
    expect(c.todo.teQuedan).toBe(formatearPesos(r.siVendeTodo.teQuedan));
    expect(c.parcial.teQuedan).toBe(formatearPesos(r.siVende60.teQuedan));
    expect(c.notaAjuste).toBe("Derechos, comisión, gastos de administración e impuesto de timbre se ajustan a lo que vendas al cerrar. La póliza no se devuelve.");
  });

  it("el desglose de «Cómo se calcula» suma lo que te desembolsamos", () => {
    const c = cuentasR8({ ...moto, reglas: CON_CARGOS });
    const r = simular({ ...moto, porcentajes: CON_CARGOS.porcentajes, escenarioParcial: CON_CARGOS.escenarioParcial });
    const filas = c.parcial.filas;
    const hasta = filas.findIndex((f) => f.concepto === "Te desembolsamos");
    const suma = filas.slice(0, hasta).reduce((s, f) => s + pesos(f.valor), 0);
    expect(suma).toBe(r.siVende60.desembolso);
    expect(filas.find((f) => f.concepto === "Te devolvemos gastos de administración")?.valor).toBe("+\u00a0$\u00a044.800");
    expect(filas.find((f) => f.concepto === "Te devolvemos impuesto de timbre")?.valor).toBe("+\u00a0$\u00a0112.000");
  });

  it("el timbre no aplica si los derechos no pasan el umbral", () => {
    const reglas = { ...CON_CARGOS, porcentajes: { ...CON_CARGOS.porcentajes, timbre: { valor: 1, origen: "ley" as const, umbral: 312_000_000 } } };
    const timbre = cuentasR8({ ...moto, reglas }).filasAdelanto.find((f) => f.concepto === "Impuesto de timbre");
    expect(timbre).toMatchObject({ valor: "$\u00a00", base: "No aplica: los derechos no superan $\u00a0312.000.000" });
  });

  it("R12: «Pagas ahora» con las dos líneas y el total de simular()", () => {
    const pago = filasPagoR12({ ...moto, polizaPropia: false, reglas: CON_CARGOS });
    expect(pago.filas.map((f) => f.concepto)).toEqual(["Derechos de explotación", "Gastos de administración", "Impuesto de timbre", "Comisión Clover", "Póliza"]);
    expect(pago.total).toBe("$\u00a018.464.000");
  });

  it("R8 pinta las dos líneas nuevas entre lo que pagas ahora", async () => {
    const c = cuentasR8({ ...moto, reglas: CON_CARGOS });
    await render(<CuentasR8Vista c={c} reglas={CON_CARGOS} onVerCalculo={() => undefined} />);
    expect(screen.getByText("Gastos de administración")).toBeTruthy();
    expect(screen.getByText("Impuesto de timbre")).toBeTruthy();
    expect(screen.getByText(/18\.464\.000/)).toBeTruthy();
  });
});

describe("A-01 · cierre de ventas", () => {
  it("con «día hábil anterior» dice la regla y la fecha que da la API, sin calcular horas", () => {
    const t = textoCierreVentas(REGLAS, { cierre: "2027-01-14T23:00:00-05:00", fechaSorteo: "2027-01-15", horaSorteo: "23:00" });
    expect(t).toEqual({ valor: "14/01/2027 · 23:00", detalle: "Las ventas cierran el día hábil anterior al sorteo.", origen: "ley" });
    expect(textoCierreVentas(REGLAS, { fechaSorteo: null })).toMatchObject({ valor: null, detalle: "Las ventas cierran el día hábil anterior al sorteo." });
  });

  it("solo con la regla anterior («horas_antes») se calcula por horas", () => {
    const viejas = { ...REGLAS, cierreVentas: { regla: "horas_antes" as const, origen: "supuesto" as const } };
    expect(textoCierreVentas(viejas, { fechaSorteo: "2027-01-15", horaSorteo: "23:00" })).toEqual({
      valor: "15/01/2027 · 20:00",
      detalle: "Tres horas antes del sorteo.",
      origen: "supuesto",
    });
  });

  it("R9 lee el cierre del borrador guardado (no «3 horas antes»)", async () => {
    mockParametros = { variante: "elegida" };
    await montar(<Sorteo />);
    expect(await screen.findByText("Las ventas cierran el 14/01/2027 a las 23:00, el día hábil anterior.", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText(/horas antes del sorteo/)).toBeNull();
  });

  it("R9 sin fecha no inventa una hora de cierre", async () => {
    mockParametros = { variante: "sin-fecha" };
    await montar(<Sorteo />);
    expect(await screen.findByText(/La primera posible es el 11\/12\/2026/)).toBeTruthy();
    expect(screen.queryByText(/Las ventas cierran el \d{2}\/\d{2}\/\d{4}/)).toBeNull();
  });
});

describe("A-16 · días desde la solicitud de autorización", () => {
  it("el calendario suma la revisión esperada si viene", () => {
    expect(diasAntesDelSorteo(REGLAS)).toBe(REGLAS.diasMinimosSorteo);
    expect(diasAntesDelSorteo({ ...REGLAS, diasRevisionEsperados: 5 })).toBe(REGLAS.diasMinimosSorteo + 5);
  });

  it("R9 dice desde cuándo se puede sortear", async () => {
    mockParametros = { variante: "sin-fecha" };
    await montar(<Sorteo />);
    expect(await screen.findByText("Más de 30 días desde hoy. La primera posible es el 11/12/2026.")).toBeTruthy();
  });
});

describe("A-13 · documentos solo en PDF", () => {
  it("el selector pide los tipos del propósito y las fotos siguen como imagen", () => {
    expect(tiposSelector("evidencia")).toEqual(["application/pdf"]);
    expect(tiposSelector("poliza")).toEqual(["application/pdf"]);
    expect(admiteImagenes("evidencia")).toBe(false);
    expect(admiteImagenes("foto_premio")).toBe(true);
  });

  it("R10 dice «Solo PDF» antes de subir y ya no ofrece «PDF, JPG o PNG»", async () => {
    mockParametros = { variante: "vacio" };
    await montar(<Evidencias />);
    expect((await screen.findAllByText("Solo PDF, hasta 10 MB.")).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/PDF, JPG o PNG/)).toBeNull();
    expect(screen.getByLabelText("Subir factura en PDF")).toBeTruthy();
  });

  it("R10 rechaza una foto de la factura con el mensaje de validarArchivo", async () => {
    mockParametros = { variante: "error-formato" };
    await montar(<Evidencias />);
    expect(await screen.findByText("Este archivo no es PDF. Sube un archivo PDF.")).toBeTruthy();
  });
});
