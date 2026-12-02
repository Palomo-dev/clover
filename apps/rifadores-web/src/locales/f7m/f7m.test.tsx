import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVISOS_CHAT, crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { Bandeja } from './bandeja';
import { ChatCanal } from './canal';
import { ChatComprador } from './conversacion';
import { PantallaGrupos } from './grupos';
import { PantallaPreguntas } from './preguntas';

const parametros = { valor: new URLSearchParams() };

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => parametros.valor,
  usePathname: () => '/mensajes',
  useParams: () => ({}),
}));

// El marco (menú y cabecera) es común y se prueba aparte: aquí solo importa el contenido.
vi.mock('@/locales/marcos', () => ({
  MarcoEscritorio: ({ children, capas }: { children: ReactNode; capas?: ReactNode }) => (
    <div>
      {children}
      {capas}
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  parametros.valor = new URLSearchParams();
});

function conRepo(ui: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
}

describe('R22 · bandeja', () => {
  it('muestra laura.r con 2 sin leer y la banda de preguntas', async () => {
    conRepo(<Bandeja />);
    const fila = (await screen.findByText('laura.r')).closest('a');
    expect(fila).not.toBeNull();
    expect(fila?.getAttribute('href')).toBe('/mensajes/CV-laura');
    expect(within(fila as HTMLElement).getByLabelText('2 sin leer').textContent).toBe('2');
    expect(screen.getByText(/preguntas sin responder/).textContent).toBe('Tienes 4 preguntas sin responder');
  });

  it('filtra por canales', async () => {
    conRepo(<Bandeja />);
    await screen.findByText('laura.r');
    fireEvent.click(screen.getByRole('button', { name: 'Canales' }));
    expect(screen.queryByText('laura.r')).toBeNull();
    expect(screen.getByText('Moto Yamaha MT-03 2027 · Canal')).toBeTruthy();
  });
});

describe('R25 · canal: insignia de rifador verificado', () => {
  it('sola junto al nombre: el sello con nombre accesible «Rifador verificado»', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-canal');
    if (!conv) throw new Error('Falta CV-canal en los datos de ejemplo');
    conRepo(<ChatCanal conv={conv} alCambiar={() => undefined} />, repo);
    const insignias = await screen.findAllByRole('img', { name: 'Rifador verificado' });
    expect(insignias.length).toBeGreaterThan(0);
    expect(insignias.every((i) => i.classList.contains('cl-insignia-verificado'))).toBe(true);
  });
});

describe('R23 · conversación con comprador', () => {
  async function abrirLaura() {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-laura');
    if (!conv) throw new Error('Falta CV-laura en los datos de ejemplo');
    conRepo(<ChatComprador conv={conv} alCambiar={() => undefined} />, repo);
    const campo = await screen.findByLabelText('Escribe un mensaje');
    return { repo, campo: campo as HTMLTextAreaElement };
  }

  it('al enviar «Llámame al 3001234567» oculta el teléfono con •••• y muestra el aviso', async () => {
    const { repo, campo } = await abrirLaura();
    fireEvent.change(campo, { target: { value: 'Llámame al 3001234567' } });
    // Aviso previo antes de enviar.
    expect(screen.getByText(/Tu mensaje tiene un número de teléfono/)).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(campo, { key: 'Enter' });
    });
    await waitFor(() => expect(screen.getAllByText(AVISOS_CHAT.telefono).length).toBeGreaterThan(0));
    const burbuja = screen.getByText(/Llámame al/).closest('.cl-burbuja');
    expect(burbuja?.className).toContain('cl-burbuja--propia');
    expect(burbuja?.textContent).toContain('••••');
    expect(burbuja?.textContent).toContain('Teléfono oculto');
    expect(document.body.textContent).not.toContain('3001234567');
    expect(campo.value).toBe('');
    // El repositorio guardó el mensaje ya filtrado.
    const guardados = await repo.listarMensajes('CV-laura');
    expect(guardados.at(-1)?.texto).toBe('Llámame al ••••');
    expect(guardados.at(-1)?.avisos).toEqual(['telefono']);
  });

  it('Mayús + Intro no envía', async () => {
    const { repo, campo } = await abrirLaura();
    const antes = (await repo.listarMensajes('CV-laura')).length;
    fireEvent.change(campo, { target: { value: 'Hola' } });
    fireEvent.keyDown(campo, { key: 'Enter', shiftKey: true });
    expect((await repo.listarMensajes('CV-laura')).length).toBe(antes);
    expect(campo.value).toBe('Hola');
  });

  it('un chip sugerido se copia al campo y no se envía solo', async () => {
    const { repo, campo } = await abrirLaura();
    const antes = (await repo.listarMensajes('CV-laura')).length;
    const chip = await screen.findByText(/Ese enlace no es nuestro/);
    fireEvent.click(chip);
    expect(campo.value).toContain('Ese enlace no es nuestro');
    expect(screen.getByText('Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.')).toBeTruthy();
    expect((await repo.listarMensajes('CV-laura')).length).toBe(antes);
  });
});

describe('R26 · preguntas', () => {
  it('una respuesta pública con enlace no se publica', async () => {
    const repo = crearRepositorioEjemplo();
    const responder = vi.spyOn(repo, 'responderPregunta');
    conRepo(<PantallaPreguntas />, repo);
    const campo = (await screen.findByPlaceholderText('Escribe tu respuesta')) as HTMLTextAreaElement;
    // La sugerencia del asistente llega copiada al campo, sin publicarse.
    await waitFor(() => expect(campo.value).not.toBe(''));
    expect(responder).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: 'Paga más barato en www.pagos-baratos.co/mt03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    expect(screen.getByRole('alert').textContent).toContain('Quita el enlace. Las respuestas públicas no pueden tener enlaces.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(responder).not.toHaveBeenCalled();
    expect((await repo.listarPreguntas()).filter((p) => !p.respuesta)).toHaveLength(4);
  });

  it('una respuesta válida pide confirmación y se publica', async () => {
    const repo = crearRepositorioEjemplo();
    conRepo(<PantallaPreguntas />, repo);
    const campo = (await screen.findByPlaceholderText('Escribe tu respuesta')) as HTMLTextAreaElement;
    await waitFor(() => expect(campo.value).not.toBe(''));
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Publicar tu respuesta?' });
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Publicar' }));
    });
    await screen.findByText('Publicamos tu respuesta.');
    expect((await repo.listarPreguntas()).filter((p) => !p.respuesta)).toHaveLength(3);
  });
});

describe('R25 · grupos', () => {
  it('con seguidores en null la ayuda de «Tus seguidores» no inventa una cifra', async () => {
    parametros.valor = new URLSearchParams({ estado: 'crear' });
    const base = crearRepositorioEjemplo();
    conRepo(<PantallaGrupos />, { ...base, origen: 'api', obtenerRifador: async () => ({ ...(await base.obtenerRifador()), seguidores: null }) });
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('radio', { name: 'Tus seguidores' }));
    expect(within(dialogo).getByText('Cualquiera de tus seguidores puede pedir entrar.')).toBeTruthy();
    expect(within(dialogo).queryByText(/tus 0 seguidores/)).toBeNull();
  });
});
