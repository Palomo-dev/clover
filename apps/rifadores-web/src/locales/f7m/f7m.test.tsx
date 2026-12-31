import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PantallaCanal } from './canal';
import { ChatComprador, juntar, PantallaConversacion, type MensajeHilo } from './conversacion';
import { PantallaGrupos } from './grupos';
import { PantallaMensajes } from './mensajes';
import { PantallaPreguntas } from './preguntas';

const parametros = { valor: new URLSearchParams() };

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => parametros.valor,
  usePathname: () => '/mensajes',
  useParams: () => ({}),
}));

// El marco (menú y cabecera) es común y se prueba aparte: aquí solo importa el contenido.
vi.mock('@/locales/marcos', () => {
  const Marco = ({ children, capas }: { children: ReactNode; capas?: ReactNode }) => (
    <div>
      {children}
      {capas}
    </div>
  );
  return { Marco, MarcoEscritorio: Marco };
});

afterEach(() => {
  cleanup();
  parametros.valor = new URLSearchParams();
});

function conRepo(ui: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
}

describe('R22 · bandeja', () => {
  it('muestra laura.r con 2 sin leer y la banda de preguntas', async () => {
    conRepo(<PantallaMensajes />);
    const fila = (await screen.findByText('laura.r')).closest('a');
    expect(fila).not.toBeNull();
    expect(fila?.getAttribute('href')).toBe('/mensajes/CV-laura');
    expect(within(fila as HTMLElement).getByLabelText('2 sin leer').textContent).toBe('2');
    expect(screen.getByText('4 preguntas sin responder').closest('a')?.getAttribute('href')).toBe('/preguntas');
  });

  it('filtra por canales', async () => {
    conRepo(<PantallaMensajes />);
    await screen.findByText('laura.r');
    fireEvent.click(screen.getByRole('button', { name: 'Canales' }));
    expect(screen.queryByText('laura.r')).toBeNull();
    expect(screen.getByText('Canal · Moto Yamaha MT-03 2027')).toBeTruthy();
  });
});

describe('R23 · desde un aviso', () => {
  it('abre la conversación aunque el aviso traiga el otro identificador', async () => {
    const repo = crearRepositorioEjemplo();
    const todas = await repo.listarConversaciones();
    repo.listarConversaciones = () => Promise.resolve(todas.map((c) => (c.id === 'CV-laura' ? { ...c, idAviso: '0198-aviso' } : c)));
    conRepo(<PantallaConversacion id="0198-aviso" />, repo);
    expect(await screen.findByLabelText('Escribe un mensaje')).toBeTruthy();
    expect(screen.queryByText('No encontramos la conversación')).toBeNull();
  });
});

describe('R24 · canal', () => {
  it('sola junto al nombre: el sello con nombre accesible «Rifador verificado»', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-canal');
    if (!conv) throw new Error('Falta CV-canal en los datos de ejemplo');
    conRepo(<PantallaCanal conv={conv} />, repo);
    const insignias = await screen.findAllByRole('img', { name: 'Rifador verificado' });
    expect(insignias.length).toBeGreaterThan(0);
    expect(insignias.every((i) => i.classList.contains('cl-insignia-verificado'))).toBe(true);
  });

  it('con la rifa en venta, la cabecera lleva a compartirla', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-canal');
    if (!conv) throw new Error('Falta CV-canal en los datos de ejemplo');
    conRepo(<PantallaCanal conv={conv} />, repo);
    const botones = await screen.findAllByRole('link', { name: 'Compartir' });
    expect(botones.some((b) => b.classList.contains('cl-btn--compra') && b.getAttribute('href') === '/rifas/RF-00142?pestana=compartir')).toBe(true);
  });

  it('una novedad pide confirmación y se publica; con teléfono no deja', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-canal');
    if (!conv) throw new Error('Falta CV-canal en los datos de ejemplo');
    const antes = (await repo.listarMensajes('CV-canal')).length;
    conRepo(<PantallaCanal conv={conv} />, repo);
    fireEvent.click((await screen.findAllByRole('button', { name: /¿Qué les cuentas|Escribir una novedad|Escribe una novedad/ }))[0]!);
    const campo = await screen.findByRole('textbox');
    fireEvent.change(campo, { target: { value: 'Escríbanme al 3001234567' } });
    const publicar = () => screen.getByRole('button', { name: /^Publicar/ }) as HTMLButtonElement;
    expect(publicar().disabled).toBe(true);
    fireEvent.change(campo, { target: { value: 'Ya está lista la moto para la entrega.' } });
    fireEvent.click(publicar());
    const dialogo = await screen.findByRole('dialog');
    expect((await repo.listarMensajes('CV-canal')).length).toBe(antes);
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: /^Publicar/ }));
    });
    await waitFor(async () => expect((await repo.listarMensajes('CV-canal')).at(-1)?.texto).toBe('Ya está lista la moto para la entrega.'));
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
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(screen.getByText('Tu mensaje lleva un teléfono')).toBeTruthy();
    expect((await repo.listarMensajes('CV-laura')).at(-1)?.texto).not.toContain('Llámame');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar oculto' }));
    });
    await waitFor(() => expect(screen.getByText('Ocultamos el teléfono. laura.r no lo ve.')).toBeTruthy());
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

  it('dice lo que compró esa persona, no quien tenga el mismo alias', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-laura')!;
    const suya = await repo.obtenerFichaComprador('CV-laura');
    repo.obtenerFichaComprador = async (id) => ({ ...suya, conversacionId: id, alias: 'Comprador', primeraCompra: '2026-11-20T10:00:00-05:00', compras: [{ rifaId: conv.rifaId!, titulo: 'Moto', estado: 'en_venta', boletos: 2, numeros: [612, 611], pagado: 160_000 }] });
    conRepo(<ChatComprador conv={{ ...conv, titulo: 'Comprador' }} alCambiar={() => undefined} />, repo);
    const lado = within(await screen.findByRole('complementary', { name: 'Quién es Comprador' }));
    expect(await lado.findByText(/0611/)).toBeTruthy();
    expect(lado.getByText(/160\.000/)).toBeTruthy();
    expect(lado.getByText('20/11/2026')).toBeTruthy();
  });

  it('la foto de perfil de quien escribe nunca sale como una foto enviada', async () => {
    const repo = crearRepositorioEjemplo();
    const conv = (await repo.listarConversaciones()).find((c) => c.id === 'CV-laura')!;
    const foto = 'https://api.ejemplo.test/perfiles/US-1/foto?v=0a1b2c3d';
    const m = { id: 'm-1', conversacionId: 'CV-laura', autor: 'comprador' as const, texto: '¿La moto es nueva?', instante: '2026-11-30T10:00:00-05:00', alias: 'laura.r', fotoAutor: foto };
    vi.spyOn(repo, 'listarMensajes').mockResolvedValue([m]);
    conRepo(<ChatComprador conv={{ ...conv, foto }} alCambiar={() => undefined} />, repo);
    await screen.findByText('¿La moto es nueva?');
    expect(document.querySelector('.rw-m-foto')).toBeNull();
    // Sí está en la cabecera, junto al nombre.
    expect(document.querySelector('.rw-m-av img')?.getAttribute('src')).toContain('/perfiles/US-1/foto');
  });

  it('la burbuja es la misma desde que sale hasta que el servidor la devuelve, aunque el aviso llegue antes que la respuesta', () => {
    const m = { conversacionId: 'CV-1', autor: 'rifador' as const, texto: 'Hola', instante: '2026-11-30T10:00:00-05:00' };
    const sale: MensajeHilo = { ...m, id: 'local-1', estado: 'enviando' };
    const juntos = juntar([{ ...m, id: 'm-2', idCliente: 'local-1' }], [sale]);
    expect(juntos.map((x) => [x.id, x.idCliente, x.estado])).toEqual([['m-2', 'local-1', undefined]]);
    expect(juntar([], [sale])).toHaveLength(1);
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
    expect(screen.getByText(/Texto sugerido\. Revísalo antes de enviar\./)).toBeTruthy();
    expect((await repo.listarMensajes('CV-laura')).length).toBe(antes);
  });
});

