import { describe, expect, it } from 'vitest';
import { repoDePrueba } from './prueba-servidor';

const entorno = (ingreso_celular?: boolean) => ({ 'GET /entorno': { cuerpo: { entorno: 'produccion', ...(ingreso_celular === undefined ? {} : { ingreso_celular }) } } });

describe('entrar con celular', () => {
  it('lo decide el servidor, y si no lo dice no se ofrece', async () => {
    expect(await repoDePrueba(entorno(true)).repo.ingresoCelular()).toBe(true);
    expect(await repoDePrueba(entorno(false)).repo.ingresoCelular()).toBe(false);
    expect(await repoDePrueba(entorno()).repo.ingresoCelular()).toBe(false);
  });
});

describe('lecturas iguales al mismo tiempo', () => {
  it('salen una sola vez, cada quien recibe su copia y después se vuelve a preguntar', async () => {
    const { repo, llamadas } = repoDePrueba({ 'GET /usuarios/yo/privacidad': { cuerpo: {} } });
    const pedir = () => repo.privacidad().catch(() => null);
    const cuantas = () => llamadas.filter((l) => l.metodo === 'GET').length;
    await Promise.all([pedir(), pedir()]);
    const juntas = cuantas();
    await pedir();
    expect(cuantas()).toBe(juntas * 2);
  });
});
