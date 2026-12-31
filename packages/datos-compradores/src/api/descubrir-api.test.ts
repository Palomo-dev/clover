import { describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '../ejemplo';
import { conInvitado } from '../logica/invitado';
import { repoDePrueba } from './prueba-servidor';

const VIDEO = (codigo: string) => ({
  codigo,
  titulo: 'La MT-03',
  rifa: { codigo: 'RF-00142', nombre_premio: 'Moto', categoria: 'motos', categoria_grupo: 'motos' },
  rifador: { codigo: 'US-1', nombre_publico: 'Motos del Valle S.A.S.', verificado: true },
});
const almacen = (x: object) => ({ leer: () => JSON.stringify(x), guardar: () => undefined });

describe('Descubrir por páginas', () => {
  it('sin cuenta manda los intereses en todas las páginas y respeta el orden del servidor', async () => {
    const vistos: string[][] = [];
    const { repo } = repoDePrueba({}, {
      sinSesion: true,
      fetch: async (u) => {
        const url = new URL(String(u));
        vistos.push(url.searchParams.getAll('intereses'));
        const dos = url.searchParams.has('cursor');
        return new Response(JSON.stringify({ items: [VIDEO(dos ? 'VD-2' : 'VD-1')], hay_mas: !dos, siguiente_cursor: dos ? null : 'abc' }), { headers: { 'Content-Type': 'application/json' } });
      },
    });
    const invitado = conInvitado(repo, almacen({ intereses: ['Hogar', 'Viajes'], siguiendo: ['US-1'], guardadas: [] }));
    const una = await invitado.descubrirPagina();
    expect(una).toMatchObject({ cursor: 'abc', items: [{ video: { id: 'VD-1' }, siguiendo: true }] });
    const dos = await invitado.descubrirPagina({ cursor: una.cursor as string });
    expect(dos.cursor).toBeUndefined();
    expect(vistos).toEqual([['Hogar', 'Viajes'], ['Hogar', 'Viajes']]);
  });

  it('con cuenta no manda intereses', async () => {
    const { repo, llamadas } = repoDePrueba({ 'GET /descubrir': { cuerpo: { items: [], hay_mas: false, siguiente_cursor: null } } });
    await repo.descubrirPagina({ intereses: ['Hogar'] });
    expect(llamadas[0]?.consulta).toEqual({});
  });
});

describe('La ciudad que eligió', () => {
  it('va en todas las páginas, con cuenta y sin cuenta', async () => {
    const vacia = { 'GET /descubrir': { cuerpo: { items: [], hay_mas: false, siguiente_cursor: null } } };
    const { repo, llamadas } = repoDePrueba(vacia);
    await repo.descubrirPagina({ municipio: '76001' });
    await repo.descubrirPagina({ municipio: '76001', cursor: 'abc' });
    await repo.descubrir({ municipio: '76001' });
    const invitado = conInvitado(repo, almacen({ intereses: [], siguiendo: [], guardadas: [] }));
    await invitado.descubrirPagina({ municipio: '76001' });
    await invitado.descubrir({ municipio: '76001' });
    expect(llamadas.map((l) => l.consulta)).toEqual([{ municipio: '76001' }, { cursor: 'abc', municipio: '76001' }, { municipio: '76001' }, { municipio: '76001' }, { municipio: '76001' }]);
  });
});

describe('«Siguiendo»', () => {
  it('con cuenta el servidor da solo esos videos', async () => {
    const { repo, llamadas } = repoDePrueba({ 'GET /descubrir': { cuerpo: { items: [], hay_mas: false, siguiente_cursor: null } } });
    await repo.descubrirPagina({ pestana: 'siguiendo' });
    await repo.descubrirPagina({ pestana: 'para_ti' });
    expect(llamadas.map((l) => l.consulta)).toEqual([{ pestana: 'siguiendo' }, {}]);
  });

  it('sin cuenta se eligen los que sigue en su equipo, y si no sigue a nadie no se pide nada', async () => {
    const pedidos: string[] = [];
    const { repo } = repoDePrueba({}, {
      sinSesion: true,
      fetch: async (u) => {
        pedidos.push(new URL(String(u)).search);
        const otro = { ...VIDEO('VD-2'), rifador: { codigo: 'US-2', nombre_publico: 'Otro', verificado: true } };
        return new Response(JSON.stringify({ items: [VIDEO('VD-1'), otro], hay_mas: true, siguiente_cursor: 'abc' }), { headers: { 'Content-Type': 'application/json' } });
      },
    });
    const nadie = conInvitado(repo, almacen({ intereses: [], siguiendo: [], guardadas: [] }));
    expect(await nadie.descubrirPagina({ pestana: 'siguiendo' })).toEqual({ items: [] });
    expect(pedidos).toEqual([]);
    const uno = conInvitado(repo, almacen({ intereses: [], siguiendo: ['US-1'], guardadas: [] }));
    const p = await uno.descubrirPagina({ pestana: 'siguiendo' });
    expect(p.items.map((x) => x.video.id)).toEqual(['VD-1']);
    expect(p.cursor).toBe('abc');
    expect(pedidos.join()).not.toContain('pestana');
  });

  it('con los datos de ejemplo trae solo a quienes sigue', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    const todos = await repo.descubrir();
    const p = await repo.descubrirPagina({ pestana: 'siguiendo' });
    expect(p.items.map((x) => x.video.id)).toEqual(todos.filter((x) => x.siguiendo).map((x) => x.video.id));
  });
});

