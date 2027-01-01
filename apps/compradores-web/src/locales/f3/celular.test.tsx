/** Lo que la versión de celular calcula por su cuenta: siglas, rifas en las que voy y la nota de privacidad. */
import { expect, it } from 'vitest';
import type { PerfilComprador } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { siglas, sinSociedad } from './celular';
import { notaPrivacidad, rifasEnLasQueVoy } from './perfil-celular';
import { lineaRifa } from './uno-a-uno';

it('saca las siglas como la app', () => {
  expect(siglas('Motos del Valle S.A.S.')).toBe('MV');
  expect(siglas('juanpa.88')).toBe('J8');
  expect(siglas('laura.r')).toBe('LR');
});

it('quita el tipo de sociedad y nada más', () => {
  expect(sinSociedad('Motos del Valle S.A.S.')).toBe('Motos del Valle');
  expect(sinSociedad('Electro Hogar Cali S.A.')).toBe('Electro Hogar Cali');
  expect(sinSociedad('Casa Salsa')).toBe('Casa Salsa');
});

it('junta los boletos por rifa, deja solo las que siguen en juego y ordena por sorteo', async () => {
  const boletos = await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).boletos();
  const primero = boletos[0];
  if (!primero) throw new Error('sin boletos');
  const con = (id: string, estado: typeof primero.rifa.estado, fechaSorteo: string) => ({ ...primero, rifa: { ...primero.rifa, id, estado, fechaSorteo } });
  const filas = rifasEnLasQueVoy([
    con('tarde', 'en_venta', '2027-02-01T12:00:00-05:00'),
    con('pronto', 'sorteo_pendiente', '2027-01-05T12:00:00-05:00'),
    con('tarde', 'en_venta', '2027-02-01T12:00:00-05:00'),
    con('fuera', 'sorteada', '2027-01-01T12:00:00-05:00'),
  ]);
  expect(filas.map((f) => [f.rifa.id, f.cuantos])).toEqual([
    ['pronto', 1],
    ['tarde', 2],
  ]);
});

it('dice solo lo que la persona eligió mostrar', () => {
  const base = { id: 'x', alias: 'ana.p' } as PerfilComprador;
  expect(notaPrivacidad(base, false)).toBe('ana.p eligió mostrar solo su alias.');
  expect(notaPrivacidad({ ...base, intereses: ['Motos'] } as PerfilComprador, true)).toBe('ana.p eligió mostrar solo su alias, su foto y sus intereses.');
});

it('la línea de una rifa dice el precio solo si se vende', async () => {
  const rifa = (await crearRepositorioEjemplo({ latenciaMs: 0 }).boletos().catch(() => []))[0]?.rifa ?? (await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).boletos())[0]?.rifa;
  if (!rifa) throw new Error('sin rifa');
  expect(lineaRifa({ ...rifa, estado: 'en_venta' })).toContain('Sortea');
  expect(lineaRifa({ ...rifa, estado: 'sorteo_pendiente' })).toContain('Ventas cerradas');
});
