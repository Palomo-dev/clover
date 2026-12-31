/** C6 cuando se paga en la página de la pasarela: se va sin pedir datos y, al volver, se espera el resultado. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

import type { ResultadoPago } from '@clover/datos-compradores';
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
