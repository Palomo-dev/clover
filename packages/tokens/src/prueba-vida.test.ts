import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { avisoVida, FALLO_CONEXION, falloDelServidor, hacerPruebaVida, type EstadoVida, type FalloFoto, type MemoriaVida, type OpcionesVida, type PasoVida, type PruebaVida } from "./prueba-vida";

const PASOS: PasoVida[] = ["frente", "derecha", "cerca", "izquierda"];
const con = (hechos: number): PruebaVida => ({ id: "p1", pasos: PASOS, hechos, siguiente: PASOS[hechos] ?? null, selfie: hechos === 4 ? "ARC-1" : null });
const girar: FalloFoto = { motivo: "falta_girar", titulo: "Gira un poco más", texto: "Despacio." };

function montar(darPaso: (id: string, paso: PasoVida, foto: string) => Promise<PruebaVida>, tomar: () => Promise<string | null> = () => Promise.resolve("foto"), mas: Partial<OpcionesVida<string>> = {}) {
  const estados: EstadoVida[] = [];
  const aciertos = vi.fn();
  const parar = hacerPruebaVida({ empezar: () => Promise.resolve(con(0)), darPaso, tomar, falloDe: (e) => e as FalloFoto, alCambiar: (e) => estados.push(e), alAcertar: aciertos, ...mas });
  return { estados, aciertos, parar, ultimo: () => estados.at(-1) };
}

