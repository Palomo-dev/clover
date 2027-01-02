/** El en vivo de punta a punta, con un doble de la sala y de la cámara. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores/ejemplo';
import { ErrorRepositorio, type PulsoVivo, type RepositorioRifadores, type VivoDeRifa } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PanelRifa } from '../f6/panel-rifa';
import { PantallaEnVivo } from './en-vivo';
import { ProgramarEnVivo } from './programar';
import type { EventosSala, Sala } from './sala';
import { reloj } from './textos';

const nav = vi.hoisted(() => ({ query: '', push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'RF-00142' }),
  useSearchParams: () => new URLSearchParams(nav.query),
  usePathname: () => '/rifas/RF-00142/en-vivo',
  useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

const doble = vi.hoisted(() => ({ abrir: vi.fn(), eventos: null as unknown, sala: null as unknown }));
vi.mock('./sala', async (original) => ({ ...(await original<object>()), abrirSala: doble.abrir }));
const eventos = () => doble.eventos as EventosSala;
const sala = () => doble.sala as { [K in keyof Sala]: ReturnType<typeof vi.fn> };

const ID = 'RF-00142';
interface Pista {
  kind: string;
  enabled: boolean;
  readyState: string;
  stop: ReturnType<typeof vi.fn>;
  onended: null;
  getSettings: () => { deviceId: string };
}
let pistas: Pista[] = [];
const pista = (kind: string): Pista => {
  const p: Pista = { kind, enabled: true, readyState: 'live', stop: vi.fn(() => void (p.readyState = 'ended')), onended: null, getSettings: () => ({ deviceId: `${kind}-1` }) };
  pistas.push(p);
  return p;
};
class Flujo {
  constructor(private readonly t: Pista[]) {}
  getTracks = () => this.t;
  getVideoTracks = () => this.t.filter((x) => x.kind === 'video');
  getAudioTracks = () => this.t.filter((x) => x.kind === 'audio');
}
const pedirCamara = vi.fn();
const APARATOS = [
  { kind: 'videoinput', deviceId: 'video-1', label: 'La de tu computador' },
  { kind: 'videoinput', deviceId: 'video-2', label: 'Cámara de mesa' },
  { kind: 'audioinput', deviceId: 'audio-1', label: 'Audífonos' },
];

type Repo = RepositorioRifadores;
/** El de ejemplo, con sala de verdad y lo que cambie cada prueba. */
function repo(cambios: Partial<Repo> = {}): Repo {
  const r = crearRepositorioEjemplo();
  const abrir = r.abrirSalaVivo;
  return Object.assign(r, { abrirSalaVivo: vi.fn(async (id: string) => ({ ...(await abrir(id)), url: 'wss://sala.prueba', permiso: 'p' })) }, cambios);
}
const pintar = (r: Repo, que: React.ReactElement = <PantallaEnVivo />) => render(<ProveedorDatos repo={r}>{que}</ProveedorDatos>);
const pulso = (p: Partial<PulsoVivo> = {}): PulsoVivo => ({
  enVivo: true,
  conectados: 128,
  meGusta: 3,
  fijado: null,
  comentarios: [
    { id: 1, autor: 'comprador', alias: 'laura.r', texto: '¿Se entrega con papeles?' },
    { id: 2, autor: 'clover', alias: 'Clover', texto: 'Los papeles ya están revisados.' },
  ],
  ...p,
});
const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const tocar = async (name: string | RegExp) => fireEvent.click(await boton(name));
/** Desde la prueba hasta estar en vivo. */
async function salirAlAire() {
  await waitFor(async () => expect(((await boton('Salir en vivo')) as HTMLButtonElement).disabled).toBe(false));
  await tocar('Salir en vivo');
  expect(await screen.findByText('Sales en vivo en 3 segundos')).toBeTruthy();
  await screen.findByRole('heading', { name: 'Estás en vivo' }, { timeout: 5000 });
}

