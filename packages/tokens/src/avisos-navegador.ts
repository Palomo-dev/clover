/**
 * Notificaciones del navegador para las dos webs. El permiso lo pide cada pantalla con su propio botón; esto hace lo que
 * sigue: en cuanto hay permiso y sesión, suscribe el navegador y se lo dice al servidor. El aviso lo pinta
 * `public/avisos-sw.js`, aunque la página esté cerrada.
 */
export type AppWeb = 'compradores' | 'rifadores';

export interface OpcionesAvisosNavegador {
  app: AppWeb;
  /** `GET /avisos/navegador`. null: el servidor no manda notificaciones a las webs. */
  llave: () => Promise<string | null>;
  /** `POST /usuarios/yo/dispositivos` con plataforma «web». */
  registrar: (token: string) => Promise<void>;
}

const TRABAJADOR = '/avisos-sw.js';

const aB64 = (b: ArrayBuffer | Uint8Array): string => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (t: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** En iPhone solo hay notificaciones si la web está puesta en la pantalla de inicio; por `http`, en ninguno. */
export const puedeRecibirAvisos = (): boolean => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Lo que guarda el servidor: a dónde escribirle a este navegador y con qué llave cifrar. */
export function tokenDe(s: PushSubscription, app: AppWeb): string | null {
  const [p, a] = [s.getKey('p256dh'), s.getKey('auth')];
  if (!p || !a) return null;
  return aB64(new TextEncoder().encode(JSON.stringify({ u: s.endpoint, p: aB64(p), a: aB64(a), app })));
}

async function suscribir({ app, llave, registrar }: OpcionesAvisosNavegador): Promise<void> {
  const suya = await llave();
  if (!suya) return;
  const sw = await navigator.serviceWorker.register(TRABAJADOR, { updateViaCache: 'none' });
  await navigator.serviceWorker.ready;
  let s = await sw.pushManager.getSubscription();
  // La de antes se hizo con otra llave: el servidor ya no le puede escribir.
  const conOtra = s?.options.applicationServerKey;
  if (s && conOtra && aB64(conOtra) !== suya) {
    await s.unsubscribe();
    s = null;
  }
  s ??= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(suya) });
  const token = tokenDe(s, app);
  if (token) await registrar(token);
}

/**
 * Se llama con la sesión abierta. Suscribe ya, si hay permiso, o apenas la persona lo dé. Devuelve cómo dejar de mirar.
 * Si falla no se dice nada: los avisos siguen dentro de Clover y se intenta otra vez la próxima vez que se abra.
 */
export function mantenerAvisos(opciones: OpcionesAvisosNavegador): () => void {
  if (!puedeRecibirAvisos()) return () => undefined;
  let vivo = true;
  let hecho = false;
  let estado: PermissionStatus | null = null;
  const mirar = () => {
    if (!vivo || hecho || Notification.permission !== 'granted') return;
    hecho = true;
    void suscribir(opciones).catch(() => {
      hecho = false;
    });
  };
  mirar();
  void navigator.permissions
    ?.query({ name: 'notifications' })
    .then((p) => {
      if (!vivo) return;
      estado = p;
      p.addEventListener('change', mirar);
    })
    .catch(() => undefined);
  // Por si el navegador no avisa cuando cambia el permiso.
  window.addEventListener('focus', mirar);
  return () => {
    vivo = false;
    estado?.removeEventListener('change', mirar);
    window.removeEventListener('focus', mirar);
  };
}
