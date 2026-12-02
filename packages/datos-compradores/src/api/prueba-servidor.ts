/**
 * Servidor falso para las pruebas del repositorio de API: responde por «MÉTODO /ruta» con cuerpos del contrato
 * y anota cada llamada (JSON o multipart). Solo para pruebas.
 */
import { crearRepositorioApi, type OpcionesApi } from './index';
import { crearRepositorioEjemplo } from '../ejemplo/repositorio';
import { ErrorDatos } from '../repositorio';

export interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
  autorizacion?: string;
}

export type Manejador = (l: Llamada) => { estado?: number; cuerpo: unknown };

/** Cuerpo de error de la API. */
export const errorApi = (codigo: string, mensaje: string, detalles: Record<string, unknown> = {}) => ({
  error: { codigo, mensaje, detalles },
});

export function servidor(rutas: Record<string, Manejador | { estado?: number; cuerpo: unknown }> = {}) {
  const llamadas: Llamada[] = [];
  const falso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada));
    const metodo = init?.method ?? 'GET';
    let cuerpo: unknown;
    if (typeof FormData !== 'undefined' && init?.body instanceof FormData) {
      const campos: Record<string, unknown> = {};
      for (const [k, v] of init.body.entries()) campos[k] = typeof v === 'string' ? v : { nombre: v.name, tipo: v.type, tamano: v.size };
      cuerpo = { formulario: campos };
    } else if (init?.body) cuerpo = JSON.parse(String(init.body));
    const encabezados = (init?.headers ?? {}) as Record<string, string>;
    const llamada: Llamada = {
      metodo,
      ruta: url.pathname,
      consulta: Object.fromEntries(url.searchParams.entries()),
      cuerpo,
      ...(encabezados.Authorization ? { autorizacion: encabezados.Authorization } : {}),
    };
    llamadas.push(llamada);
    const manejador = rutas[`${metodo} ${url.pathname}`];
    const r = !manejador
      ? { estado: 404, cuerpo: errorApi('NO_ENCONTRADO', `Sin ruta de prueba: ${metodo} ${url.pathname}`) }
      : typeof manejador === 'function'
        ? manejador(llamada)
        : manejador;
    return new Response(JSON.stringify(r.cuerpo), { status: r.estado ?? 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { fetch: falso, llamadas };
}

/** Repositorio de API contra el servidor falso, con sesión (token en memoria) y el de ejemplo como respaldo. */
export function repoDePrueba(
  rutas: Parameters<typeof servidor>[0] = {},
  opciones: Partial<OpcionesApi> & { sinSesion?: boolean; sinRespaldo?: boolean } = {},
) {
  const s = servidor(rutas);
  let token: string | null = opciones.sinSesion ? null : 'token-de-prueba';
  const { sinSesion: _s, sinRespaldo, ...resto } = opciones;
  const repo = crearRepositorioApi({
    baseUrl: 'http://api.prueba',
    fetch: s.fetch,
    EventSource: null,
    token: () => token,
    guardarToken: (t) => (token = t),
    ...(sinRespaldo ? {} : { respaldo: crearRepositorioEjemplo() }),
    ...resto,
  });
  return { repo, llamadas: s.llamadas, token: () => token };
}

/** El `ErrorDatos` con que rechaza una promesa. */
export async function errorDe(promesa: Promise<unknown>): Promise<ErrorDatos> {
  try {
    await promesa;
  } catch (e) {
    if (e instanceof ErrorDatos) return e;
    throw e;
  }
  throw new Error('Se esperaba un error');
}
