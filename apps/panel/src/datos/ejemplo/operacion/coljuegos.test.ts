/**
 * Cambios de Coljuegos en A2–A6 con datos de ejemplo (bloque a de docs/coljuegos/PLAN.md):
 * A-01, A-10, A-14, A-15, A-16, A-20 y A-22.
 */
import { describe, expect, it } from "vitest";
import { crearRepositorioEjemplo } from "../index";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "../equipo";
import { FESTIVOS_EJEMPLO } from "../parametros";
import type { ClavePersona } from "../../tipos/comun";
import { cierreDeVentas } from "../../../reglas/dias-habiles";
import { csvBoleteria } from "../../../locales/operacion/boleteria";
import { calendarioVenta, conteoNumeros, plazoMinimo, reporteBoleteria, seVendeAhora } from "./coljuegos";
import { SORTEOS_SEMILLA } from "./sorteos";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;

async function entrar(repo: Repo, clave: ClavePersona): Promise<string> {
  const paso1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!paso1.ok) throw new Error(paso1.mensaje);
  const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
  if (!paso2.ok) throw new Error(paso2.mensaje);
  return paso2.valor.token;
}

async function preparar() {
  const repo = crearRepositorioEjemplo("ensayo");
  return { repo, andrea: await entrar(repo, "agomez"), daniel: await entrar(repo, "dcardenas"), julian: await entrar(repo, "jtorres") };
}

describe("A-01 · cierre de ventas el día hábil anterior al sorteo", () => {
  it("A6 muestra el cierre del día hábil anterior, a la hora del sorteo; nada de «3 horas»", async () => {
    const { repo, andrea } = await preparar();
    // RF-00163: viernes 04/12 23:00 → jueves 03/12 23:00.
    const d163 = await repo.detalleSorteo(andrea, "RF-00163");
    expect(d163?.cierreVentas).toBe(cierreDeVentas("2026-12-04T23:00:00-05:00", FESTIVOS_EJEMPLO));
    expect(d163?.cierreVentas).toBe("2026-12-03T23:00:00-05:00");
    expect(d163?.venta?.cierre).toBe("2026-12-03T23:00:00-05:00");
    expect(d163?.pasos[0]).toMatchObject({ titulo: "Ventas cerradas", estado: "hecho" });
    expect((await repo.rifa("RF-00163"))?.estado).toBe("ventas_cerradas");
    // RF-00136: sábado 05/12 22:40 → viernes 04/12 22:40 (hoy): todavía en venta.
    const d136 = await repo.detalleSorteo(andrea, "RF-00136");
    expect(d136?.falta).toEqual({ tipo: "cierre_ventas", a: "2026-12-04T22:40:00-05:00" });
    const textos = JSON.stringify([d163?.pasos, d136?.pasos, d136?.acciones]);
    expect(textos).not.toMatch(/3 horas/);
  });

  it("salta festivos: un sorteo el miércoles 09/12/2026 cierra el lunes 07 (el 08 es festivo)", () => {
    expect(cierreDeVentas("2026-12-09T23:00:00-05:00", FESTIVOS_EJEMPLO)).toBe("2026-12-07T23:00:00-05:00");
  });

  it("el día del sorteo no se vende", () => {
    const rifa = { id: "RF-00136", boletos: 100, vendidos: 82, sorteo: "2026-12-05T22:40:00-05:00", creada: "2026-10-20T09:15:00-05:00" } as unknown as Parameters<typeof calendarioVenta>[0];
    const v = calendarioVenta(rifa, "2026-10-29T10:00:00-05:00");
    expect(seVendeAhora(v, "2026-12-04T10:42:00-05:00")).toBe(true);
    expect(seVendeAhora(v, "2026-12-05T08:00:00-05:00")).toBe(false);
  });
});

