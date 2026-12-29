import { describe, expect, it } from 'vitest';
import { crearRepositorioApi } from './index';

/** La web: la sesión va en una cookie que pone el servidor; aquí solo queda una marca. */
describe('sesión en cookie', () => {
  function armar(estado = 200) {
    const salieron: { ruta: string; app: string | null; llave: string | null; credenciales: string | undefined }[] = [];
    let marca: string | null = null;
    const repo = crearRepositorioApi({
      baseUrl: 'http://api.prueba',
      EventSource: null,
      sesionEnCookie: true,
      token: () => marca,
      guardarToken: (t) => (marca = t),
      fetch: (async (url: string, init: RequestInit = {}) => {
        const h = new Headers(init.headers);
        const ruta = new URL(url).pathname;
        salieron.push({ ruta, app: h.get('X-Clover-App'), llave: h.get('Authorization'), credenciales: init.credentials });
        if (ruta === '/acceso/sesiones') return Response.json({ token: '', es_nuevo: false, usuario: { datos_completos: true } }, { status: 201 });
        if (ruta === '/acceso/sesiones/actual') return new Response(null, { status: 204 });
        return estado === 200 ? Response.json({ items: [], total: 0 }) : Response.json({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Ingresa de nuevo.' } }, { status: estado });
      }) as typeof fetch,
    });
    return { repo, salieron, marca: () => marca };
  }

  it('sin sesión no manda nada de la persona; al entrar y al salir va la cookie y nunca la llave', async () => {
    const { repo, salieron, marca } = armar();
    await repo.descubrirPagina({}).catch(() => undefined);
    expect(salieron.at(-1)).toMatchObject({ app: null, credenciales: undefined });
    expect(await repo.verificarCodigo('ana@ejemplo.com', '123456')).toEqual({ existe: true });
    expect(salieron.at(-1)).toEqual({ ruta: '/acceso/sesiones', app: 'compradores', llave: null, credenciales: 'include' });
    expect(marca()).toMatch(/^cookie-\w+$/);
    await repo.cerrarSesion();
    expect(salieron.at(-1)).toEqual({ ruta: '/acceso/sesiones/actual', app: 'compradores', llave: null, credenciales: 'include' });
    expect(marca()).toBeNull();
  });

  it('si el servidor ya no la acepta, la marca se borra', async () => {
    const { repo, marca } = armar(401);
    await repo.verificarCodigo('ana@ejemplo.com', '123456');
    await repo.boletos().catch(() => undefined);
    expect(marca()).toBeNull();
  });
});