describe('lo que se cuenta', () => {
  const propuesta = { categoria: 'motos', nombre: 'Motos', texto: 'Has visto varias motos, ¿quieres ver más?' };
  const rutas = {
    'POST /videos/VD-1/vistas': { cuerpo: { codigo: 'VD-1', registrada: true, vistas: 3, propuesta } },
    'POST /videos/VD-1/compartidos': { cuerpo: { codigo: 'VD-1' } },
    'POST /cuenta/gustos/propuestas/motos': { cuerpo: { categoria: 'motos', respuesta: 'si', mensaje: 'Listo. Te mostraremos más motos.' } },
    'DELETE /cuenta/gustos/detalles/marca/yamaha': { cuerpo: { categorias: [], contenidos: [{ tipo: 'formato', codigo: 'otro', nombre: 'Otro' }, { tipo: 'raro' }] } },
  };

  it('manda los segundos enteros y devuelve la propuesta', async () => {
    const { repo, llamadas } = repoDePrueba(rutas);
    expect(await repo.registrarVista('VD-1', { segundos: 12.9, salida: 'otra' })).toEqual(propuesta);
    expect(llamadas[0]?.cuerpo).toEqual({ segundos: 12, salida: 'otra' });
    expect(await repo.responderPropuesta('motos', 'si')).toBe('Listo. Te mostraremos más motos.');
    expect((await repo.quitarDetalleGusto('marca', 'yamaha')).contenidos).toEqual([{ tipo: 'formato', codigo: 'otro', nombre: 'Otro' }]);
  });

  it('los que pasa rápido viajan juntos con el siguiente que mira, en orden; si no mira más, salen solos', async () => {
    vi.useFakeTimers();
    try {
      const { repo, llamadas } = repoDePrueba({ ...rutas, 'POST /videos/vistas': { cuerpo: { registradas: 3, propuesta } } });
      expect(await repo.registrarVista('VD-1', { segundos: 1, salida: 'deslizo' })).toBeNull();
      expect(await repo.registrarVista('VD-2', { segundos: 2.5, salida: 'deslizo' })).toBeNull();
      expect(llamadas).toEqual([]);
      expect(await repo.registrarVista('VD-3', { segundos: 9, salida: 'otra', premioId: 'p2' })).toEqual(propuesta);
      expect(llamadas.map((l) => [l.ruta, l.cuerpo])).toEqual([
        ['/videos/vistas', { vistas: [{ codigo: 'VD-1', segundos: 1, salida: 'deslizo' }, { codigo: 'VD-2', segundos: 2, salida: 'deslizo' }, { codigo: 'VD-3', segundos: 9, salida: 'otra', premio_id: 'p2' }] }],
      ]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(llamadas).toHaveLength(1);
      await repo.registrarVista('VD-1', { segundos: 1, salida: 'deslizo' });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(llamadas).toHaveLength(2);
      for (let i = 0; i < 10; i++) await repo.registrarVista(`VD-${i}`, { segundos: 1, salida: 'deslizo' });
      expect(llamadas).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sin cuenta la vista no sale del equipo; el compartido sí se cuenta', async () => {
    const { repo, llamadas } = repoDePrueba(rutas, { sinSesion: true });
    expect(await repo.registrarVista('VD-1', { segundos: 12, salida: 'otra' })).toBeNull();
    expect(llamadas).toEqual([]);
    await repo.registrarCompartido('VD-1');
    expect(llamadas.map((l) => l.ruta)).toEqual(['/videos/VD-1/compartidos']);
  });
});

describe('con los datos de ejemplo', () => {
  it('las páginas juntas son la lista completa, sin repetir', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    const todos = (await repo.descubrir()).map((x) => x.video.id);
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const p = await repo.descubrirPagina(cursor ? { cursor } : {});
      ids.push(...p.items.map((x) => x.video.id));
      cursor = p.cursor;
    } while (cursor);
    expect(ids).toEqual(todos);
    expect(todos.length).toBeGreaterThan(6);
  });

  it('propone una sola vez al tercer video de algo que no eligió, y quitar un detalle lo quita', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    await repo.guardarIntereses([]);
    const lista = await repo.descubrir();
    const categoria = lista.map((x) => x.rifa.categoria).find((c, _, todas) => todas.filter((y) => y === c).length >= 3);
    const suyos = lista.filter((x) => x.rifa.categoria === categoria);
    const salen = [];
    for (const x of suyos) salen.push(await repo.registrarVista(x.video.id, { segundos: 10, salida: 'otra' }));
    expect(salen.filter(Boolean)).toHaveLength(1);
    const p = salen.find(Boolean);
    expect(await repo.responderPropuesta(p?.categoria ?? '', 'si')).toMatch(/^Listo\. Te mostraremos más/);
    expect((await repo.gustos()).categorias.find((c) => c.nombre === categoria)?.elegida).toBe(true);
    const antes = (await repo.gustos()).categorias.flatMap((c) => c.detalles ?? []);
    expect(antes.map((d) => d.codigo)).toContain('yamaha');
    expect((await repo.quitarDetalleGusto('marca', 'yamaha')).categorias.flatMap((c) => c.detalles ?? []).map((d) => d.codigo)).not.toContain('yamaha');
  });
});
