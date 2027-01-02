import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contadorDeToques, destinoDelSalto, DOBLE_TOQUE_MS, etiquetaVelocidad, fraccionEnBarra, SEGUIR_SALTANDO_MS, siguienteVelocidad, textoVelocidad } from './reproductor';

describe('los toques del video', () => {
  it('cada cambio de velocidad pasa a 1,5×, a 2× y vuelve a normal', () => {
    expect(siguienteVelocidad(1)).toBe(1.5);
    expect(siguienteVelocidad(1.5)).toBe(2);
    expect(siguienteVelocidad(2)).toBe(1);
    expect(textoVelocidad(1.5)).toBe('1,5×');
    expect(etiquetaVelocidad(1)).toBe('Velocidad normal. Cambiar a 1,5×');
    expect(etiquetaVelocidad(1.5)).toBe('Velocidad 1,5×. Cambiar a 2×');
    expect(etiquetaVelocidad(2)).toBe('Velocidad 2×. Volver a velocidad normal');
  });

  it('el dedo en la barra dice por dónde va, sin salirse', () => {
    expect(fraccionEnBarra(195, 390, 20)).toBe(0.5);
    expect(fraccionEnBarra(5, 390, 20)).toBe(0);
    expect(fraccionEnBarra(389, 390, 20)).toBe(1);
    expect(fraccionEnBarra(10, 0, 20)).toBe(0);
  });

  it('atrás no pasa del comienzo y adelante no llega al final', () => {
    expect(destinoDelSalto({ suma: -5 }, 16, 38)).toBe(11);
    expect(destinoDelSalto({ suma: -5 }, 3, 38)).toBe(0);
    expect(destinoDelSalto({ fraccion: 0.5 }, 0, 38)).toBe(19);
    expect(destinoDelSalto({ fraccion: 1 }, 0, 38)).toBeCloseTo(37.9);
    expect(destinoDelSalto({ segundo: 12 }, 0, 38)).toBe(12);
  });
});

describe('un toque, dos toques o más', () => {
  const pausar = vi.fn();
  const saltar = vi.fn();
  let toques: ReturnType<typeof contadorDeToques>;
  beforeEach(() => {
    vi.useFakeTimers();
    pausar.mockClear();
    saltar.mockClear();
    toques = contadorDeToques({ pausar, saltar });
  });
  afterEach(() => vi.useRealTimers());

  it('en el centro pausa al instante, cada vez', () => {
    toques.tocar('centro');
    expect(pausar).toHaveBeenCalledTimes(1);
    toques.tocar('centro');
    expect(pausar).toHaveBeenCalledTimes(2);
    vi.runAllTimers();
    expect(pausar).toHaveBeenCalledTimes(2);
    expect(saltar).not.toHaveBeenCalled();
  });

  it.each(['izquierda', 'derecha'] as const)('un solo toque en la %s pausa cuando ya no puede venir el segundo', (zona) => {
    toques.tocar(zona);
    vi.advanceTimersByTime(DOBLE_TOQUE_MS - 1);
    expect(pausar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(pausar).toHaveBeenCalledTimes(1);
    expect(saltar).not.toHaveBeenCalled();
  });

  it.each([
    ['izquierda', -5],
    ['derecha', 5],
  ] as const)('dos toques en la %s saltan, y cada uno que sigue suma otros cinco', (zona, suma) => {
    toques.tocar(zona);
    vi.advanceTimersByTime(200);
    toques.tocar(zona);
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS - 1);
    toques.tocar(zona);
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS - 1);
    toques.tocar(zona);
    expect(saltar.mock.calls).toEqual([[suma, 5], [suma, 10], [suma, 15]]);
    vi.runAllTimers();
    expect(pausar).not.toHaveBeenCalled();
  });

  it('pasada la seguidilla, un toque vuelve a ser una pausa', () => {
    toques.tocar('derecha');
    toques.tocar('derecha');
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS);
    toques.tocar('derecha');
    vi.advanceTimersByTime(DOBLE_TOQUE_MS);
    expect(saltar).toHaveBeenCalledTimes(1);
    expect(pausar).toHaveBeenCalledTimes(1);
  });

  it('tocar otra zona cumple el que esperaba y cuenta aparte', () => {
    toques.tocar('izquierda');
    toques.tocar('derecha');
    expect(pausar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DOBLE_TOQUE_MS);
    expect(pausar).toHaveBeenCalledTimes(2);
    expect(saltar).not.toHaveBeenCalled();
    toques.tocar('izquierda');
    toques.tocar('centro');
    expect(pausar).toHaveBeenCalledTimes(4);
  });

  it('después de saltar, tocar el otro lado no pausa por lo que ya saltó', () => {
    toques.tocar('izquierda');
    toques.tocar('izquierda');
    toques.tocar('derecha');
    expect(pausar).not.toHaveBeenCalled();
    toques.tocar('derecha');
    expect(saltar.mock.calls).toEqual([[-5, 5], [5, 5]]);
  });

  it('si venía saltando y cambia el video, los toques de costado que sobran no cuentan y cada uno renueva el plazo', () => {
    toques.tocar('derecha');
    toques.tocar('derecha');
    toques.cambiarVideo();
    saltar.mockClear();
    for (const zona of ['derecha', 'derecha', 'izquierda'] as const) {
      vi.advanceTimersByTime(SEGUIR_SALTANDO_MS - 1);
      toques.tocar(zona);
    }
    expect(pausar).not.toHaveBeenCalled();
    expect(saltar).not.toHaveBeenCalled();
    // El centro pausa siempre.
    toques.tocar('centro');
    expect(pausar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS);
    toques.tocar('derecha');
    vi.advanceTimersByTime(DOBLE_TOQUE_MS);
    expect(pausar).toHaveBeenCalledTimes(2);
  });

  it('si no venía saltando, al cambiar el video solo se cancela el pendiente', () => {
    toques.tocar('derecha');
    toques.cambiarVideo();
    vi.advanceTimersByTime(DOBLE_TOQUE_MS);
    expect(pausar).not.toHaveBeenCalled();
    toques.cambiarVideo();
    toques.tocar('derecha');
    toques.tocar('derecha');
    expect(saltar.mock.calls).toEqual([[5, 5]]);
  });

  it('un toque que esperaba hace lo más reciente que le dijeron', () => {
    const nueva = vi.fn();
    toques.tocar('izquierda');
    toques.usar({ pausar: nueva, saltar });
    vi.runAllTimers();
    expect(nueva).toHaveBeenCalledTimes(1);
    expect(pausar).not.toHaveBeenCalled();
  });

  it('cancelado, el pendiente no pausa', () => {
    toques.tocar('izquierda');
    toques.cancelar();
    vi.runAllTimers();
    expect(pausar).not.toHaveBeenCalled();
    toques.tocar('izquierda');
    expect(saltar).not.toHaveBeenCalled();
  });

  it('con el dedo abajo otra vez, espera a saber si es otro toque o si mantiene', () => {
    toques.tocar('derecha');
    vi.advanceTimersByTime(DOBLE_TOQUE_MS - 30);
    toques.bajar();
    vi.advanceTimersByTime(100);
    toques.tocar('derecha');
    expect(saltar.mock.calls).toEqual([[5, 5]]);
    expect(pausar).not.toHaveBeenCalled();
    // Si ese toque nunca se completa, el que esperaba se cumple igual.
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS);
    toques.tocar('derecha');
    toques.bajar();
    vi.advanceTimersByTime(SEGUIR_SALTANDO_MS);
    expect(pausar).toHaveBeenCalledTimes(1);
  });
});
