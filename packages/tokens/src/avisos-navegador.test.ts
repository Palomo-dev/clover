import { afterEach, describe, expect, it, vi } from 'vitest';
import { mantenerAvisos, tokenDe } from './avisos-navegador';

const LLAVE = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const bytes = (t: string): ArrayBuffer => new Uint8Array(Buffer.from(t, 'base64url')).buffer;
const leer = (t: string): unknown => JSON.parse(Buffer.from(t, 'base64url').toString());
const unRato = () => new Promise((r) => setTimeout(r, 5));

/** Un navegador de mentira: su permiso, lo que ya tenía suscrito y quién oye los cambios. */
function navegador(permiso: NotificationPermission, anterior?: string) {
  const oyentes: Record<string, () => void> = {};
  const nueva = (llave: string) => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/a+b/c',
    options: { applicationServerKey: bytes(llave) },
    getKey: (n: string) => new Uint8Array(n === 'auth' ? 16 : 65).fill(251).buffer,
    unsubscribe: vi.fn(async () => true),
  });
  let suya = anterior ? nueva(anterior) : null;
  const vieja = suya;
  const subscribe = vi.fn(async (o: { applicationServerKey: Uint8Array }) => (suya = nueva(Buffer.from(o.applicationServerKey).toString('base64url'))));
  const sw = { pushManager: { getSubscription: async () => suya, subscribe } };
  const Notificacion = { permission: permiso };
  vi.stubGlobal('Notification', Notificacion);
  vi.stubGlobal('PushManager', vi.fn());
  vi.stubGlobal('navigator', { serviceWorker: { register: vi.fn(async () => sw), ready: Promise.resolve(sw) }, permissions: { query: async () => ({ addEventListener: (_: string, f: () => void) => (oyentes.cambio = f), removeEventListener: () => undefined }) } });
  vi.stubGlobal('window', { Notification: Notificacion, PushManager: vi.fn(), addEventListener: (n: string, f: () => void) => (oyentes[n] = f), removeEventListener: () => undefined });
  return { subscribe, vieja, oyentes, dar: () => (Notificacion.permission = 'granted') };
}
afterEach(() => vi.unstubAllGlobals());

const montar = (llave: string | null = LLAVE) => {
  const registrar = vi.fn(async (_: string) => undefined);
  const pedirLlave = vi.fn(async () => llave);
  return { registrar, pedirLlave, parar: mantenerAvisos({ app: 'rifadores', llave: pedirLlave, registrar }) };
};

describe('notificaciones del navegador', () => {
  it('con permiso se suscribe y manda a dónde escribirle, sin caracteres que dañen una dirección', async () => {
    const n = navegador('granted');
    const { registrar } = montar();
    await unRato();
    expect(n.subscribe).toHaveBeenCalledOnce();
    const token = String(registrar.mock.calls[0]?.[0]);
    expect(token).toMatch(/^[\w-]+$/);
    expect(leer(token)).toMatchObject({ u: 'https://fcm.googleapis.com/fcm/send/a+b/c', app: 'rifadores' });
  });

  it('sin permiso no pide nada; apenas la persona lo da, se suscribe una sola vez', async () => {
    const n = navegador('default');
    const { registrar, pedirLlave } = montar();
    await unRato();
    expect(pedirLlave).not.toHaveBeenCalled();
    n.dar();
    n.oyentes.cambio?.();
    n.oyentes.focus?.();
    await unRato();
    expect(registrar).toHaveBeenCalledOnce();
  });

  it('usa la suscripción que ya tenía; si era de otra llave, la cambia', async () => {
    const igual = navegador('granted', LLAVE);
    montar();
    await unRato();
    expect(igual.subscribe).not.toHaveBeenCalled();
    const otra = navegador('granted', 'AAAA');
    montar();
    await unRato();
    expect(otra.vieja?.unsubscribe).toHaveBeenCalledOnce();
    expect(otra.subscribe).toHaveBeenCalledOnce();
  });

  it('si el servidor no manda notificaciones a la web, no suscribe; si ya salió, tampoco', async () => {
    const n = navegador('granted');
    const { registrar } = montar(null);
    await unRato();
    const d = navegador('default');
    const otro = montar();
    await unRato();
    otro.parar();
    d.dar();
    d.oyentes.focus?.();
    await unRato();
    expect([n.subscribe.mock.calls.length, registrar.mock.calls.length, otro.registrar.mock.calls.length]).toEqual([0, 0, 0]);
  });

  it('sin llaves del navegador no hay token', () => {
    expect(tokenDe({ endpoint: 'x', getKey: () => null } as unknown as PushSubscription, 'compradores')).toBeNull();
  });
});
