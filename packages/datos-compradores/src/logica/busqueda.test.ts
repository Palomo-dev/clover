import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '../ejemplo/repositorio';
import { ErrorDatos } from '../repositorio';
import {
  buscarEn,
  conReciente,
  crearBusqueda,
  crearCargado,
  detalleDeRifa,
  detalleDeRifador,
  leerRecientes,
  NADA_HALLADO,
  resaltar,
  sePuedeBuscar,
  sinReciente,
  type EstadoBusqueda,
  type Hallazgo,
  type OpcionesBuscar,
  type RifadorHallado,
  type RifaHallada,
} from './busqueda';

const rifa = (id: string, nombre: string, mas: Partial<RifaHallada> = {}): RifaHallada => ({
  id,
  nombre,
  categoria: 'Electrodomésticos',
  rifadorId: 'US-1',
  rifadorNombre: 'Electro Hogar Cali S.A.S.',
  rifadorVerificado: true,
  precioBoleto: 45000,
  fechaSorteo: '2027-01-08T22:30:00-05:00',
  loteria: 'Lotería de Boyacá',
  estado: 'en_venta',
  estadoTexto: 'En venta',
  ...mas,
});
const quien: RifadorHallado = { id: 'US-1', nombre: 'Electro Hogar Cali S.A.S.', iniciales: 'EH', alias: 'electrohogar', ciudad: 'Cali', verificado: true, rifasEnVenta: 2, loSigo: false };
const marcado = (t: string, p: string[]) => resaltar(t, p).filter((x) => x.marcado).map((x) => x.texto);

describe('resaltar', () => {
  it('marca sin tildes y conserva el texto tal cual', () => {
    expect(marcado('Lotería de Boyacá', ['boyaca'])).toEqual(['Boyacá']);
    expect(resaltar('Electro Hogar', ['electro'])).toEqual([{ texto: 'Electro', marcado: true }, { texto: ' Hogar', marcado: false }]);
    expect(resaltar('Año Ñandú', ['nandu']).map((x) => x.texto).join('')).toBe('Año Ñandú');
  });
  it('solo desde el comienzo de una palabra', () => {
    expect(marcado('Motos Promoto', ['moto'])).toEqual(['Moto']);
    expect(marcado('iPhone', [])).toEqual([]);
  });
});

it('dice la lotería solo si fue lo que se buscó', () => {
  const ahora = new Date('2026-12-30T22:30:00-05:00');
  expect(detalleDeRifa(rifa('RF-1', 'Nevera'), ['boyaca'], ahora)).toBe('Lotería de Boyacá');
  expect(detalleDeRifa(rifa('RF-1', 'Nevera'), ['nevera'], ahora)).toBe('Sortea en 9 días');
  expect(detalleDeRifa(rifa('RF-1', 'Nevera', { estado: 'cerrada', estadoTexto: 'Sorteada' }), ['nevera'], ahora)).toBe('Sorteada');
  expect(detalleDeRifador(quien)).toBe('@electrohogar · Cali');
  expect(detalleDeRifador({ ...quien, alias: undefined } as RifadorHallado)).toBe('Cali');
});

it('sabe cuándo hay algo que buscar', () => {
  expect([' ', 'a', '?', 'tv', 'rf 142', 'RF-00142'].map(sePuedeBuscar)).toEqual([false, false, false, true, true, true]);
});

it('busca en lo que ya cargó por premio, rifador, ciudad, alias, lotería y código', () => {
  const rifas = [rifa('RF-00142', 'Lavadora 20 kg'), rifa('RF-00143', 'Moto', { rifadorId: 'US-2', rifadorNombre: 'Motos del Valle', loteria: 'Lotería de Medellín', categoria: 'Motos' })];
  const ids = (q: string) => buscarEn(q, rifas, [quien]).rifas.items.map((r) => r.id);
  expect(ids('cali lavadora')).toEqual(['RF-00142']);
  expect(ids('electrohogar')).toEqual(['RF-00142']);
  expect(ids('MEDELLIN')).toEqual(['RF-00143']);
  expect(ids('rf 143')).toEqual(['RF-00143']);
  expect(ids('')).toEqual([]);
  const cargado = crearCargado(1);
  cargado.rifas(rifas);
  expect(cargado.buscar('moto').rifas.total).toBe(1);
  expect(cargado.buscar('lavadora').rifas.total).toBe(0);
  cargado.olvidar();
  expect(cargado.buscar('moto').rifas.total).toBe(0);
});

describe('lo que buscaste', () => {
  it('va primero lo último, sin repetir y hasta seis', () => {
    let lista: string[] = [];
    for (const q of ['lavadora', 'iphone', ' Lavadora ', 'a', '1a', '2a', '3a', '4a', '5a']) lista = conReciente(lista, q);
    expect(lista).toEqual(['5a', '4a', '3a', '2a', '1a', 'Lavadora']);
    expect(sinReciente(lista, '3a')).not.toContain('3a');
  });
  it('con el texto dañado empieza vacío', () => {
    expect([null, '{', '{"a":1}', '["x",3]'].map(leerRecientes)).toEqual([[], [], [], ['x']]);
  });
});

