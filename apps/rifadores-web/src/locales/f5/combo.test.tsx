/** El combo · el nombre se guarda solo, y un papel que no sirve queda en rojo con su motivo. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PapelesDelPremio } from './combo-papeles';
import { PasoPremio } from './combo-lista';
import { ProveedorAsistente } from './contexto';
import { borradorVacio } from './ejemplo';

const nav = vi.hoisted(() => ({ ruta: '/crear/premio', premio: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams('sigue=1'),
  useParams: () => ({ premioId: nav.premio }),
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/crear/premio?sigue=1');
  URL.createObjectURL = () => 'blob:papel';
});
afterEach(cleanup);

async function conCombo(cambios: Partial<RepositorioRifadores> = {}) {
  const repo = { ...crearRepositorioEjemplo({ completo: true, latencia: 0 }), ...cambios };
  await repo.guardarBorrador({ ...borradorVacio(), id: 'BR-COMBO' });
  return repo;
}
function montar(ui: ReactNode, repo: RepositorioRifadores) {
  return render(
    <ProveedorDatos repo={repo}>
      <ProveedorAsistente>{ui}</ProveedorAsistente>
    </ProveedorDatos>,
  );
}

describe('Nombre del combo', () => {
  it('queda guardado al dejar de escribir, sin tocar «Siguiente»', async () => {
    const repo = await conCombo();
    montar(<PasoPremio />, repo);
    fireEvent.change(await screen.findByLabelText('Nombre de la rifa'), { target: { value: 'El combo de la casa' } });
    await waitFor(async () => expect((await repo.obtenerBorrador())?.premio.nombre).toBe('El combo de la casa'), { timeout: 5000 });
  });
});

describe('Papeles del combo', () => {
  it('la factura que no sirve queda en rojo con el motivo y se pide otra', async () => {
    const motivo = 'Esta factura está a nombre de otra persona. Sube la tuya.';
    const mandados: string[] = [];
    const repo = await conCombo({
      guardarPruebaPremio: async (_rifa, _premio, prueba) => {
        mandados.push(prueba.archivo);
        throw new ErrorRepositorio('invalido', motivo, 'FACTURA_A_NOMBRE_DE_OTRO');
      },
    });
    const moto = (await repo.obtenerBorrador())?.combo?.premios.find((p) => p.pruebas.some((x) => x.tipo === 'factura'));
    nav.ruta = `/crear/evidencias/${moto?.id}`;
    nav.premio = moto?.id ?? '';
    montar(<PapelesDelPremio />, repo);
    await screen.findAllByRole('button', { name: /Siguiente|Guardar|Listo/ });
    const campo = document.getElementById('papel-factura-archivo');
    const entrada = (campo instanceof HTMLInputElement ? campo : (campo?.querySelector('input[type=file]') ?? document.querySelector('input[type=file]'))) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File([new Uint8Array(2000)], 'factura.pdf', { type: 'application/pdf' })] } });
    const guardar = () => fireEvent.click(screen.getAllByRole('button', { name: /Siguiente|Guardar|Listo/ }).at(-1)!);
    await waitFor(() => expect(screen.queryByText(/Subiendo/)).toBeNull());
    guardar();
    expect((await screen.findAllByText(motivo)).length).toBeGreaterThan(0);
    expect(mandados).toHaveLength(1);
    // Insistir con el mismo archivo no lo vuelve a mandar: hay que subir otro.
    guardar();
    await waitFor(() => expect(screen.getAllByText(motivo).length).toBeGreaterThan(0));
    expect(mandados).toHaveLength(1);
  });
});
