import { describe, expect, it, vi } from 'vitest';
import { conInvitado } from '../logica/invitado';
import type * as C from './contrato';
import { crearRepositorioApi } from './index';

const rifa: C.RifaHallada = {
  codigo: 'RF-00142', nombre: 'Lavadora 20 kg', categoria: 'Electrodomésticos', grupo: 'electrodomesticos', es_combo: false, portada_url: '/rifas/RF-00142/portada',
  rifador: { id: 'US-100', nombre: 'Electro Hogar Cali S.A.S.', verificado: true } as C.RifaHallada['rifador'],
  precio: 45000, moneda: 'COP', fecha_sorteo: '2027-01-08T22:30:00-05:00', loteria: 'Lotería de Bogotá', lugar: 'Todo el país', puede_comprar_aqui: true, estado: 'en_venta', estado_texto: 'En venta',
};
const rifador: C.RifadorHallado = { codigo: 'US-100', nombre: 'Electro Hogar Cali S.A.S.', alias: null, ciudad: 'Cali', verificado: true, foto_url: '/perfiles/US-100/foto', rifas_en_venta: 1, lo_sigo: false };
const salida = (mas: Partial<C.BusquedaSalida> = {}): C.BusquedaSalida => ({
  palabras: ['lavadora'], corregido: 'lavadora',
  rifadores: { items: [rifador], total: 1, pagina: 1, por_pagina: 4, paginas: 1 },
  rifas: { items: [rifa], total: 9, pagina: 1, por_pagina: 4, paginas: 3 },
  parecidas: null, tu_lugar: { municipio: null, municipio_nombre: null, departamento: null, departamento_nombre: null, origen: 'desconocido' }, oculto: null, ...mas,
});
const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });

function montar(contestar: () => Promise<Response>) {
  const fetchFalso = vi.fn((_url: string, _init?: RequestInit) => contestar());
  let token: string | null = null;
  const repo = crearRepositorioApi({ baseUrl: 'http://api.test', fetch: fetchFalso as unknown as typeof fetch, token: () => token });
  return { repo, fetchFalso, entrar: (t: string | null) => (token = t) };
}

describe('GET /buscar', () => {
  it('manda lo escrito y arma lo que pintan las pantallas', async () => {
    const { repo, fetchFalso } = montar(() => Promise.resolve(json(salida())));
    const h = await repo.buscar('labadora', { porPagina: 4, municipio: '76001' });
    const url = new URL(fetchFalso.mock.calls[0]?.[0] ?? '');
    expect(url.pathname).toBe('/buscar');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'labadora', municipio: '76001', pagina: '1', por_pagina: '4' });
    expect(h.corregido).toBe('lavadora');
    expect(h.rifas).toMatchObject({ total: 9, siguiente: 2, items: [{ id: 'RF-00142', precioBoleto: 45000, categoria: 'Electrodomésticos', portada: 'http://api.test/rifas/RF-00142/portada' }] });
    expect(h.rifas.items[0]).not.toHaveProperty('moneda');
    expect(h.rifadores.items[0]).toEqual({ id: 'US-100', nombre: 'Electro Hogar Cali S.A.S.', iniciales: 'EH', ciudad: 'Cali', verificado: true, foto: 'http://api.test/perfiles/US-100/foto', rifasEnVenta: 1, loSigo: false });
    expect(h.rifadores.siguiente).toBeUndefined();
  });

  it('volver a una letra de antes no la vuelve a pedir', async () => {
    const { repo, fetchFalso } = montar(() => Promise.resolve(json(salida())));
    const senal = new AbortController().signal;
    await repo.buscar('lava', { senal });
    await repo.buscar('lava', { senal });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it('cancelarla corta la petición', async () => {
    const corte = new AbortController();
    const { repo, fetchFalso } = montar(() => new Promise((_, no) => corte.signal.addEventListener('abort', () => no(new Error('cortada')))));
    const p = repo.buscar('lava', { senal: corte.signal });
    corte.abort();
    await expect(p).rejects.toMatchObject({ codigo: 'sin_conexion' });
    expect(fetchFalso.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it('sin conexión queda lo último que cargó; en pausa o con otra cuenta, nada', async () => {
    let cuerpo = salida();
    const { repo, entrar } = montar(() => Promise.resolve(json(cuerpo)));
    await repo.buscar('lavadora');
    expect(repo.buscarEnLoCargado('cali').rifas.items.map((r) => r.id)).toEqual(['RF-00142']);
    entrar('otra');
    expect(repo.buscarEnLoCargado('cali').rifas.total).toBe(0);
    await repo.buscar('lavadora');
    expect(repo.buscarEnLoCargado('cali').rifas.total).toBe(1);
    const vacia = { items: [], total: 0, pagina: 1, por_pagina: 4, paginas: 0 };
    cuerpo = salida({ oculto: { motivo: 'pausa' } as C.BusquedaSalida['oculto'], rifas: vacia, rifadores: vacia });
    await repo.buscar('nevera');
    expect(repo.buscarEnLoCargado('cali').rifas.total).toBe(0);
  });

  it('sin cuenta, a quien sigue en este equipo sale como seguido', async () => {
    const { repo } = montar(() => Promise.resolve(json(salida())));
    const con = conInvitado(repo, { leer: () => '{"siguiendo":["US-100"]}', guardar: () => undefined });
    expect((await con.buscar('lava')).rifadores.items[0]?.loSigo).toBe(true);
  });
});
