import { describe, expect, it, vi } from 'vitest';
import type { ElementoDescubrir, PaginaDescubrir } from '../repositorio';
import { crearCarrete, crearMirada, parteDelPremio, premioEnSegundo } from './carrete';

const uno = (id: string) => ({ video: { id } }) as unknown as ElementoDescubrir;
const pagina = (ids: string[], cursor?: string): PaginaDescubrir => ({ items: ids.map(uno), ...(cursor ? { cursor } : {}) });
const ids = (c: { estado(): { items: ElementoDescubrir[] } }) => c.estado().items.map((x) => x.video.id);
const numeros = (de: number, a: number) => Array.from({ length: a - de }, (_, i) => `v${de + i}`);

describe('cargar más', () => {
  it('pide la otra página cuando faltan cinco, una sola vez y sin repetir videos', async () => {
    const pedir = vi.fn(async (c?: string) => (c ? pagina(['v9', ...numeros(10, 15)]) : pagina(numeros(0, 10), 'dos')));
    const c = crearCarrete(pedir, () => undefined);
    await c.abrir();
    c.vaEn(3);
    expect(pedir).toHaveBeenCalledTimes(1);
    c.vaEn(4);
    c.vaEn(5);
    await vi.waitFor(() => expect(c.estado().cargando).toBe(false));
    expect(pedir.mock.calls).toEqual([[undefined], ['dos']]);
    expect(ids(c)).toEqual(numeros(0, 15));
    expect(c.estado().hayMas).toBe(false);
    c.vaEn(14);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('si falla, lo que había sigue y solo vuelve a pedir cuando la persona reintenta', async () => {
    let falla = true;
    const pedir = vi.fn(async (c?: string) => {
      if (c && falla) throw new Error('sin red');
      return c ? pagina(['v3']) : pagina(['v1', 'v2'], 'dos');
    });
    const c = crearCarrete(pedir, () => undefined);
    await c.abrir();
    c.vaEn(0);
    await vi.waitFor(() => expect(c.estado().error).toBeInstanceOf(Error));
    c.vaEn(1);
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(ids(c)).toEqual(['v1', 'v2']);
    falla = false;
    await c.reintentar();
    expect(ids(c)).toEqual(['v1', 'v2', 'v3']);
    expect(c.estado().error).toBeNull();
  });

  it('una página que solo trae repetidos no lo deja quieto, y tampoco lo pone a pedir sin fin', async () => {
    const pedir = vi.fn(async (c?: string) => pagina(['v1'], `${c ?? ''}x`));
    const c = crearCarrete(pedir, () => undefined);
    await c.abrir();
    c.vaEn(0);
    await vi.waitFor(() => expect(c.estado().cargando).toBe(false));
    expect(pedir).toHaveBeenCalledTimes(4);
  });

  it('al volver a empezar o cerrar, la respuesta de antes no se mezcla', async () => {
    const esperas: ((p: PaginaDescubrir) => void)[] = [];
    const avisos = vi.fn();
    const c = crearCarrete(() => new Promise((r) => esperas.push(r)), avisos);
    const primera = c.abrir();
    const segunda = c.abrir();
    esperas[1]?.(pagina(['nuevo']));
    await segunda;
    esperas[0]?.(pagina(['viejo']));
    await primera;
    expect(ids(c)).toEqual(['nuevo']);
    const tercera = c.abrir();
    c.cerrar();
    const antes = avisos.mock.calls.length;
    esperas[2]?.(pagina(['tarde']));
    await tercera;
    expect(avisos).toHaveBeenCalledTimes(antes);
  });
});

describe('contar lo visto', () => {
  function armar() {
    let ahora = 0;
    const registrar = vi.fn(async () => null as null | { categoria: string; nombre: string; texto: string });
    const proponer = vi.fn();
    return { m: crearMirada(registrar, proponer, () => ahora), registrar, proponer, pasan: (s: number) => (ahora += s * 1000) };
  }

  it('cuenta una vez, con el segundo más lejano aunque el video vuelva a empezar', () => {
    const { m, registrar, pasan } = armar();
    m.en('a');
    m.avanzo(12.7);
    m.avanzo(1);
    m.en('a');
    pasan(14);
    m.en('b');
    m.salir();
    expect(registrar.mock.calls).toEqual([['a', { segundos: 12, salida: 'otra' }]]);
  });

  it('lo que se saltó con la barra no cuenta como visto, y lo que repite tampoco suma dos veces', () => {
    const { m, registrar, pasan } = armar();
    m.en('a');
    m.avanzo(4);
    for (const s of [8, 15, 30]) m.mueve(s);
    // El reproductor alcanza a decir el segundo de antes.
    m.avanzo(4.2);
    for (const s of [30.2, 31, 32]) m.avanzo(s);
    m.mueve(0);
    m.avanzo(32.1);
    for (const s of [1, 2, 3, 4, 5, 6]) m.avanzo(s);
    pasan(14);
    m.en('b');
    m.salir();
    // De 0 a 6 y de 30 a 32.
    expect(registrar.mock.calls).toEqual([['a', { segundos: 8, salida: 'otra' }]]);
  });

  it('si saltó a un premio del combo, cuenta desde ahí y solo para ese', () => {
    const { m, registrar, pasan } = armar();
    m.en('a');
    m.avanzo(14);
    m.salto('p1');
    m.avanzo(3);
    m.avanzo(6.5);
    pasan(9);
    m.en('b');
    m.avanzo(4);
    pasan(5);
    m.salir();
    expect(registrar.mock.calls).toEqual([
      ['a', { segundos: 6, salida: 'otra', premioId: 'p1' }],
      ['b', { segundos: 4, salida: 'otra' }],
    ]);
  });

  it('sabe qué premio del combo se ve en cada segundo, y cuál no se sabe', () => {
    const video = { premios: [{ premioId: 'p0', desde: 0, hasta: 12 }, { premioId: 'p2', desde: 10, hasta: 20 }] };
    const premios = ['p0', 'p1', 'p2'].map((id, i) => ({ id, orden: i + 1, nombre: id, valor: 1 }));
    expect([0, 9.9, 10, 19.5, 20].map((s) => premioEnSegundo(video, premios, s))).toEqual([0, 0, 2, 2, -1]);
    expect(premioEnSegundo({}, premios, 3)).toBe(-1);
    expect([parteDelPremio(video, 'p2')?.desde, parteDelPremio(video, 'p1')]).toEqual([10, undefined]);
  });

  it('pasarlo en menos de tres segundos es «deslizo»; salir de la pantalla o tenerlo en pausa, no', () => {
    const { m, registrar, pasan } = armar();
    m.en('a');
    m.avanzo(1.4);
    pasan(1.5);
    m.en('b');
    m.avanzo(1);
    pasan(1);
    m.salir();
    m.en('c');
    m.avanzo(1);
    pasan(20);
    m.en('d');
    expect(registrar.mock.calls).toEqual([
      ['a', { segundos: 1, salida: 'deslizo' }],
      ['b', { segundos: 1, salida: 'otra' }],
      ['c', { segundos: 1, salida: 'otra' }],
    ]);
  });

  it('si el video nunca se reprodujo no se inventa nada', () => {
    const { m, registrar } = armar();
    m.en('a');
    m.en('b');
    m.avanzo(Number.NaN);
    m.salir();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('muestra la propuesta que llega y calla si falla', async () => {
    const { m, registrar, proponer } = armar();
    const p = { categoria: 'motos', nombre: 'Motos', texto: 'Has visto varias motos, ¿quieres ver más?' };
    registrar.mockResolvedValueOnce(p).mockRejectedValueOnce(new Error('sin red'));
    m.en('a');
    m.avanzo(9);
    m.en('b');
    m.avanzo(9);
    m.salir();
    await vi.waitFor(() => expect(proponer).toHaveBeenCalledWith(p));
    expect(proponer).toHaveBeenCalledTimes(1);
  });
});
