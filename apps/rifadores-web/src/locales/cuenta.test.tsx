/** Lo de la cuenta y los mensajes que habla con el servidor: qué se ve cuando guarda y cuando no. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { HistorialCuenta } from './f6/historial';
import { PantallaAutomaticas } from './f7/automaticas';
import { PantallaVideoNuevo } from './f7/video-nuevo';
import { bandeja } from './f7m/estado-bandeja';
import { ChatGrupo, InfoGrupo, useOpcionesGrupo } from './f7m/grupo';
import { PantallaMensajes } from './f7m/mensajes';
import { useTextosPendientes } from './marco/textos-pendientes';

const nav = vi.hoisted(() => ({ ruta: '/mensajes', params: new URLSearchParams(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useSearchParams: () => nav.params,
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock('@/locales/marcos', async (original) => {
  const Marco = ({ children, capas }: { children: ReactNode; capas?: ReactNode }) => (
    <div>
      {children}
      {capas}
    </div>
  );
  return { ...(await original<Record<string, unknown>>()), Marco, MarcoEscritorio: Marco };
});

const completo = () => crearRepositorioEjemplo({ completo: true });
const dentro = (repo: RepositorioRifadores, ui: ReactNode) => <ProveedorDatos repo={repo}>{ui}</ProveedorDatos>;
const rechazo = (codigo: ErrorRepositorio['codigo'], mensaje: string, api?: string) => vi.fn().mockRejectedValue(new ErrorRepositorio(codigo, mensaje, api));

afterEach(() => {
  cleanup();
  bandeja.olvidar();
  nav.params = new URLSearchParams();
});

describe('textos legales pendientes', () => {
  function Publicar({ accion }: { accion: () => void }) {
    const t = useTextosPendientes();
    return (
      <>
        <button onClick={() => t.antesDe(accion)}>Publicar</button>
        <p>Pendientes: {t.pendientes.length}</p>
        {t.dialogo}
      </>
    );
  }
  const pendiente = { clave: 'terminos-rifadores' as const, titulo: 'Términos para rifadores', version: '2026-12-01' };

  it('frenan publicar hasta aceptarlos, y después sigue solo', async () => {
    const accion = vi.fn();
    const repo = { ...completo(), misTextosLegales: async () => ({ aceptados: [], pendientes: [pendiente] }), aceptarTextoLegal: vi.fn(async () => ({ aceptados: [], pendientes: [] })) };
    render(dentro(repo, <Publicar accion={accion} />));
    await screen.findByText('Pendientes: 1');
    fireEvent.click(screen.getByText('Publicar'));
    expect(accion).not.toHaveBeenCalled();
    const boton = await screen.findByRole('button', { name: 'Leí y acepto' });
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(boton);
    await waitFor(() => expect(accion).toHaveBeenCalledOnce());
  });

  it('si el texto cambió mientras lo leía, lo dice y no publica', async () => {
    const accion = vi.fn();
    const repo = { ...completo(), misTextosLegales: async () => ({ aceptados: [], pendientes: [pendiente] }), aceptarTextoLegal: rechazo('invalido', 'x', 'TEXTO_CON_OTRA_VERSION') };
    render(dentro(repo, <Publicar accion={accion} />));
    await screen.findByText('Pendientes: 1');
    fireEvent.click(screen.getByText('Publicar'));
    const boton = await screen.findByRole('button', { name: 'Leí y acepto' });
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(boton);
    await screen.findByText(/Acaba de salir otra versión/);
    expect(accion).not.toHaveBeenCalled();
  });
});

describe('bandeja', () => {
  const silenciar = async () => {
    await screen.findByText('laura.r');
    fireEvent.click(screen.getByRole('button', { name: /laura\.r/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Silenciar/ }));
  };

  it('si el servidor no guarda, el cambio se devuelve y se dice', async () => {
    const repo = { ...completo(), ajustarConversacion: rechazo('red', 'x') };
    render(dentro(repo, <PantallaMensajes />));
    await silenciar();
    await screen.findByText('No pudimos guardar el cambio. Inténtalo de nuevo.');
    expect(repo.ajustarConversacion).toHaveBeenCalledWith('CV-laura', { silenciada: true });
  });

  it('con la API, un mensaje nuevo vuelve a leer la lista y al salir deja de escuchar', async () => {
    let llega = () => {};
    let senal: AbortSignal | undefined;
    const base = completo();
    const listar = vi.fn(base.listarConversaciones);
    const repo = {
      ...base,
      origen: 'api' as const,
      listarConversaciones: listar,
      escucharMensajes: vi.fn((alLlegar: () => void, s: AbortSignal) => {
        llega = alLlegar;
        senal = s;
        return Promise.resolve();
      }),
    };
    const { unmount } = render(dentro(repo, <PantallaMensajes />));
    await screen.findByText('laura.r');
    const antes = listar.mock.calls.length;
    act(() => llega());
    await waitFor(() => expect(listar.mock.calls.length).toBeGreaterThan(antes));
    expect(repo.escucharMensajes).toHaveBeenCalledOnce();
    unmount();
    expect(senal?.aborted).toBe(true);
  });
});

describe('grupos', () => {
  async function grupo(repo: RepositorioRifadores) {
    const g = (await repo.listarGrupos())[0];
    if (!g) throw new Error('Faltan grupos en el ejemplo');
    return g;
  }
  function Info({ g }: { g: Awaited<ReturnType<typeof grupo>> }) {
    const opciones = useOpcionesGrupo();
    return (
      <>
        <InfoGrupo grupo={g} alCambiar={() => undefined} opciones={opciones} />
        {opciones.dialogos}
      </>
    );
  }

  it('aceptar a alguien lo quita de las solicitudes', async () => {
    const repo = completo();
    render(dentro(repo, <Info g={await grupo(repo)} />));
    await screen.findByText('camilo.p');
    fireEvent.click(screen.getAllByRole('button', { name: /^Aceptar/ })[0] as HTMLElement);
    await screen.findByText('camilo.p ya está en el grupo.');
  });

  it('un grupo cerrado se lee, pero no deja escribir', async () => {
    const repo = completo();
    const g = await grupo(repo);
    await repo.cerrarGrupo(g.id);
    bandeja.cerrarGrupo(g.id);
    render(dentro(repo, <ChatGrupo grupo={g} alCambiar={() => undefined} lista={null} />));
    await screen.findByText(/Este grupo está cerrado/);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('soporte', () => {
  const abrir = (repo: RepositorioRifadores) => {
    nav.ruta = '/historial';
    nav.params = new URLSearchParams({ vista: 'caso', caso: 'SP-2207' });
    render(dentro(repo, <HistorialCuenta />));
  };
  const escribir = async (texto: string) => {
    const campo = await screen.findByPlaceholderText('Escribe un mensaje');
    fireEvent.change(campo, { target: { value: texto } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    return campo as HTMLInputElement;
  };

  it('responder un caso lo deja en la conversación', async () => {
    abrir(completo());
    const campo = await escribir('Ya subí la factura de nuevo.');
    await screen.findByText('Ya subí la factura de nuevo.');
    expect(campo.value).toBe('');
  });

  it('si no sale, lo escrito sigue ahí', async () => {
    abrir({ ...completo(), responderCaso: rechazo('red', 'x') });
    const campo = await escribir('Ya subí la factura de nuevo.');
    await screen.findByText('No pudimos enviarlo. Lo que escribiste sigue aquí.');
    expect(campo.value).toBe('Ya subí la factura de nuevo.');
  });

  it('cerrar el caso pide confirmar y quita el campo', async () => {
    abrir(completo());
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones del caso' }));
    fireEvent.click(await screen.findByText('Cerrar el caso'));
    const dialogo = await screen.findByRole('dialog', { name: '¿Cerrar este caso?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar el caso' }));
    await screen.findByText('Cerraste el caso.');
    expect(screen.queryByPlaceholderText('Escribe un mensaje')).toBeNull();
  });
});

describe('respuestas automáticas', () => {
  const reportar = (repo: RepositorioRifadores) => {
    nav.ruta = '/respuestas-automaticas';
    nav.params = new URLSearchParams({ estado: 'reportar' });
    render(dentro(repo, <PantallaAutomaticas />));
  };

  it('el reporte llega al servidor con su motivo', async () => {
    const reportarRespuestaAutomatica = vi.fn(async () => undefined);
    reportar({ ...completo(), reportarRespuestaAutomatica });
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('radio', { name: 'El tono no es bueno' }));
    fireEvent.click(within(dialogo).getByRole('button', { name: /^(Enviar|Reportar)/ }));
    await screen.findByText('Gracias. Revisamos esa respuesta.');
    expect(reportarRespuestaAutomatica).toHaveBeenCalledWith(expect.any(String), 'tono', '');
  });

  it('si el servidor no lo recibe, no agradece y dice por qué', async () => {
    reportar({ ...completo(), reportarRespuestaAutomatica: rechazo('invalido', 'Ya reportaste esta respuesta.', 'YA_REPORTADA') });
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: /^(Enviar|Reportar)/ }));
    await screen.findByText('Ya reportaste esta respuesta.');
    expect(screen.queryByText('Gracias. Revisamos esa respuesta.')).toBeNull();
  });
});

describe('revisión previa de un video, con la API', () => {
  const abrir = (revisarVideoAntes: RepositorioRifadores['revisarVideoAntes']) => {
    nav.ruta = '/videos/nuevo';
    nav.params = new URLSearchParams({ estado: 'ok' });
    render(dentro({ ...completo(), origen: 'api', revisarVideoAntes }, <PantallaVideoNuevo />));
  };

  it('muestra lo que dijo el servidor y no da por visto lo que mira una persona', async () => {
    abrir(async () => ({ cumplen: ['Vertical (9:16)'], observaciones: [{ codigo: 'sin_promesas', titulo: 'Sin promesas de ganar', texto: 'En Clover no se promete ganar.' }], porMirar: ['Solo adultos en cámara'], pie: 'La decisión final la toma una persona.' }));
    await screen.findByText('En Clover no se promete ganar.', {}, { timeout: 4000 });
    screen.getByText('Esto lo mira una persona: solo adultos en cámara.');
    screen.getByText('La decisión final la toma una persona.');
    expect(screen.queryByText('Solo hay adultos')).toBeNull();
  });

  it('si la revisión falla, lo dice y deja enviar', async () => {
    abrir(rechazo('red', 'x'));
    await screen.findByText(/No pudimos hacer la revisión previa/, {}, { timeout: 4000 });
    expect((screen.getByRole('button', { name: 'Enviar a revisión' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
