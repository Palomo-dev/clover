/** C6 cuando se paga en la página de la pasarela: se va sin pedir datos y, al volver, se espera el resultado. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';

const reemplazar = vi.fn();
const router = { push: vi.fn(), replace: reemplazar, back: vi.fn(), prefetch: vi.fn() };
let parametros = new URLSearchParams();
let reservaId = '';

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => ({ reserva: reservaId }),
  useSearchParams: () => parametros,
  usePathname: () => `/compra/${reservaId}/pago`,
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import { ErrorDatos, type FormularioCobro, type ResultadoPago } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ponerRepositorio, ProveedorDatos } from '@/datos/proveedor';
import PaginaPago from '@/app/compra/[reserva]/pago/page';

const MOTO = 'moto-yamaha-mt03';
const pagina = () =>
  render(
    <ProveedorDatos>
      <PaginaPago />
    </ProveedorDatos>,
  );

async function preparar(sesionIniciada = true) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada });
  reservaId = (await base.reservar(MOTO, await base.alAzar(MOTO, 1))).id;
  const pagar = vi.fn(() => new Promise<ResultadoPago>(() => undefined));
  const resultadoPago = vi.fn(async (): Promise<ResultadoPago> => ({ estado: 'aprobado', boletos: [], referencia: 'PG-1' }));
  ponerRepositorio({ ...base, pagoExterno: async () => true, pagar, resultadoPago });
  return { pagar, resultadoPago };
}

beforeEach(() => {
  reemplazar.mockReset();
  parametros = new URLSearchParams();
  window.sessionStorage.clear();
});
afterEach(cleanup);

it('«Pagar» lleva a la página de la pasarela sin mostrar un formulario propio', async () => {
  const { pagar } = await preparar();
  parametros = new URLSearchParams('medio=pse');
  pagina();
  fireEvent.click((await screen.findAllByRole('button', { name: 'Pagar $ 80.000' }, { timeout: 5000 }))[0]!);
  await waitFor(() => expect(pagar).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await screen.findByRole('heading', { name: 'Estamos confirmando tu pago' })).toBeTruthy();
});

const FORMULARIO: FormularioCobro = {
  pasarela: 'wompi',
  terminosUrl: 'https://ejemplo.test/terminos.pdf',
  datosUrl: 'https://ejemplo.test/datos.pdf',
  llavePublica: 'pub_test',
  tarjetasUrl: 'https://sandbox.wompi.co/v1/tokens/cards',
  bancos: [
    { codigo: '1007', nombre: 'BANCOLOMBIA' },
    { codigo: '1001', nombre: 'BANCO DE BOGOTÁ' },
  ],
};

async function conFormulario(medio: string, pagar: (...a: unknown[]) => Promise<ResultadoPago>, formulario = FORMULARIO, mas: object = {}) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  reservaId = (await base.reservar(MOTO, await base.alAzar(MOTO, 1))).id;
  ponerRepositorio({ ...base, pagoExterno: async () => true, formularioPago: async () => formulario, pagar: pagar as never, ...mas });
  parametros = new URLSearchParams(`medio=${medio}`);
  pagina();
  fireEvent.click((await screen.findAllByRole('button', { name: 'Pagar $ 80.000' }, { timeout: 5000 }))[0]!);
  return within(await screen.findByRole('dialog'));
}
const pagarEn = (hoja: ReturnType<typeof within>) => fireEvent.click(hoja.getByRole('button', { name: /^Pagar/ }));

it('con tarjeta se paga aquí mismo: dice lo que falta y, si la pasarela no acepta el número, se corrige en la misma hoja', async () => {
  const pagar = vi.fn(async (..._: unknown[]): Promise<ResultadoPago> => {
    if (pagar.mock.calls.length === 1) throw new ErrorDatos('datos_invalidos', 'Revisa los datos de tu tarjeta.');
    return { estado: 'aprobado', boletos: [], referencia: 'PG-1' };
  });
  const hoja = await conFormulario('tarjeta', pagar);
  expect(hoja.getByRole('link', { name: 'términos de la pasarela' }).getAttribute('href')).toBe(FORMULARIO.terminosUrl);
  pagarEn(hoja);
  expect(await hoja.findByText('Revisa el número de la tarjeta.')).toBeTruthy();
  expect(hoja.getByText('Acéptalos para pagar.')).toBeTruthy();
  expect(pagar).not.toHaveBeenCalled();
  const escribir = (campo: string, v: string) => fireEvent.change(hoja.getByLabelText(campo), { target: { value: v } });
  escribir('Número de la tarjeta', '4242424242424242');
  escribir('Vence', '12/2039');
  escribir('CVV', '123');
  escribir('Nombre como aparece en la tarjeta', 'Laura Prueba');
  fireEvent.click(hoja.getByRole('checkbox'));
  pagarEn(hoja);
  expect(await hoja.findByText('Revisa los datos de tu tarjeta.')).toBeTruthy();
  expect((hoja.getByLabelText('Número de la tarjeta') as HTMLInputElement).value).toBe('4242 4242 4242 4242');
  pagarEn(hoja);
  await waitFor(() => expect(reemplazar).toHaveBeenCalledWith(`/compra/${reservaId}/boleto`));
  expect(pagar).toHaveBeenLastCalledWith(reservaId, 'tarjeta', { cobro: { formulario: FORMULARIO, campos: expect.objectContaining({ vence: '12/39', cuotas: 1, acepta: true }) } });
});

it('en PSE se elige el banco de la lista de la pasarela', async () => {
  const pagar = vi.fn(async (..._: unknown[]): Promise<ResultadoPago> => ({ estado: 'aprobado', boletos: [], referencia: 'PG-1' }));
  const hoja = await conFormulario('pse', pagar);
  fireEvent.change(hoja.getByLabelText('Banco'), { target: { value: 'bogota' } });
  expect(hoja.queryByRole('button', { name: 'BANCOLOMBIA' })).toBeNull();
  fireEvent.click(hoja.getByRole('button', { name: 'BANCO DE BOGOTÁ' }));
  fireEvent.click(hoja.getByRole('checkbox'));
  pagarEn(hoja);
  await waitFor(() => expect(pagar).toHaveBeenCalledWith(reservaId, 'pse', { cobro: { formulario: FORMULARIO, campos: expect.objectContaining({ banco: '1001', persona: 'natural' }) } }));
});

it('con Nequi la espera dice que se aprueba en la otra app', async () => {
  const hoja = await conFormulario('nequi', () => new Promise(() => undefined));
  fireEvent.change(hoja.getByLabelText('Celular Nequi'), { target: { value: '3991111111' } });
  fireEvent.click(hoja.getByRole('checkbox'));
  pagarEn(hoja);
  expect(await screen.findByRole('heading', { name: 'Aprueba el pago en Nequi' }, { timeout: 4000 })).toBeTruthy();
});

it('con Daviplata se escribe el código aquí mismo: dice si no es, deja pedir otro y termina en el boleto', async () => {
  const repo = {
    entregarCodigoPago: vi
      .fn<(reserva: string, codigo: string) => Promise<ResultadoPago>>()
      .mockRejectedValueOnce(new ErrorDatos('codigo_invalido', 'Ese no es. Te queda 1 intento.'))
      .mockResolvedValue({ estado: 'aprobado', boletos: [], referencia: 'PG-1' }),
    pedirOtroCodigoPago: vi.fn(async () => undefined),
  };
  const pagar = vi.fn(async (): Promise<ResultadoPago> => ({ estado: 'codigo', referencia: 'PG-1' }));
  const hoja = await conFormulario('daviplata', pagar, { ...FORMULARIO, documento: 'C.C. *4821' }, repo);
  expect(hoja.getByText('C.C. *4821')).toBeTruthy();
  const recibir = () => fireEvent.click(hoja.getByRole('button', { name: 'Recibir el código' }));
  recibir();
  expect(await hoja.findByText('Acéptalos para pagar.')).toBeTruthy();
  fireEvent.click(hoja.getByRole('checkbox'));
  recibir();
  const poner = (codigo: string) => fireEvent.change(hoja.getAllByRole('textbox')[0]!, { target: { value: codigo } });
  expect(await hoja.findByText('No se lo des a nadie. Clover no lo guarda.')).toBeTruthy();
  pagarEn(hoja);
  expect(await hoja.findByText('Escribe las 6 cifras.')).toBeTruthy();
  poner('123456');
  pagarEn(hoja);
  expect(await hoja.findByText('Ese no es. Te queda 1 intento.')).toBeTruthy();
  fireEvent.click(hoja.getByRole('button', { name: 'Pedir otro código' }));
  expect(await hoja.findByText('Te enviamos otro código.')).toBeTruthy();
  expect((hoja.getAllByRole('textbox')[0] as HTMLInputElement).value).toBe('');
  poner('574829');
  pagarEn(hoja);
  await waitFor(() => expect(reemplazar).toHaveBeenCalledWith(`/compra/${reservaId}/boleto`));
  expect(repo.entregarCodigoPago.mock.calls).toEqual([
    [reservaId, '123456'],
    [reservaId, '574829'],
  ]);
});

it('al volver con la referencia espera el resultado y muestra el boleto', async () => {
  const { resultadoPago } = await preparar();
  parametros = new URLSearchParams('referencia=PG-1');
  pagina();
  await waitFor(() => expect(reemplazar).toHaveBeenCalledWith(`/compra/${reservaId}/boleto`), { timeout: 5000 });
  expect(resultadoPago).toHaveBeenCalledWith(reservaId, 'PG-1');
});

it('si pagó desde la app, este navegador no tiene su cuenta: no la pide y dice que vuelva a la app', async () => {
  const { resultadoPago } = await preparar(false);
  parametros = new URLSearchParams('referencia=PG-1');
  pagina();
  expect(await screen.findByText(/ya puedes volver a ella/, {}, { timeout: 5000 })).toBeTruthy();
  expect(resultadoPago).not.toHaveBeenCalled();
  expect(reemplazar).not.toHaveBeenCalled();
});