describe('R26 · preguntas', () => {
  async function abrirPrimera() {
    await screen.findByText('Elige una pregunta');
    const [pregunta] = await screen.findAllByRole('button', { pressed: false });
    fireEvent.click(pregunta!);
    return (await screen.findByPlaceholderText('Escribe tu respuesta')) as HTMLTextAreaElement;
  }

  it('una respuesta pública con enlace no se publica', async () => {
    const repo = crearRepositorioEjemplo();
    const responder = vi.spyOn(repo, 'responderPregunta');
    conRepo(<PantallaPreguntas />, repo);
    const campo = await abrirPrimera();
    // La propuesta del asistente se copia al campo, sin publicarse.
    fireEvent.click(await screen.findByRole('button', { name: 'Usar esta respuesta' }));
    expect(campo.value).not.toBe('');
    expect(responder).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: 'Paga más barato en www.pagos-baratos.co/mt03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar respuesta' }));
    expect(screen.getByRole('alert').textContent).toContain('Quita el enlace');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(responder).not.toHaveBeenCalled();
    expect((await repo.listarPreguntas()).filter((p) => !p.respuesta)).toHaveLength(4);
  });

  it('una respuesta válida pide confirmación y se publica', async () => {
    const repo = crearRepositorioEjemplo();
    conRepo(<PantallaPreguntas />, repo);
    const campo = await abrirPrimera();
    fireEvent.change(campo, { target: { value: 'Sí. Se entrega con matrícula y SOAT.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar respuesta' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Publicar tu respuesta?' });
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: /^Publicar/ }));
    });
    await screen.findByText('Tu respuesta ya está en la ficha.');
    expect((await repo.listarPreguntas()).filter((p) => !p.respuesta)).toHaveLength(3);
  });
});

describe('R25 · grupos', () => {
  it('al ir a elegir seguidores, el diálogo de invitar se cierra y no tapa la lista', async () => {
    parametros.valor = new URLSearchParams('estado=invitar');
    conRepo(<PantallaGrupos />);
    const enlace = await screen.findByText('Elegir entre tus seguidores');
    expect(screen.getByRole('dialog', { name: /Invita a/ })).toBeTruthy();
    fireEvent.click(enlace);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('con seguidores en null la ayuda de «Tus seguidores» no inventa una cifra', async () => {
    parametros.valor = new URLSearchParams({ estado: 'crear' });
    const base = crearRepositorioEjemplo();
    conRepo(<PantallaGrupos />, { ...base, origen: 'api', obtenerRifador: async () => ({ ...(await base.obtenerRifador()), seguidores: null }) });
    fireEvent.click(await screen.findByRole('radio', { name: /Quienes te siguen/ }));
    expect(screen.getByText(/^Cualquiera de tus seguidores puede pedir entrar\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\b0 seguidores/);
  });
});
