import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorDatos } from '../repositorio';
import { sesionReproductor } from '../transparencia';
import { Esperas, esperaReintento, esperaRepartida, leTocaAvisar, pausaDelPulso } from './reparto';

describe('a quién le toca avisar', () => {
  it('con poca gente, a todos', () => {
    expect(Array.from({ length: 200 }, sesionReproductor).every((s) => leTocaAvisar(s) && leTocaAvisar(s, 1))).toBe(true);
  });

  it('a 1 de cada N, y siempre a los mismos: con N más grande quedan una parte de los que ya avisaban', () => {
    const todos = Array.from({ length: 20_000 }, sesionReproductor);
    const [con5, con40] = [5, 40].map((n) => todos.filter((s) => leTocaAvisar(s, n)));
    expect(Math.abs(con5!.length - 4_000)).toBeLessThan(400);
    expect(Math.abs(con40!.length - 500)).toBeLessThan(150);
    expect(con40!.every((s) => con5!.includes(s))).toBe(true);
  });

  it('lee el código igual que el servidor', () => {
    expect(leTocaAvisar('00000000-0000-4000-8000-000000000005', 42)).toBe(true);
    expect(leTocaAvisar('7fffffff-0000-4000-8000-000000000000', 2)).toBe(true);
    expect(leTocaAvisar('80000000-0000-4000-8000-000000000000', 2)).toBe(false);
  });
});

it('las esperas son 0 con poca gente y crecen con ella', () => {
  expect([esperaRepartida(), esperaRepartida(1, 'pagina', () => 1)]).toEqual([0, 0]);
  expect([esperaRepartida(4, 'toque', () => 0.5), esperaRepartida(42, 'pagina', () => 1)]).toEqual([3_000, 420_000]);
  expect([0, 1, 2, 3, 40].map((n) => esperaReintento(n, () => 0))).toEqual([2_800, 5_600, 11_200, 17_500, 17_500]);
  expect([0, 40].map((n) => esperaReintento(n, () => 1))).toEqual([4_800, 30_000]);
  expect([pausaDelPulso(), pausaDelPulso(2_000, 1)]).toEqual([2_000, 2_000]);
  expect([pausaDelPulso(5_000, 0), pausaDelPulso(5_000, 1)]).toEqual([4_250, 5_750]);
});

describe('repartir lo que se manda', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const llena = () => new ErrorDatos('demasiadas_consultas', 'Hay mucha gente.');

  it('con poca gente sale de una vez; con mucha, cuando le toca', async () => {
    const esperas = new Esperas();
    const tarea = vi.fn(async () => 7);
    expect(await esperas.repartir(tarea)).toBe(7);
    const luego = esperas.repartir(tarea, 40, 'toque', () => 0.5);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(tarea).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await luego).toBe(7);
  });

  it('si no hay lugar insiste cada vez más espaciado; otro error sale de una vez', async () => {
    const esperas = new Esperas();
    const tarea = vi.fn().mockRejectedValueOnce(llena()).mockRejectedValueOnce(llena()).mockResolvedValue(1);
    const r = esperas.repartir(tarea, 1, 'toque', () => 0.5);
    await vi.advanceTimersByTimeAsync(4_100);
    expect(tarea).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(8_100);
    expect(await r).toBe(1);
    await expect(esperas.repartir(async () => Promise.reject(new ErrorDatos('sin_conexion', 'x')))).rejects.toMatchObject({ codigo: 'sin_conexion' });
  });

  it('insiste cinco veces y se rinde', async () => {
    const tarea = vi.fn(async () => Promise.reject(llena()));
    const r = expect(new Esperas().repartir(tarea, 1, 'toque', () => 0.5)).rejects.toMatchObject({ codigo: 'demasiadas_consultas' });
    await vi.advanceTimersByTimeAsync(120_000);
    await r;
    expect(tarea).toHaveBeenCalledTimes(5);
  });

  it('al irse de la pantalla, lo que faltaba sale de una vez y no insiste', async () => {
    const esperas = new Esperas();
    const tarea = vi.fn(async () => Promise.reject(llena()));
    const r = expect(esperas.repartir(tarea, 40, 'toque', () => 1)).rejects.toBeInstanceOf(ErrorDatos);
    esperas.cortar();
    await r;
    expect(tarea).toHaveBeenCalledTimes(1);
  });
});
