import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { reposo } from '@/locales/f7m/deslizable';
import { PantallaMensajes } from '@/locales/f7m/mensajes';
import { PantallaConversacion } from '@/locales/f7m/conversacion';
import { preguntaDeRevision } from './asistente';
import { PantallaPerfil } from './perfil';
import { PantallaPerfilPublico } from './perfil-publico';
import { PantallaVideos } from './videos';
import { PantallaVideoNuevo } from './video-nuevo';

const parametros = { valor: new URLSearchParams() };
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => parametros.valor,
  usePathname: () => '/perfil',
  useParams: () => ({}),
}));
vi.mock('@/locales/marcos', () => {
  const Marco = ({ children, capas }: { children: ReactNode; capas?: ReactNode }) => (
    <div>
      {children}
      {capas}
    </div>
  );
  return { Marco, MarcoEscritorio: Marco, EnlaceSalida: ({ children }: { children: ReactNode }) => <span>{children}</span> };
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  parametros.valor = new URLSearchParams();
});
const montar = (ui: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) => render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);

describe('deslizar una conversación', () => {
  it('queda abierta solo si pasó la mitad; si no, vuelve a su sitio', () => {
    expect(reposo(-100, 1, 2)).toBe(-176);
    expect(reposo(-60, 1, 2)).toBe(0);
    expect(reposo(50, 1, 2)).toBe(88);
    expect(reposo(50, 0, 1)).toBe(0);
  });
  it('las mismas acciones están en el botón de opciones, para teclado y lectores', async () => {
    montar(<PantallaMensajes />);
    await screen.findByText('laura.r');
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de laura.r' }));
    for (const texto of ['Marcar como leída', 'Silenciar', 'Archivar', 'Reportar', 'Bloquear']) expect((await screen.findAllByText(texto)).length).toBeGreaterThan(0);
  });
});

it('reportar: ningún motivo viene marcado y el botón espera', async () => {
  parametros.valor = new URLSearchParams('estado=reportar');
  montar(<PantallaConversacion id="CV-laura" />);
  const hoja = await screen.findByRole('dialog', { name: '¿Qué pasó con laura.r?' });
  const enviar = within(hoja).getByRole('button', { name: 'Enviar el reporte' }) as HTMLButtonElement;
  expect(enviar.disabled).toBe(true);
  fireEvent.click(within(hoja).getAllByRole('radio')[0]!);
  expect(enviar.disabled).toBe(false);
});

it('el texto que se le pide revisar al asistente no trae comillas que lo corten', () => {
  expect(preguntaDeRevision('  Gana «ya» la "moto"\n hoy ')).toBe("Revisa el texto de mi video: «Gana 'ya' la 'moto' hoy»");
});

it('a Pagos se llega desde Perfil', async () => {
  montar(<PantallaPerfil />);
  await screen.findByText('Ver mi perfil público');
  expect(screen.getByText('Pagos').closest('a')?.getAttribute('href')).toBe('/pagos');
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

it('Mis videos: el filtro elegido va de primero', async () => {
  montar(<PantallaVideos />);
  const grupo = await screen.findByRole('group', { name: 'Filtrar por estado' });
  fireEvent.click(within(grupo).getByRole('button', { name: /Publicados/ }));
  expect(within(grupo).getAllByRole('button')[0]?.textContent).toContain('Publicados');
});

describe('subir un video', () => {
  const grabar = async (estado: PermissionState) => {
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { permissions: { query: async () => ({ state: estado }) } }));
    montar(<PantallaVideoNuevo />);
    fireEvent.click(await screen.findByRole('button', { name: 'Grabar' }));
  };
  it('antes de que el navegador pregunte, cuenta para qué es la cámara', async () => {
    await grabar('prompt');
    expect(await screen.findByText('Vamos a usar tu cámara y tu micrófono')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    await waitFor(() => expect(screen.queryByText('Vamos a usar tu cámara y tu micrófono')).toBeNull());
  });
  it('si ya dio permiso no lo vuelve a contar', async () => {
    await grabar('granted');
    expect(await screen.findByRole('button', { name: 'Cerrar la cámara' })).toBeTruthy();
    expect(screen.queryByText('Vamos a usar tu cámara y tu micrófono')).toBeNull();
  });
});

it('perfil público: la barra dice qué falta y no deja guardar con un error', async () => {
  montar(<PantallaPerfilPublico />);
  fireEvent.change(await screen.findByLabelText('Descripción'), { target: { value: 'Escríbeme al 3001234567' } });
  expect(await screen.findByText('Corrige la descripción')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Guardar cambios' }) as HTMLButtonElement).disabled).toBe(true);
});
