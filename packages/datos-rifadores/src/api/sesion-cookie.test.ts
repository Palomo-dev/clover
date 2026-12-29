import { expect, it } from 'vitest';
import { crearClienteCrudo } from './repositorio-api';

it('la web manda la cookie y nunca la llave; sin sesión no manda nada, salvo al ingresar', async () => {
  const salieron: [string, string | null, string | null, string | undefined][] = [];
  let marca: string | null = null;
  const pedir = crearClienteCrudo({
    url: '/api',
    sesionEnCookie: true,
    token: () => marca,
    fetch: (async (url: string, init: RequestInit = {}) => {
      const h = new Headers(init.headers);
      salieron.push([url, h.get('X-Clover-App'), h.get('Authorization'), init.credentials]);
      return Response.json({});
    }) as typeof fetch,
  });
  await pedir('/rifas');
  await pedir('/acceso/sesiones', { method: 'POST', json: {} });
  marca = 'cookie-1';
  await pedir('/rifador/inicio');
  expect(salieron).toEqual([
    ['/api/rifas', null, null, undefined],
    ['/api/acceso/sesiones', 'rifadores', null, 'include'],
    ['/api/rifador/inicio', 'rifadores', null, 'include'],
  ]);
});
