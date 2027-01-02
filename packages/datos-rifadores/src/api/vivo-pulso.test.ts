import { describe, expect, it } from 'vitest';
import { crearRepositorioApi } from './repositorio-api';

describe('el pulso del en vivo', () => {
  it('con la sesión abierta se pide sin ella y sin encabezados: con `X-Clover-App` el navegador pregunta antes y recibe 405', async () => {
    const pedidos: { url: string; init: RequestInit | undefined }[] = [];
    const repo = crearRepositorioApi({
      url: 'https://api.prueba.test',
      sesionEnCookie: true,
      token: () => 'cookie-1',
      idioma: () => 'es',
      fetch: async (entrada, init) => {
        pedidos.push({ url: String(entrada), init });
        return Response.json({ en_vivo: true, conectados: 1, me_gusta: 0, fijado: null, comentarios: [{ id: 7, autor: 'comprador', alias: 'laura.r', foto_url: null, texto: 'Hola', responde_a: null }] });
      },
    });
    const pulso = await repo.pulsoVivo('RF-00101');
    expect(pulso.conectados).toBe(1);
    expect(pulso.comentarios.map((c) => c.texto)).toEqual(['Hola']);
    const [pedido] = pedidos.filter((p) => p.url.endsWith('/rifas/RF-00101/en-vivo/pulso'));
    expect([...new Headers(pedido?.init?.headers).keys()]).toEqual([]);
    expect(pedido?.init?.credentials).toBe('omit');
  });
});
