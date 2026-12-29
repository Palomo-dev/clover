/** Reportar un video: sirve con cualquiera, esté o no en los primeros de Descubrir. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ consulta: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/descubrir',
  useSearchParams: () => new URLSearchParams(h.consulta),
  useParams: () => ({}),
}));

import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ProveedorDatos, ponerRepositorio } from '@/datos/proveedor';
import { DialogoReportar } from './reportar';

afterEach(() => {
  cleanup();
  ponerRepositorio(null);
});

it('describe el video aunque no venga en la lista', async () => {
  const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const uno = (await repo.descubrir()).at(-1);
  if (!uno) throw new Error('sin videos');
  h.consulta = `reportar=video:${uno.video.id}`;
  ponerRepositorio({ ...repo, descubrir: async () => [] });
  render(
    <ProveedorDatos>
      <DialogoReportar />
    </ProveedorDatos>,
  );
  await act(async () => {});
  expect(await screen.findByText(`Video “${uno.video.titulo}” · ${uno.rifador.nombre}`)).toBeTruthy();
});