describe("A-15 · la venta empieza sola en su fecha", () => {
  it("A4 muestra la fecha pedida y que falta el acto; A5 la calcula con el cargue del acto", async () => {
    const { repo, andrea } = await preparar();
    const a4 = await repo.detalleRevision(andrea, "RF-00170");
    expect(a4?.rifa.venta).toMatchObject({ inicioPedido: "2026-12-15T08:00:00-05:00", cierre: "2027-01-12T23:00:00-05:00" });
    expect(a4?.rifa.venta?.inicio).toBeUndefined();
    const a5 = await repo.detalleTramite(andrea, "RF-00165");
    expect(a5?.venta?.acto).toBeUndefined();
    expect(a5?.venta?.cierre).toBe("2027-01-13T22:30:00-05:00");
  });

  it("al registrar la autorización con la fecha pedida en el futuro, queda «autorizada» y empieza sola después", async () => {
    const { repo, andrea } = await preparar();
    const rifa = await repo.rifa("RF-00167");
    if (!rifa) throw new Error("falta la RF-00167");
    rifa.creada = "2026-12-01T10:20:00-05:00"; // pide vender desde el 15/12
    const r = await repo.registrarRespuesta(andrea, "RF-00167", {
      tipo: "autorizada", numero: "Res. 0000 de 2026", fechaResolucion: "2026-12-03", vigenteHasta: "2027-01-23",
    });
    expect(r).toMatchObject({ ok: true, mensaje: "Autorización registrada. La venta empieza sola el 15/12/2026 08:00. Queda en la bitácora." });
    expect(rifa.estado).toBe("autorizada");
    const d = await repo.detalleTramite(andrea, "RF-00167");
    expect(d?.venta).toMatchObject({ inicio: "2026-12-15T08:00:00-05:00" });
  });

  it("A6 da el inicio de la venta de las rifas autorizadas (la última entre la pedida y el acto)", async () => {
    const { repo, andrea } = await preparar();
    const d = await repo.detalleSorteo(andrea, "RF-00136");
    // Pedida: 20/10 + 14 = 03/11 08:00. Acto: aprobación 22/10 + 5 días hábiles = 29/10 10:00.
    expect(d?.venta).toMatchObject({ inicioPedido: "2026-11-03T08:00:00-05:00", acto: "2026-10-29T10:00:00-05:00", inicio: "2026-11-03T08:00:00-05:00" });
  });
});

describe("A-16 · días mínimos desde la solicitud", () => {
  it("A4 cuenta desde la solicitud (el envío a revisión) con el mínimo de los parámetros", async () => {
    const { repo, andrea } = await preparar();
    const d = await repo.detalleRevision(andrea, "RF-00170");
    expect(d?.chequeo.find((c) => c.codigo === "sorteo_30_dias")).toMatchObject({
      cumple: true, dato: "Solicitud 01/12/2026 → sorteo 13/01/2027 = 43 días · mínimo 30",
    });
    const corta = await repo.detalleRevision(andrea, "RF-00169");
    expect(corta?.chequeo.find((c) => c.codigo === "sorteo_30_dias")).toMatchObject({ cumple: false });
    expect(plazoMinimo("2026-12-04T10:00:00-05:00", "2027-01-03T22:30:00-05:00", 30, "radicacion")).toMatchObject({ dias: 30, cumple: true });
    expect(plazoMinimo("2026-12-04T10:00:00-05:00", "2027-01-02T22:30:00-05:00", 30, "radicacion")).toMatchObject({ dias: 29, cumple: false });
  });

  it("A5 bloquea radicar con su razón si el sorteo queda a menos de los días mínimos", async () => {
    const { repo, andrea } = await preparar();
    const ok = await repo.detalleTramite(andrea, "RF-00165");
    expect(ok?.plazoMinimo).toMatchObject({ desde: "radicacion", dias: 41, minimo: 30, cumple: true });
    const rifa = await repo.rifa("RF-00166");
    if (!rifa) throw new Error("falta la RF-00166");
    rifa.sorteo = "2026-12-31T22:30:00-05:00";
    const d = await repo.detalleTramite(andrea, "RF-00166");
    const radicar = d?.acciones.find((a) => a.accion === "radicar");
    expect(radicar?.bloqueo).toMatchObject({ razon: "plazo_minimo_sorteo" });
    expect(radicar?.bloqueo?.texto).toBe("No puedes radicar: el sorteo del 31/12/2026 queda a 27 días de la radicación y el mínimo es 30. El rifador debe elegir otra fecha.");
    expect(await repo.radicar(andrea, "RF-00166")).toMatchObject({ ok: false, error: "estado_invalido" });
  });

  it("el mínimo sale de los parámetros vigentes", async () => {
    const { repo, andrea } = await preparar();
    const p = await repo.parametros();
    if (p.dias_minimos_sorteo) p.dias_minimos_sorteo.valor = 45;
    const d = await repo.detalleTramite(andrea, "RF-00165");
    expect(d?.plazoMinimo).toMatchObject({ minimo: 45, cumple: false });
  });
});

