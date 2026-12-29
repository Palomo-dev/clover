import { afterEach, describe, expect, it, vi } from 'vitest';
import { alEsconderse, aLoSumo, cadaTanto, crearMemoria, guardaDeSesion, marcaDeSesion } from './red';

describe('memoria corta', () => {
  const armar = () => {
    let ahora = 0;
    const pedidas: string[] = [];
    const memoria = crearMemoria([[/^\/rifas(\?|$)/, 1000]], { ahora: () => ahora, maximo: 2 });
    const leer = (ruta: string, quien = 'yo', valor = 'ok') => memoria.leer(ruta, quien, async () => (pedidas.push(ruta), valor), (v) => v !== 'error');
    return { memoria, pedidas, leer, pasar: (ms: number) => (ahora += ms) };
  };

  it('recuerda lo que tiene regla, el rato que diga', async () => {
    const { pedidas, leer, pasar } = armar();
    await leer('/rifas?p=1');
    await leer('/rifas?p=1');
    expect(pedidas).toHaveLength(1);
    pasar(1001);
    await leer('/rifas?p=1');
    expect(pedidas).toHaveLength(2);
    await leer('/reservas/1');
    await leer('/reservas/1');
    expect(pedidas).toHaveLength(4);
  });

  it('no mezcla personas, no guarda errores y no crece sin fin', async () => {
    const { pedidas, leer } = armar();
    await leer('/rifas');
    await leer('/rifas', 'otra');
    expect(pedidas).toHaveLength(2);
    await leer('/rifas?p=9', 'yo', 'error');
    await leer('/rifas?p=9', 'yo', 'error');
    expect(pedidas).toHaveLength(4);
    await leer('/rifas?p=2'); // solo caben dos: sale la más vieja
    await leer('/rifas');
    expect(pedidas).toHaveLength(6);
  });

  it('un cambio borra todo, también lo que venía en camino', async () => {
    const { memoria, pedidas, leer } = armar();
    const enCamino = leer('/rifas');
    memoria.olvidar();
    await enCamino;
    await leer('/rifas');
    expect(pedidas).toHaveLength(2);
    memoria.olvidar();
    await leer('/rifas');
    expect(pedidas).toHaveLength(3);
  });
});

describe('cada tanto', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('se queda quieto con la pestaña escondida y al volver repite de una', () => {
    vi.useFakeTimers();
    const oyentes = new Set<() => void>();
    const pagina = { visibilityState: 'visible', addEventListener: (_: string, f: () => void) => oyentes.add(f), removeEventListener: (_: string, f: () => void) => oyentes.delete(f) };
    vi.stubGlobal('document', pagina);
    const poner = (v: string) => {
      pagina.visibilityState = v;
      oyentes.forEach((f) => f());
    };
    const f = vi.fn();
    const avisos: boolean[] = [];
    const dejar = alEsconderse((o) => avisos.push(o));
    const parar = cadaTanto(f, 5000);
    vi.advanceTimersByTime(10_000);
    expect(f).toHaveBeenCalledTimes(2);
    poner('hidden');
    vi.advanceTimersByTime(60_000);
    expect(f).toHaveBeenCalledTimes(2);
    poner('visible');
    expect(f).toHaveBeenCalledTimes(3);
    poner('hidden');
    poner('visible'); // un parpadeo no cuenta
    expect(f).toHaveBeenCalledTimes(3);
    expect(avisos).toEqual([true, false, true, false]);
    parar();
    dejar();
    vi.advanceTimersByTime(60_000);
    expect(f).toHaveBeenCalledTimes(3);
    expect(oyentes.size).toBe(0);
  });

  it('con muchos avisos seguidos hace el primero de una y el último al rato', () => {
    vi.useFakeTimers();
    const f = vi.fn();
    const { pedir, parar } = aLoSumo(f, 2000);
    for (let i = 0; i < 20; i++) pedir();
    expect(f).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(f).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(20_000);
    expect(f).toHaveBeenCalledTimes(2);
    pedir();
    pedir();
    parar();
    vi.advanceTimersByTime(20_000);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('en el celular no hay pestaña: repite normal', () => {
    vi.useFakeTimers();
    vi.stubGlobal('document', undefined);
    const f = vi.fn();
    const parar = cadaTanto(f, 1000);
    vi.advanceTimersByTime(3000);
    parar();
    expect(f).toHaveBeenCalledTimes(3);
  });
});

describe('la marca de que hay sesión', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('se guarda y se borra, y la llave de antes no se queda en el navegador', () => {
    const hay = new Map<string, string>([['s', 'llave-de-verdad']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => hay.get(k) ?? null, setItem: (k: string, v: string) => void hay.set(k, v), removeItem: (k: string) => void hay.delete(k) });
    const g = guardaDeSesion('s');
    expect(g.leer()).toBeNull();
    expect(hay.size).toBe(0);
    const marca = marcaDeSesion();
    g.guardar(marca);
    expect(g.leer()).toBe(marca);
    expect(marcaDeSesion()).not.toBe(marca);
    g.guardar(null);
    expect(g.leer()).toBeNull();
  });

  it('en el servidor y en un navegador sin almacenamiento no falla', () => {
    vi.stubGlobal('localStorage', undefined);
    const g = guardaDeSesion('s');
    g.guardar('cookie-1');
    expect(g.leer()).toBeNull();
  });
});
