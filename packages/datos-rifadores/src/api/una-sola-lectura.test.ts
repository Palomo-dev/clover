import { describe, expect, it } from 'vitest';
import { crearCliente } from './repositorio-api';

/** Servidor de mentira que responde cuando se le dice y cuenta lo que le llega. */
function servidor() {
  const llegaron: string[] = [];
  const sueltas: (() => void)[] = [];
  let valor = 1;
  const fetch = ((url: string, init?: RequestInit) => {
    llegaron.push(`${init?.method ?? 'GET'} ${url}`);
    const cuerpo = JSON.stringify({ valor });
    return new Promise<Response>((listo) => sueltas.push(() => listo(new Response(cuerpo, { status: 200 }))));
  }) as unknown as typeof globalThis.fetch;
  return { fetch, llegaron, soltar: () => sueltas.splice(0).forEach((f) => f()), poner: (v: number) => (valor = v) };
}

const vuelta = () => new Promise((r) => setTimeout(r, 0));

describe('lecturas iguales al mismo tiempo', () => {
  it('salen una sola vez y cada quien recibe su copia', async () => {
    const s = servidor();
    const pedir = crearCliente({ url: '', fetch: s.fetch });
    const dos = Promise.all([pedir<{ valor: number }>('/a'), pedir<{ valor: number }>('/a'), pedir('/b')]);
    s.soltar();
    const [uno, otro] = await dos;
    expect(s.llegaron).toEqual(['GET /a', 'GET /b']);
    expect(uno).toEqual(otro);
    expect(uno).not.toBe(otro);
  });

  it('no guardan nada: la siguiente vuelve a preguntar', async () => {
    const s = servidor();
    const pedir = crearCliente({ url: '', fetch: s.fetch });
    const primera = pedir('/a');
    s.soltar();
    await primera;
    await vuelta();
    const segunda = pedir('/a');
    s.soltar();
    await segunda;
    expect(s.llegaron).toHaveLength(2);
  });

  it('después de un cambio nadie recibe lo de antes', async () => {
    const s = servidor();
    const pedir = crearCliente({ url: '', fetch: s.fetch });
    const antes = pedir<{ valor: number }>('/a');
    s.poner(2);
    const cambio = pedir('/a', { method: 'POST', json: {} });
    const despues = pedir<{ valor: number }>('/a');
    s.soltar();
    await cambio;
    expect((await antes).valor).toBe(1);
    expect((await despues).valor).toBe(2);
    expect(s.llegaron).toEqual(['GET /a', 'POST /a', 'GET /a']);
  });

  it('otra sesión no recibe lo de la anterior', async () => {
    const s = servidor();
    let token = 'una';
    const pedir = crearCliente({ url: '', fetch: s.fetch, token: () => token });
    const a = pedir('/yo');
    token = 'otra';
    const b = pedir('/yo');
    s.soltar();
    await Promise.all([a, b]);
    expect(s.llegaron).toHaveLength(2);
  });

  it('lo del inicio y las listas se recuerda un momento, hasta que algo cambie; una rifa abierta, nunca', async () => {
    const s = servidor();
    const pedir = crearCliente({ url: '', fetch: s.fetch });
    const leer = async (ruta: string, init?: { method: string }) => {
      const r = pedir(ruta, init);
      await vuelta();
      s.soltar();
      return r;
    };
    await leer('/rifador/inicio');
    await leer('/rifador/inicio');
    expect(s.llegaron).toHaveLength(1);
    await leer('/rifador/rifas/RF-1/premio', { method: 'PUT' });
    await leer('/rifador/inicio');
    expect(s.llegaron).toHaveLength(3);
    await leer('/rifador/rifas/RF-1');
    await leer('/rifador/rifas/RF-1');
    await leer('/rifador/rifas/RF-1/ventas');
    await leer('/rifador/rifas/RF-1/ventas');
    expect(s.llegaron).toHaveLength(7);
  });
});