describe("A-10 · estados de los números con el vocabulario de la norma", () => {
  it("antes de autorizar no hay números; en venta, disponibles, reservados y vendidos; al cierre, no vendidos y ganadora", async () => {
    const { repo, andrea } = await preparar();
    const rifa = await repo.rifa("RF-00136");
    if (!rifa) throw new Error("falta la RF-00136");
    expect(conteoNumeros(rifa, "2026-12-04T10:42:00-05:00", { autorizada: false })).toEqual({});
    const v = calendarioVenta(rifa, "2026-10-29T10:00:00-05:00");
    expect(conteoNumeros(rifa, "2026-10-30T10:00:00-05:00", { autorizada: true, venta: v })).toEqual({ autorizado: 100 });
    expect((await repo.detalleSorteo(andrea, "RF-00136"))?.numeros).toEqual({ disponible: 15, reservado: 3, vendido: 82 });
    expect((await repo.detalleSorteo(andrea, "RF-00139"))?.numeros).toEqual({ vendido: 100, no_vendido: 0 });
    expect((await repo.detalleSorteo(andrea, "RF-00314"))?.numeros).toEqual({ vendido: 87, no_vendido: 12, ganador: 1 });
  });
});

describe("A-20 · ganador no vendido: «Próximo a reprogramar»", () => {
  it("la RF-00314 muestra el trámite de reprogramación con la nueva fecha y sin respuesta del operador", async () => {
    const { repo, andrea } = await preparar();
    const d = await repo.detalleSorteo(andrea, "RF-00314");
    expect(d?.falta).toEqual({ tipo: "reprogramar", respuesta: "esperando" });
    expect(d?.ganador).toMatchObject({ numero: "07", confirmado: true, vendido: false });
    expect(d?.ganador?.comprador).toBeUndefined();
    expect(d?.reprogramacion).toMatchObject({ nuevaFecha: "2027-01-06T23:00:00-05:00", loteria: "manizales" });
    expect(d?.reprogramacion?.respuesta).toBeUndefined();
    expect(d?.pasos.map((p) => p.titulo)).toContain("Próximo a reprogramar");
    const cola = await repo.colaSorteos(andrea, { pestana: "confirmados" });
    expect(cola.elementos.find((f) => f.id === "RF-00314")?.falta).toEqual({ tipo: "reprogramar", respuesta: "esperando" });
  });

  it("al confirmar un resultado cuyo número no se vendió, pide la reprogramación al operador", async () => {
    // Variante de la semilla: el 41 de la RF-00139 se anuló antes del cierre y nadie lo volvió a comprar.
    const s139 = SORTEOS_SEMILLA.find((x) => x.id === "RF-00139");
    if (!s139) throw new Error("falta la RF-00139");
    const original = structuredClone(s139);
    s139.noVendidos = [41];
    s139.anulados = [41];
    delete s139.boletos["41"];
    try {
      const { repo, daniel } = await preparar();
      const r = await repo.confirmarResultado(daniel, "RF-00139", { revisoEvidencias: true });
      expect(r).toMatchObject({
        ok: true,
        mensaje: "Resultado confirmado. El 0041 no se vendió: la rifa queda próxima a reprogramar y pedimos la nueva fecha al operador. Queda en la bitácora.",
      });
      const d = await repo.detalleSorteo(daniel, "RF-00139");
      expect(d?.falta).toEqual({ tipo: "reprogramar", respuesta: "esperando" });
      // Jueves 03/12 + 30 días → el primer jueves de la Lotería de Bogotá desde el 03/01/2027.
      expect(d?.reprogramacion).toMatchObject({ solicitada: { quien: "dcardenas" }, nuevaFecha: "2027-01-07T22:30:00-05:00", loteria: "bogota" });
      expect(d?.numeros).toEqual({ vendido: 99, no_vendido: 0, ganador: 1 });
      expect((await repo.rifa("RF-00139"))?.resultado?.ganadorId).toBeUndefined();
      expect(d?.historial.some((e) => e.accion.startsWith("Pidió la reprogramación al operador"))).toBe(true);
    } finally {
      Object.assign(s139, original);
      delete s139.noVendidos;
      delete s139.anulados;
    }
  });
});

