/** La firma del respaldo antes de publicar, la póliza propia y el premio que pasa el tope. Y corregir el serial con una foto. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { ProveedorAsistente } from './contexto';
import { ModoCorreccion } from './correccion';
import { RespaldoPorPublicar } from './respaldo-pagina';
import { R13Revision } from './r13-revision';

const nav = vi.hoisted(() => ({ ruta: '/rifas/RF-00143/revision', params: '', id: 'RF-00143' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.params),
  useParams: () => ({ id: nav.id }),
}));

const completo = () => crearRepositorioEjemplo({ completo: true });
const montar = (ui: ReactNode, repo: RepositorioRifadores = completo()) => ({
  repo,
  ...render(
    <ProveedorDatos repo={repo}>
      <ProveedorAsistente>{ui}</ProveedorAsistente>
    </ProveedorDatos>,
  ),
});
const escribir = (codigo: string) => fireEvent.paste(screen.getByLabelText(/Cifra 1 de/), { clipboardData: { getData: () => codigo } });

beforeEach(() => {
  nav.params = '';
  nav.id = 'RF-00143';
});
afterEach(cleanup);

describe('Respaldo antes de publicar', () => {
  it('se lee el compromiso, se pide el código y al firmar queda firmado', async () => {
    const { repo } = montar(<RespaldoPorPublicar id="RF-00143" />);
    const firmar = vi.spyOn(repo, 'firmarRespaldo');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Firmar el compromiso' }))[0] as HTMLElement);
    const compromiso = await screen.findByRole('dialog', { name: 'Tu compromiso con Clover' });
    expect(compromiso.textContent).not.toMatch(/seguro de|póliza de Clover/i);
    fireEvent.click(within(compromiso).getByRole('button', { name: 'Leer el contrato completo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Volver al compromiso' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Firmar con código' }));
    await screen.findByLabelText('Cifra 1 de 4');
    escribir('0000');
    await waitFor(() => expect(firmar).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/El código no es correcto\. Te quedan 4 intentos\./)).toBeTruthy();
    escribir('4829');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await repo.obtenerRespaldo('RF-00143'))?.cumple).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Firmar el compromiso' })).toBeNull();
  });

  it('si no se pudo pedir el código lo dice y no pasa a las casillas', async () => {
    const repo = completo();
    repo.pedirCodigoRespaldo = async () => Promise.reject(new ErrorRepositorio('red', 'x'));
    nav.params = 'estado=compromiso';
    montar(<RespaldoPorPublicar id="RF-00143" />, repo);
    fireEvent.click(await screen.findByRole('button', { name: 'Firmar con código' }));
    expect(await screen.findByText('No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.')).toBeTruthy();
    expect(screen.queryByLabelText(/Cifra 1 de/)).toBeNull();
  });

  it('publicar sin firmar (409 RESPALDO_SIN_FIRMAR) abre la firma', async () => {
    const repo = completo();
    const respaldo = await repo.obtenerRespaldo('RF-00143');
    // La pantalla cree que ya está firmado; el servidor dice que no.
    repo.obtenerRespaldo = async () => (respaldo ? { ...respaldo, cumple: 'respaldo' } : null);
    repo.publicarRifa = async () => Promise.reject(new ErrorRepositorio('invalido', 'Falta firmar el respaldo.', 'RESPALDO_SIN_FIRMAR'));
    montar(<R13Revision id="RF-00143" />, repo);
    fireEvent.click((await screen.findAllByRole('button', { name: /^Publicar/ }))[0] as HTMLElement);
    const dialogo = screen.queryByRole('dialog');
    if (dialogo) fireEvent.click(within(dialogo).getByRole('button', { name: /^Publicar/ }));
    expect(await screen.findByRole('dialog', { name: 'Tu compromiso con Clover' })).toBeTruthy();
  });

  it('un premio que pasa el tope no se firma: se sube una póliza o acompaña una persona', async () => {
    nav.params = 'estado=tope';
    const { repo } = montar(<RespaldoPorPublicar id="RF-00144" />);
    const pedir = vi.spyOn(repo, 'pedirTopeRespaldo');
    const d = await screen.findByRole('dialog', { name: 'Tu premio pasa el tope del respaldo' });
    expect(screen.queryByRole('button', { name: 'Firmar el compromiso' })).toBeNull();
    fireEvent.click(within(d).getByRole('button', { name: 'Hablar con Clover' }));
    expect(await screen.findByRole('dialog', { name: 'Te escribirá una persona de Clover' })).toBeTruthy();
    expect(pedir).toHaveBeenCalledWith('RF-00144');
  });

  it('la póliza propia no sale con datos que no sirven', async () => {
    nav.params = 'estado=poliza-propia';
    const { repo } = montar(<RespaldoPorPublicar id="RF-00144" />);
    const subir = vi.spyOn(repo, 'subirPolizaRespaldo');
    await screen.findByRole('dialog', { name: 'Sube tu póliza' });
    fireEvent.change(screen.getByLabelText('Cubre hasta'), { target: { value: '1000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la póliza' }));
    expect(await screen.findByText('Sube la póliza en PDF.')).toBeTruthy();
    expect(screen.getByText(/Debe cubrir al menos/)).toBeTruthy();
    expect(subir).not.toHaveBeenCalled();
  });
});

describe('R10 · corregir el serial', () => {
  it('ofrece la cámara, las fotos o un archivo y sube la foto como `evidencia_foto`', async () => {
    nav.ruta = '/crear/evidencias';
    nav.params = 'estado=correccion-serial&rifa=RF-00142';
    const repo = completo();
    const subir = vi.spyOn(repo, 'subirArchivo');
    montar(<ModoCorreccion />, repo);
    fireEvent.click(await screen.findByRole('button', { name: /^Cambiar / }));
    const d = await screen.findByRole('dialog', { name: 'Foto del chasis' });
    expect(within(d).getByRole('button', { name: /^Tomar la foto/ })).toBeTruthy();
    fireEvent.click(within(d).getByRole('button', { name: /^Elegir de mis fotos/ }));
    fireEvent.change(screen.getByLabelText(/^Elegir de mis fotos: /, { selector: 'input' }), { target: { files: [new File(['x'], 'chasis.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(subir).toHaveBeenCalledWith('evidencia_foto', expect.any(File), 'chasis.jpg'));
  });
});