beforeEach(() => {
  pistas = [];
  nav.query = '';
  nav.push.mockReset();
  pedirCamara.mockReset().mockImplementation((c: MediaStreamConstraints) => Promise.resolve(new Flujo([...(c.video ? [pista('video')] : []), ...(c.audio ? [pista('audio')] : [])])));
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: pedirCamara, enumerateDevices: () => Promise.resolve(APARATOS), addEventListener: vi.fn(), removeEventListener: vi.fn() } });
  vi.stubGlobal('MediaStream', Flujo);
  doble.abrir.mockReset().mockImplementation((_u: string, _p: string, _t: unknown, e: EventosSala) => {
    doble.eventos = e;
    doble.sala = { soltarPista: vi.fn(() => Promise.resolve()), cambiarPista: vi.fn(() => Promise.resolve()), apagarPista: vi.fn(() => Promise.resolve()), conectada: vi.fn(() => false), cerrar: vi.fn() };
    e.internet('bueno');
    return Promise.resolve(doble.sala);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('antes de salir', () => {
  it('si no puede, dice por qué con el texto del servidor y no prende la cámara', async () => {
    const r = repo();
    const base = await r.obtenerVivo(ID);
    r.obtenerVivo = () => Promise.resolve({ ...base, puede: false, porQueNo: { codigo: 'EN_VIVO_CORTADO', texto: 'Clover cerró tu último en vivo.' } });
    pintar(r);
    expect(await screen.findByText('Clover cerró tu último en vivo.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Escribir a soporte' }).getAttribute('href')).toBe('/historial?seccion=soporte');
    expect(pedirCamara).not.toHaveBeenCalled();
  });

  it('con el permiso negado dice cómo activarlo y lo vuelve a pedir', async () => {
    pedirCamara.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    const r = repo();
    pintar(r);
    expect(await screen.findByRole('heading', { name: 'Necesitamos tu cámara y tu micrófono' })).toBeTruthy();
    expect(screen.getByText(/candado junto a la dirección/)).toBeTruthy();
    expect(r.abrirSalaVivo).not.toHaveBeenCalled();
    await tocar('Ya los activé');
    await waitFor(() => expect(doble.abrir).toHaveBeenCalledWith('wss://sala.prueba', 'p', expect.anything(), expect.anything()));
  });

  it('muestra con qué transmite, deja cambiar de cámara y al irse apaga todo y quita la prueba', async () => {
    const r = repo();
    const quitar = vi.spyOn(r, 'quitarVivo');
    const { unmount } = pintar(r);
    const camaras = await screen.findByLabelText<HTMLSelectElement>('Cámara');
    await waitFor(() => expect(camaras.options.length).toBe(2));
    // Lo que dijo la sala al entrar se queda, no solo pasa.
    await waitFor(async () => expect(((await boton('Salir en vivo')) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText('Rápido y estable')).toBeTruthy();
    const primera = pistas[0]!;
    fireEvent.change(camaras, { target: { value: 'video-2' } });
    await waitFor(() => expect(sala().cambiarPista).toHaveBeenCalled());
    expect(sala().soltarPista).toHaveBeenCalledWith('video');
    expect(sala().soltarPista.mock.invocationCallOrder[0]!).toBeLessThan(sala().cambiarPista.mock.invocationCallOrder[0]!);
    expect(primera.stop).toHaveBeenCalled();
    expect(pedirCamara.mock.lastCall?.[0]).toMatchObject({ video: { deviceId: { exact: 'video-2' } } });
    await tocar('Apagar el micrófono');
    expect(sala().apagarPista).toHaveBeenCalledWith('audio', true);
    expect(await boton('Prender el micrófono')).toBeTruthy();
    fireEvent.click(await boton(/Usar mi celular/));
    expect(await screen.findByRole('img', { name: 'Código para seguir en tu celular' })).toBeTruthy();
    unmount();
    expect(quitar).toHaveBeenCalledWith(ID);
    expect(sala().cerrar).toHaveBeenCalled();
    expect(pistas.every((p) => p.readyState === 'ended')).toBe(true);
  });

  it('si el servidor no abre la sala, dice su motivo y deja intentar', async () => {
    const r = repo();
    r.abrirSalaVivo = vi.fn().mockRejectedValue(new ErrorRepositorio('no-disponible', 'El video no está disponible ahora.', 'VIDEO_NO_DISPONIBLE'));
    pintar(r);
    expect(await screen.findByText('El video no está disponible ahora.')).toBeTruthy();
    await tocar('Intentar de nuevo');
    await waitFor(() => expect(r.abrirSalaVivo).toHaveBeenCalledTimes(2));
  });

  it('sin sala (datos de ejemplo) muestra la cámara y no se conecta a nada', async () => {
    pintar(crearRepositorioEjemplo());
    await waitFor(async () => expect(((await boton('Salir en vivo')) as HTMLButtonElement).disabled).toBe(false));
    expect(doble.abrir).not.toHaveBeenCalled();
  });

  it('el que entra con otro equipo se queda; aquí se apaga la cámara sin cancelar nada', async () => {
    const r = repo();
    const quitar = vi.spyOn(r, 'quitarVivo');
    const { unmount } = pintar(r);
    await screen.findByText('Rápido y estable');
    act(() => eventos().otroEquipo());
    expect(await screen.findByRole('heading', { name: 'Sigues desde otro equipo' })).toBeTruthy();
    expect(pistas.every((p) => p.readyState === 'ended')).toBe(true);
    unmount();
    expect(quitar).not.toHaveBeenCalled();
  });
});

describe('en vivo', () => {
  it('cancelar la cuenta no sale; el error al salir vuelve a la prueba con el texto del servidor', async () => {
    const r = repo();
    r.salirEnVivo = vi.fn().mockRejectedValue(new ErrorRepositorio('invalido', 'Ya estás saliendo en vivo. Espera unos segundos.', 'EN_VIVO_SALIENDO'));
    pintar(r);
    await screen.findByText('Rápido y estable');
    await tocar('Salir en vivo');
    await tocar('Cancelar');
    expect(r.salirEnVivo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('switch', { name: 'Avisar a tus seguidores' }));
    await tocar('Salir en vivo');
    expect(await screen.findByText('Ya estás saliendo en vivo. Espera unos segundos.', {}, { timeout: 5000 })).toBeTruthy();
    expect(r.salirEnVivo).toHaveBeenCalledWith(ID, false);
  });

  it('atiende un comentario: lo fija, responde, calla, reporta y lo quita', async () => {
    const r = repo({ pulsoVivo: () => Promise.resolve(pulso()) });
    const fijar = vi.spyOn(r, 'fijarComentarioVivo');
    const comentar = vi.spyOn(r, 'comentarVivo');
    const callar = vi.spyOn(r, 'callarEnVivo');
    const reportar = vi.spyOn(r, 'reportarComentarioVivo');
    const quitar = vi.spyOn(r, 'quitarComentarioVivo');
    pintar(r);
    await screen.findByText('Rápido y estable');
    await salirAlAire();
    expect(await screen.findByText('128')).toBeTruthy();
    expect(screen.getByText('Me gusta').parentElement?.textContent).toBe('Me gusta3');
    expect(screen.queryByRole('button', { name: /Los papeles ya están revisados/ })).toBeNull();

    const abrir = async () => {
      fireEvent.click(await boton(/laura.r/));
      return within(await screen.findByRole('dialog'));
    };
    fireEvent.click((await abrir()).getByRole('button', { name: /Fijar en pantalla/ }));
    expect(await screen.findByText('Pregunta fijada')).toBeTruthy();
    expect(fijar).toHaveBeenCalledWith(ID, 1);

    fireEvent.click((await abrir()).getByRole('button', { name: /Responder por escrito/ }));
    expect(await screen.findByText('Respondes a')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Escribe a todos'), { target: { value: ' Sí, con todo ' } });
    await tocar('Enviar');
    await waitFor(() => expect(comentar).toHaveBeenCalledWith(ID, 'Sí, con todo', 1));
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Escribe a todos').value).toBe(''));

    fireEvent.click((await abrir()).getByRole('button', { name: /No dejarle escribir más/ }));
    await waitFor(() => expect(callar).toHaveBeenCalledWith(ID, 1));

    fireEvent.click((await abrir()).getByRole('button', { name: /Reportar a Clover/ }));
    await tocar('Ofende o amenaza');
    await waitFor(() => expect(reportar).toHaveBeenCalledWith(ID, 1, 'ofende'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click((await abrir()).getByRole('button', { name: /Quitar el comentario/ }));
    await waitFor(() => expect(quitar).toHaveBeenCalledWith(ID, 1));
    await waitFor(() => expect(screen.queryByRole('button', { name: /laura.r/ })).toBeNull());
  }, 20_000);

  it('si el servidor no acepta el comentario, lo dice y no borra lo escrito', async () => {
    const r = repo({ pulsoVivo: () => Promise.resolve(pulso()), comentarVivo: () => Promise.reject(new ErrorRepositorio('invalido', 'No pongas teléfonos ni enlaces.', 'COMENTARIO_CON_CONTACTO')) });
    pintar(r);
    await screen.findByText('Rápido y estable');
    await salirAlAire();
    fireEvent.change(screen.getByLabelText('Escribe a todos'), { target: { value: 'Llámame' } });
    await tocar('Enviar');
    expect(await screen.findByText('No pongas teléfonos ni enlaces.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Escribe a todos').value).toBe('Llámame');
  });

  it('terminar pregunta, muestra cómo le fue y guarda si se ve la grabación', async () => {
    const r = repo();
    const mostrar = vi.spyOn(r, 'mostrarGrabacionVivo');
    pintar(r);
    await screen.findByText('Rápido y estable');
    await salirAlAire();
    await tocar('Terminar');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Terminar' }));
    expect(await screen.findByText('23 boletos')).toBeTruthy();
    expect(screen.getByText('4 preguntas sin responder')).toBeTruthy();
    expect(screen.getByText('Queda en la rifa 90 días')).toBeTruthy();
    await waitFor(() => expect(pistas.every((p) => p.readyState === 'ended')).toBe(true));
    fireEvent.click(screen.getByRole('switch', { name: 'Mostrar la grabación en la rifa' }));
    await waitFor(() => expect(mostrar).toHaveBeenCalledWith(ID, false));
    expect(await screen.findByText('Nadie más la ve')).toBeTruthy();
  });

  it('un enlace del menú no apaga el en vivo sin preguntar', async () => {
    pintar(repo());
    await screen.findByText('Rápido y estable');
    await salirAlAire();
    fireEvent.click(screen.getAllByRole('link', { name: /Inicio/ })[0]!);
    expect(await screen.findByRole('dialog', { name: '¿Terminar el en vivo?' })).toBeTruthy();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('cuando algo falla en vivo', () => {
  const enVivo = async (r: Repo): Promise<VivoDeRifa> => ({ ...(await r.obtenerVivo(ID)), estado: 'en_vivo', inicio: new Date(Date.now() - 60_000).toISOString() });
  const avanzar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('se va el internet: cuenta lo que espera el servidor, deja de avisar y vuelve solo con otro permiso', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const r = repo({ pulsoVivo: () => Promise.resolve(pulso()) });
    const v = await enVivo(r);
    r.obtenerVivo = vi.fn(() => Promise.resolve(v));
    r.abrirSalaVivo = vi.fn(() => Promise.resolve({ url: 'wss://sala.prueba', permiso: 'otro' }));
    r.latidoVivo = vi.fn(() => Promise.resolve({ estado: 'en_vivo', segundosRestantes: 3540 }));
    pintar(r);
    await screen.findByRole('heading', { name: 'Estás en vivo' });
    await waitFor(() => expect(doble.abrir).toHaveBeenCalledTimes(1));
    await avanzar(16_500);
    const avisos = vi.mocked(r.latidoVivo).mock.calls.length;
    expect(avisos).toBeGreaterThanOrEqual(3);

    vi.mocked(r.obtenerVivo).mockRejectedValue(new ErrorRepositorio('red', 'Sin red'));
    act(() => eventos().seCerro());
    expect(await screen.findByRole('heading', { name: 'Se fue tu internet' })).toBeTruthy();
    const falta = () => screen.getAllByRole('timer').map((t) => t.textContent).find((t) => /^[12]:\d\d$/.test(t ?? '') && t !== undefined);
    expect(falta()).toMatch(/^(1:\d\d|2:00)$/);
    await avanzar(12_000);
    expect(vi.mocked(r.latidoVivo).mock.calls.length).toBe(avisos);

    vi.mocked(r.obtenerVivo).mockImplementation(() => Promise.resolve(v));
    fireEvent.click(await boton('Volver a intentar'));
    await waitFor(() => expect(doble.abrir).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('Se fue tu internet')).toBeNull());
  });

  it('si no volvió a tiempo, muestra cómo le fue', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const r = repo({ pulsoVivo: () => Promise.resolve(pulso()), latidoVivo: () => Promise.resolve({ estado: 'en_vivo', segundosRestantes: 3540 }) });
    const v = await enVivo(r);
    const ultimo: VivoDeRifa['ultimo'] = { estado: 'terminado', motivo: 'sin_senal', cifras: { boletos: 1, seguidoresNuevos: 0, personas: 9, meGusta: 0, preguntasSinResponder: 0, segundos: 600 } };
    let cerrado = false;
    r.obtenerVivo = () => Promise.resolve(cerrado ? { ...v, estado: 'nada', ultimo } : v);
    pintar(r);
    await screen.findByRole('heading', { name: 'Estás en vivo' });
    await waitFor(() => expect(doble.abrir).toHaveBeenCalled());
    cerrado = true;
    act(() => eventos().seCerro());
    await avanzar(5_000);
    expect(await screen.findByText('Se cerró solo porque tu señal no volvió a tiempo.')).toBeTruthy();
    expect(screen.getByText('1 boleto')).toBeTruthy();
    expect(screen.getByText('Esta vez no quedó guardada')).toBeTruthy();
  });

  it('si Clover lo corta, dice el motivo y cómo pedir que lo revise otra persona', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const r = repo({ pulsoVivo: () => Promise.resolve(pulso()) });
    const v = await enVivo(r);
    const ultimo: VivoDeRifa['ultimo'] = {
      estado: 'cortado',
      motivo: 'clover',
      cifras: { boletos: 0, seguidoresNuevos: 0, personas: 9, meGusta: 0, preguntasSinResponder: 0, segundos: 600 },
      corte: { motivo: 'Pide que le paguen por fuera de Clover', levantado: false },
      grabacion: { estado: 'lista', visible: true },
    };
    let cortado = false;
    r.obtenerVivo = () => Promise.resolve(cortado ? { ...v, estado: 'nada', puede: false, ultimo } : v);
    r.latidoVivo = () => Promise.resolve(cortado ? { estado: 'cortado', motivo: 'clover' } : { estado: 'en_vivo', segundosRestantes: 3540 });
    pintar(r);
    await screen.findByRole('heading', { name: 'Estás en vivo' });
    await waitFor(() => expect(doble.abrir).toHaveBeenCalled());
    cortado = true;
    await avanzar(8_500);
    expect(await screen.findByRole('heading', { name: 'Clover cerró tu en vivo' })).toBeTruthy();
    expect(screen.getByText('Pide que le paguen por fuera de Clover')).toBeTruthy();
    // Una grabación cortada no la ve nadie: no se ofrece mostrarla ni compartirla.
    expect(screen.getByText('La tiene Clover para revisarla. Nadie más la ve')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pedir que lo revisen' }).getAttribute('href')).toBe('/historial?seccion=soporte');
    expect(pistas.every((p) => p.readyState === 'ended')).toBe(true);
  });
});

describe('programar', () => {
  it('manda la hora de Colombia, y el no del servidor se queda en la pantalla', async () => {
    const r = repo();
    r.programarVivo = vi.fn().mockRejectedValueOnce(new ErrorRepositorio('invalido', 'Elige una hora con al menos 15 minutos de anticipación.', 'HORA_MUY_PRONTO')).mockResolvedValue(await r.obtenerVivo(ID));
    pintar(r, <ProgramarEnVivo />);
    await tocar('Programar');
    expect((await screen.findByRole('alert')).textContent).toContain('al menos 15 minutos');
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Hora de Colombia'), { target: { value: '20:30' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await tocar('Programar');
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith(`/rifas/${ID}`));
    expect(r.programarVivo).toHaveBeenLastCalledWith(ID, '2026-12-01T20:30:00-05:00');
  });
});

describe('en la rifa', () => {
  it('invita a salir, y es el único botón Trébol del resumen', async () => {
    const { container } = pintar(repo(), <PanelRifa />);
    expect(await screen.findByRole('heading', { name: 'Muestra el premio en vivo' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Salir en vivo' }).getAttribute('href')).toBe(`/rifas/${ID}/en-vivo`);
    expect(screen.getByRole('link', { name: 'Programarlo para otro día' }).getAttribute('href')).toBe(`/rifas/${ID}/en-vivo/programar`);
    // El «Crear» del menú es del marco y sale en todas.
    expect([...container.querySelectorAll('.cl-btn--compra:not(.rw-lado__crear)')].map((b) => b.textContent)).toEqual(['Salir en vivo']);
  });

  it('en vivo invita a volver; programado dice cuándo; si no puede, por qué', async () => {
    const r = repo();
    const base = await r.obtenerVivo(ID);
    r.obtenerVivo = () => Promise.resolve({ ...base, estado: 'en_vivo' });
    const a = pintar(r, <PanelRifa />);
    expect(await screen.findByRole('link', { name: 'Volver a tu en vivo' })).toBeTruthy();
    a.unmount();
    r.obtenerVivo = () => Promise.resolve({ ...base, estado: 'programado', programadoPara: '2026-12-05T19:00:00-05:00' });
    const b = pintar(r, <PanelRifa />);
    expect(await screen.findByText('Sábado 5 de diciembre · 7:00 p. m.')).toBeTruthy();
    b.unmount();
    r.obtenerVivo = () => Promise.resolve({ ...base, puede: false, porQueNo: { codigo: 'YA_ESTAS_EN_VIVO', texto: 'Ya estás en vivo en otra rifa.' } });
    pintar(r, <PanelRifa />);
    expect(await screen.findByText('Ya estás en vivo en otra rifa.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Salir en vivo' })).toBeNull();
  });
});

it('el reloj', () => {
  expect([0, 9, 760, 3725].map(reloj)).toEqual(['0:00', '0:09', '12:40', '1:02:05']);
});