describe("A-22 · reporte de boletería al cierre", () => {
  it("existe desde el cierre, con vendidas, no vendidas y anuladas, y sale en CSV", async () => {
    const { repo, andrea } = await preparar();
    expect((await repo.detalleSorteo(andrea, "RF-00136"))?.boleteria).toBeUndefined();
    const d = await repo.detalleSorteo(andrea, "RF-00314");
    const b = d?.boleteria;
    expect(b?.generado).toBe("2026-12-01T23:00:00-05:00");
    expect(b?.vendidas).toHaveLength(87);
    expect(b?.noVendidas).toEqual(["0003", "0007", "0012", "0019", "0026", "0033", "0048", "0051", "0064", "0072", "0080", "0088", "0095"]);
    expect(b?.anuladas).toEqual(["0033", "0051"]);
    const csv = b ? csvBoleteria("RF-00314", b) : "";
    expect(csv.split("\n")[0]).toBe("rifa,numero,grupo");
    expect(csv).toContain("RF-00314,0007,no_vendida");
    expect(csv).toContain("RF-00314,0033,anulada");
    expect(csv.trim().split("\n")).toHaveLength(1 + 87 + 13 + 2);
  });

  it("toda la boletería de una rifa vendida completa queda en «vendidas»", () => {
    const rifa = { id: "RF-00139", boletos: 100, vendidos: 100 } as unknown as Parameters<typeof reporteBoleteria>[0];
    const r = reporteBoleteria(rifa, "2026-12-02T22:30:00-05:00", []);
    expect([r.vendidas.length, r.noVendidas.length, r.vendidas[0], r.vendidas[99]]).toEqual([100, 0, "0000", "0099"]);
  });
});

describe("A-14 · interruptor general de ventas", () => {
  it("los parámetros traen quién, cuándo y por qué se suspendieron las ventas", async () => {
    const { repo } = await preparar();
    const p = await repo.parametros();
    expect(p.ventas_suspendidas?.valor).toBe(false);
    p.ventas_suspendidas = { ...p.ventas_suspendidas, clave: "ventas_suspendidas", fuente: "ley", valor: true, cambio: { quien: "dcardenas", cuando: "2026-12-04T10:30:00-05:00", motivo: { codigo: "orden_autoridad", detalle: "Coljuegos pidió suspender mientras revisa el operador." } } };
    expect((await repo.parametros()).ventas_suspendidas?.cambio?.quien).toBe("dcardenas");
  });
});