describe("prueba de vida", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("recorre los pasos en el orden del servidor y entrega la selfie", async () => {
    const pedidos: PasoVida[] = [];
    const m = montar((_, paso) => (pedidos.push(paso), Promise.resolve(con(pedidos.length))));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(pedidos).toEqual(PASOS);
    expect(m.aciertos).toHaveBeenCalledTimes(4);
    expect(m.ultimo()).toEqual({ fase: "lista", selfie: "ARC-1" });
  });

  it("avisa cuándo moverse, cuenta 3, 2, 1, toma la foto y dice que quedó", async () => {
    const tomar = vi.fn(() => Promise.resolve("foto"));
    const m = montar((_, paso) => Promise.resolve(con(PASOS.indexOf(paso) + 1)), tomar);
    const dice = () => avisoVida(m.ultimo()!);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(dice()).toMatchObject({ titulo: "Pon tu cara en el óvalo", avance: "Foto 1 de 4", cuenta: 0 });
    const cuentas: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      await vi.advanceTimersByTimeAsync(i === 0 ? 300 : 800);
      expect(dice().titulo).toBe("No te muevas");
      cuentas.push(dice().cuenta);
    }
    expect(cuentas).toEqual([3, 2, 1]);
    expect(tomar).not.toHaveBeenCalled(); // la foto sale al terminar la cuenta, no antes
    await vi.advanceTimersByTimeAsync(800);
    expect(tomar).toHaveBeenCalledTimes(1);
    expect(dice()).toMatchObject({ titulo: "¡Quedó bien!", avance: "Foto 1 de 4", tono: "bien" });
    await vi.advanceTimersByTimeAsync(1_200);
    expect(dice()).toMatchObject({ titulo: "Gira la cabeza a tu derecha", hacia: "derecha", avance: "Foto 2 de 4" });
  });

  it("si una foto no sirve, dice por qué y vuelve a intentar el mismo paso", async () => {
    let intentos = 0;
    const m = montar((_, paso) => (paso === "derecha" && ++intentos === 1 ? Promise.reject(girar) : Promise.resolve(con(PASOS.indexOf(paso) + 1))));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(m.estados).toContainEqual({ fase: "paso", paso: "derecha", hechos: 1, total: 4, momento: "mueve", cuenta: 0, fallo: girar });
    expect(m.ultimo()).toEqual({ fase: "lista", selfie: "ARC-1" });
  });

  it("para después de varias seguidas, si el servidor la cierra, sin conexión o sin cámara", async () => {
    const terco = montar(() => Promise.reject(girar));
    const cerrada = montar(() => Promise.reject({ ...girar, reinicia: true }));
    const sinRed = montar(() => Promise.reject(FALLO_CONEXION));
    const sinCamara = montar(() => Promise.resolve(con(1)), () => Promise.resolve(null));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(terco.ultimo()?.fase).toBe("paso");
    for (const m of [cerrada, sinRed, sinCamara]) expect(m.ultimo()?.fase).toBe("detenida");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(terco.ultimo()).toEqual({ fase: "detenida", fallo: girar, hechos: 0, total: 4 });
  });

  /** 1 de enero de 2027: el servidor aceptó la foto 3, la app nunca se enteró y se quedó en «La estamos revisando». */
  it("si se pierde la respuesta de una foto, la vuelve a mandar y sigue donde va el servidor", async () => {
    let hechos = 0;
    const pedidos: PasoVida[] = [];
    const m = montar((_, paso) => {
      pedidos.push(paso);
      if (PASOS.indexOf(paso) < hechos) return Promise.reject({ motivo: "otro", titulo: "Ese no es el paso que sigue", texto: "", siguiente: PASOS[hechos], reinicia: true });
      hechos += 1;
      return pedidos.length === 3 ? new Promise(() => undefined) : Promise.resolve(con(hechos));
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pedidos).toEqual(["frente", "derecha", "cerca", "cerca", "izquierda"]);
    expect(m.ultimo()).toEqual({ fase: "lista", selfie: "ARC-1" });
  });

  it("si se pierde la respuesta de la última, pregunta por la selfie que ya quedó", async () => {
    let hechos = 0;
    const m = montar(
      () => {
        if (hechos === 4) return Promise.reject({ motivo: "otro", titulo: "Se acabó el tiempo", texto: "", completa: true, reinicia: true });
        hechos += 1;
        return hechos === 4 ? new Promise(() => undefined) : Promise.resolve(con(hechos));
      },
      undefined,
      { selfieHecha: () => Promise.resolve("ARC-9") },
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.ultimo()).toEqual({ fase: "lista", selfie: "ARC-9" });
  });

  it("ninguna espera es infinita: sin respuesta avisa que demora, para y deja intentar otra vez", async () => {
    const sinRevisar = montar(() => new Promise(() => undefined));
    const sinEmpezar = montar(() => Promise.resolve(con(1)), undefined, { empezar: () => new Promise(() => undefined) });
    await vi.advanceTimersByTimeAsync(12_000);
    expect(avisoVida(sinRevisar.ultimo()!).detalle).toMatch(/demorando/);
    await vi.advanceTimersByTimeAsync(60_000);
    for (const m of [sinRevisar, sinEmpezar]) expect(m.ultimo()).toMatchObject({ fase: "detenida", fallo: { motivo: "conexion" } });
  });

  it("si la cámara no devuelve la foto, la abre otra vez y repite solo esa", async () => {
    const reabrir = vi.fn(() => Promise.resolve());
    const pedidos: PasoVida[] = [];
    let tomas = 0;
    const m = montar(
      (_, paso) => (pedidos.push(paso), Promise.resolve(con(pedidos.length))),
      () => (++tomas === 3 ? new Promise(() => undefined) : Promise.resolve("foto")),
      { reabrir },
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reabrir).toHaveBeenCalledTimes(1);
    expect(pedidos).toEqual(PASOS);
    expect(m.ultimo()?.fase).toBe("lista");
  });

  it("si la cámara no vuelve, para con un botón; al intentar otra vez sigue en la misma foto", async () => {
    const memoria: MemoriaVida = { prueba: null, sinCamara: false };
    const empezar = vi.fn(() => Promise.resolve(con(0)));
    let sirve = false;
    const reabrir = vi.fn(() => Promise.resolve());
    const pedidos: PasoVida[] = [];
    const darPaso = (_: string, paso: PasoVida) => (pedidos.push(paso), Promise.resolve(con(pedidos.length)));
    const tomar = () => (pedidos.length === 2 && !sirve ? new Promise<string>(() => undefined) : Promise.resolve("foto"));
    const uno = montar(darPaso, tomar, { memoria, empezar, reabrir });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(uno.ultimo()).toMatchObject({ fase: "detenida", hechos: 2, total: 4 });
    uno.parar();
    sirve = true;
    const dos = montar(darPaso, tomar, { memoria, empezar, reabrir });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(dos.ultimo()?.fase).toBe("lista");
    expect(empezar).toHaveBeenCalledTimes(1);
    expect(pedidos).toEqual(PASOS);
  });

  it("al cerrar la cámara no sigue tomando fotos", async () => {
    const tomar = vi.fn(() => Promise.resolve("foto"));
    const m = montar(() => Promise.resolve(con(1)), tomar);
    m.parar();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tomar).not.toHaveBeenCalled();
  });

  it("separa el título de lo que hay que hacer", () => {
    expect(falloDelServidor("La foto quedó borrosa. Repite la foto.", { motivo: "borrosa", titulo: "La foto quedó borrosa", lado: "respaldo" })).toEqual({ motivo: "borrosa", titulo: "La foto quedó borrosa", texto: "Repite la foto.", lado: "respaldo" });
    expect(falloDelServidor("Se acabó el tiempo. Empieza de nuevo.", { reinicia: true })).toEqual({ motivo: "otro", titulo: "Se acabó el tiempo", texto: "Empieza de nuevo.", reinicia: true });
  });
});