describe('mientras se escribe', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const hallazgo = (nombre: string): Hallazgo => ({ ...NADA_HALLADO, palabras: [nombre], rifas: { items: [rifa('RF-1', nombre)], total: 1 }, rifadores: { items: [quien], total: 1 } });
  function montar(buscar: (q: string, o?: OpcionesBuscar) => Promise<Hallazgo>) {
    const pasos: EstadoBusqueda[] = [];
    const pedidas = vi.fn(buscar);
    const b = crearBusqueda({ buscar: pedidas, buscarEnLoCargado: (q) => hallazgo(`${q} guardada`) }, () => pasos.push(b.estado()), { municipio: () => '76001' });
    return { b, pasos, pedidas };
  }

  it('espera entre letras y pide una sola vez', async () => {
    const { b, pasos, pedidas } = montar((q) => Promise.resolve(hallazgo(q)));
    for (const t of ['l', 'la', 'lav', 'lava']) b.escribir(t);
    expect(pedidas).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    expect(pedidas).toHaveBeenCalledTimes(1);
    expect(pedidas.mock.calls[0]?.[0]).toBe('lava');
    expect(pedidas.mock.calls[0]?.[1]).toMatchObject({ porPagina: 4, municipio: '76001', exacto: false });
    expect(pasos.at(-1)).toMatchObject({ paso: 'listo', q: 'lava' });
    b.escribir('lava ');
    await vi.advanceTimersByTimeAsync(300);
    expect(pedidas).toHaveBeenCalledTimes(1);
  });

  it('cancela la anterior y no pinta una respuesta vieja', async () => {
    const soltar: ((h: Hallazgo) => void)[] = [];
    const { b, pasos, pedidas } = montar(() => new Promise((r) => soltar.push(r)));
    b.elegir('moto');
    b.elegir('nevera');
    expect(pedidas.mock.calls[0]?.[1]?.senal?.aborted).toBe(true);
    expect(pedidas.mock.calls[1]?.[1]?.senal?.aborted).toBe(false);
    soltar[1]?.(hallazgo('nevera'));
    soltar[0]?.(hallazgo('moto'));
    await vi.advanceTimersByTimeAsync(0);
    expect(pasos.at(-1)).toMatchObject({ paso: 'listo', q: 'nevera' });
  });

  it('deja en pantalla lo que se veía mientras llega lo nuevo, y al borrar vuelve al comienzo', async () => {
    const { b } = montar((q) => Promise.resolve(hallazgo(q)));
    b.elegir('moto');
    await vi.advanceTimersByTimeAsync(0);
    b.escribir('motos');
    expect(b.estado()).toMatchObject({ paso: 'buscando', q: 'motos', antes: { palabras: ['moto'] } });
    b.escribir('');
    expect(b.estado()).toEqual({ paso: 'vacio' });
    await vi.advanceTimersByTimeAsync(500);
    expect(b.estado()).toEqual({ paso: 'vacio' });
  });

  it('sin conexión busca en lo último que cargó; con otra falla, se puede reintentar', async () => {
    let falla: ErrorDatos | null = new ErrorDatos('sin_conexion', 'Sin conexión.');
    const { b, pedidas } = montar((q) => (falla ? Promise.reject(falla) : Promise.resolve(hallazgo(q))));
    b.elegir('moto');
    await vi.advanceTimersByTimeAsync(0);
    expect(b.estado()).toMatchObject({ paso: 'sin_conexion', hallazgo: { palabras: ['moto guardada'] } });
    falla = new ErrorDatos('desconocido', 'x');
    b.reintentar();
    await vi.advanceTimersByTimeAsync(0);
    expect(b.estado()).toEqual({ paso: 'fallo', q: 'moto' });
    falla = null;
    b.tal();
    await vi.advanceTimersByTimeAsync(0);
    expect(b.estado()).toMatchObject({ paso: 'listo', exacto: true });
    expect(pedidas.mock.calls.at(-1)?.[1]).toMatchObject({ exacto: true });
  });

  it('seguir se ve de una, sin volver a buscar', async () => {
    const { b, pedidas } = montar((q) => Promise.resolve(hallazgo(q)));
    b.elegir('moto');
    await vi.advanceTimersByTimeAsync(0);
    b.siguiendo('US-1', true);
    expect(b.estado()).toMatchObject({ hallazgo: { rifadores: { items: [{ loSigo: true }] } } });
    expect(pedidas).toHaveBeenCalledTimes(1);
  });
});

it('los datos de ejemplo también buscan, con una letra mal y con parecidas', async () => {
  const repo = crearRepositorioEjemplo({ rifasNuevas: true });
  const bien = await repo.buscar('motos');
  expect(bien.rifas.total + bien.rifadores.total).toBeGreaterThan(0);
  const nada = await repo.buscar('xylofono');
  expect(nada.rifas.total).toBe(0);
  expect(nada.parecidas?.rifas.length).toBeGreaterThan(0);
  const [primera] = (await repo.rifas()).map((r) => r.nombre.split(' ')[0] ?? '').filter((p) => p.length > 5);
  if (primera) expect((await repo.buscar(`${primera.slice(0, -1)}x`)).corregido).toBeTruthy();
});
