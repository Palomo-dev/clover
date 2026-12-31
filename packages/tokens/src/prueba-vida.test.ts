import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { avisoVida, FALLO_CONEXION, falloDelServidor, hacerPruebaVida, type EstadoVida, type FalloFoto, type PasoVida, type PruebaVida } from "./prueba-vida";

const PASOS: PasoVida[] = ["frente", "derecha", "cerca", "izquierda"];
const con = (hechos: number): PruebaVida => ({ id: "p1", pasos: PASOS, hechos, siguiente: PASOS[hechos] ?? null, selfie: hechos === 4 ? "ARC-1" : null });
const girar: FalloFoto = { motivo: "falta_girar", titulo: "Gira un poco más", texto: "Despacio." };

function montar(darPaso: (id: string, paso: PasoVida, foto: string) => Promise<PruebaVida>, tomar: () => Promise<string | null> = () => Promise.resolve("foto")) {
  const estados: EstadoVida[] = [];
  const aciertos = vi.fn();
  const parar = hacerPruebaVida({ empezar: () => Promise.resolve(con(0)), darPaso, tomar, falloDe: (e) => e as FalloFoto, alCambiar: (e) => estados.push(e), alAcertar: aciertos });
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
    expect(dice()).toMatchObject({ titulo: "Pon tu cara en el marco", avance: "Foto 1 de 4", cuenta: 0 });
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
    expect(terco.ultimo()).toEqual({ fase: "detenida", fallo: girar });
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
