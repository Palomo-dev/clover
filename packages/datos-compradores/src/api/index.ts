/**
 * Repositorio contra el backend de Clover (contrato en `docs/api/openapi.json`, tipos en `./contrato`).
 *
 * - Lo que el contrato cubre en «listo» va a la API, con el mapeo de `./mapeo`.
 * - Lo que no cubre (lo social, el reclamo del premio, preguntas, chat, asistente, reclamos de soporte…)
 *   va al `respaldo` si se pasa uno (la app pasa el de ejemplo); si no, falla con `no_implementado`.
 *   `faltantes` dice qué métodos se delegan.
 * - Sesión: guarda el token de `POST /acceso/sesiones` con `guardarToken` y lo lee con `token`;
 *   sin esas opciones, en memoria. Las reservas sin sesión guardan su `token_reserva` en memoria.
 * - Disponibilidad en vivo: `conteos` con ETag (`304` reutiliza el último) y `suscribirConteos` con
 *   Server-Sent Events, que degrada a consultar `conteos` cada 15 s si no hay `EventSource` o la conexión falla.
 */
import {
  ErrorDatos,
  MAXIMO_NUMEROS_POR_CONSULTA,
  type BloqueNumeros,
  type BoletoConRifa,
  type CodigoError,
  type FiltroRifas,
  type RepositorioCompradores,
} from '../repositorio';
import type {
  CatalogoCategorias,
  Comprador,
  ConteosRifa,
  Cuenta,
  EventoLinea,
  Id,
  Numero,
  PreferenciasNotificacion,
  ResultadoPago,
  ResultadoSorteo,
  Rifador,
} from '../tipos';
import { MAXIMO_NUMEROS } from '../logica/reserva';
import { formatoCelular, limpiarCelular, tipoContacto, validarContacto } from '../logica/validaciones';
import { OPERACIONES, type ClaveOperacion, type ConteosEnVivo, type CuentaSalida, type NumerosRifa, type Operaciones, type TarjetaRifa } from './contrato';
import * as M from './mapeo';

export { OPERACIONES, RUTAS_PENDIENTES } from './contrato';
export * as mapeo from './mapeo';

/** Lo mínimo de un `EventSource` que usa `suscribirConteos` (el del navegador, el de Node o un polyfill). */
export interface FuenteEventos {
  addEventListener(tipo: string, oyente: (evento: { data?: unknown }) => void): void;
  onerror: ((evento: unknown) => void) | null;
  close(): void;
}

/** Constructor de `EventSource`. */
export type ConstructorFuenteEventos = new (url: string) => FuenteEventos;

export interface OpcionesApi {
  /** Dirección base de la API, p. ej. «http://127.0.0.1:8000». */
  baseUrl: string;
  /** Lee el token de la sesión (p. ej. de un almacén seguro). Sin esta opción, se guarda en memoria. */
  token?: () => string | null;
  /** Guarda el token que devuelve `POST /acceso/sesiones` (o `null` al cerrar sesión). */
  guardarToken?: (token: string | null) => void;
  /** Para pruebas o entornos sin `fetch` global. */
  fetch?: typeof fetch;
  /** Implementación para lo que el contrato no ofrece (la app pasa la de ejemplo). */
  respaldo?: RepositorioCompradores;
  /**
   * Fuera de ensayo: abre la pasarela real (vista web) y resuelve cuando la persona vuelve.
   * En ensayo la pasarela es simulada y la decide `pagar` con la ruta de ensayo del contrato.
   */
  abrirPasarela?: (url: string, referencia: string) => Promise<void>;
  /** Espera máxima por el resultado del pago, en milisegundos. Por defecto, 2 minutos. */
  esperaPagoMs?: number;
  /** Cada cuánto se consulta el resultado del pago, en milisegundos. Por defecto, 1.500. */
  intervaloPagoMs?: number;
  /**
   * `EventSource` para la disponibilidad en vivo. Por defecto, el global (navegador; en Node, con
   * `--experimental-eventsource`). `null` obliga a consultar `/conteos` (p. ej. en React Native sin polyfill).
   */
  EventSource?: ConstructorFuenteEventos | null;
  /** Cada cuánto se consulta `/conteos` cuando no hay eventos, en milisegundos. Por defecto, 15.000. */
  intervaloConteosMs?: number;
  /** Cuánto esperar para volver a intentar los eventos después de una falla, en milisegundos. Por defecto, 60.000. */
  reintentoEventosMs?: number;
}

export interface RepositorioApi extends RepositorioCompradores {
  readonly modo: 'api';
  /** Métodos que se delegan al respaldo (o fallan con `no_implementado` si no hay respaldo). */
  readonly faltantes: string[];
}

/** Métodos que el contrato no cubre en esta entrega del backend. */
const SIN_CONTRATO = [
  'abrirReclamo',
  'reclamoCuenta',
  'descubrir',
  'guardarRifa',
  'reclamo',
  'enviarVerificacion',
  'aceptarEntrega',
  'proponerEntrega',
  'subirDeclaracion',
  'confirmarRecibido',
  'seguir',
  'preguntas',
  'preguntar',
  'perfilComprador',
  'privacidad',
  'guardarPrivacidad',
  'bloquear',
  'desbloquear',
  'conversaciones',
  'conversacion',
  'mensajes',
  'enviarMensaje',
  'grupo',
  'crearGrupo',
  'reportar',
  'preguntarAsistente',
] as const satisfies readonly (keyof RepositorioCompradores)[];

type MetodoDelegado = (typeof SIN_CONTRATO)[number];

/** Forma de los códigos de rifa de la API («RF-00142»). */
const CODIGO_RIFA_API = /^RF-\d+$/;
/** Forma de los códigos públicos de usuario de la API («US-200005»): el id del rifador. */
const CODIGO_USUARIO_API = /^US-\d+$/;

/** Rutas de C4 que la primera ronda tenía como pendientes: se usan si están en «listo». */
export const RUTA_RANGO = 'GET /rifas/{codigo}/numeros/rango' satisfies ClaveOperacion;
export const RUTA_NUMERO = 'GET /rifas/{codigo}/numeros/{numero}' satisfies ClaveOperacion;

/** Si una ruta está en el contrato y en «listo». */
export function rutaLista(id: string): boolean {
  const info = (OPERACIONES as Record<string, { estado: string } | undefined>)[id];
  return info?.estado === 'listo';
}

/** Código del backend (estable, ver docs/api/ERRORES.md) → código del dominio. */
const CODIGOS_API: Record<string, CodigoError> = {
  NO_ENCONTRADO: 'no_encontrado',
  RIFA_NO_ENCONTRADA: 'no_encontrado',
  RESERVA_NO_ENCONTRADA: 'no_encontrado',
  PAGO_NO_ENCONTRADO: 'no_encontrado',
  BOLETO_NO_ENCONTRADO: 'no_encontrado',
  CODIGO_NO_ENCONTRADO: 'no_encontrado',
  SORTEO_NO_PROGRAMADO: 'no_encontrado',
  SORTEO_NO_ENCONTRADO: 'no_encontrado',
  DISPOSITIVO_NO_ENCONTRADO: 'no_encontrado',
  NO_AUTENTICADO: 'sin_sesion',
  TOKEN_RESERVA_REQUERIDO: 'sin_sesion',
  SIN_PERMISO: 'bloqueado',
  RIFADOR_NO_COMPRA: 'bloqueado',
  NUMEROS_NO_DISPONIBLES: 'no_disponible',
  RIFA_NO_EN_VENTA: 'no_disponible',
  VENTAS_CERRADAS: 'no_disponible',
  RESERVA_NO_ACTIVA: 'no_disponible',
  PAGO_EN_CURSO: 'no_disponible',
  SIN_NUMEROS: 'no_disponible',
  LIMITE_NUMEROS: 'no_disponible',
  RESERVA_VENCIDA: 'reserva_vencida',
  CODIGO_INCORRECTO: 'codigo_invalido',
  CODIGO_VENCIDO: 'codigo_invalido',
  CODIGO_INEXISTENTE: 'codigo_invalido',
  CODIGO_INVALIDO: 'codigo_invalido',
  NUMERO_FUERA_DE_RANGO: 'rango_invalido',
  RANGO_DEMASIADO_GRANDE: 'rango_invalido',
  RANGO_INCOMPLETO: 'rango_invalido',
  BLOQUES_DEMASIADOS: 'rango_invalido',
  DATOS_NOMINATIVOS: 'datos_nominativos',
  CUENTA_CON_BOLETOS: 'cuenta_con_boletos',
  CUENTA_CON_RIFAS: 'cuenta_con_rifas',
  DESTINO_EN_USO: 'destino_en_uso',
  DEMASIADAS_CONSULTAS: 'demasiadas_consultas',
  DEMASIADOS_INTENTOS: 'demasiadas_consultas',
  ESPERA_PARA_REENVIAR: 'demasiadas_consultas',
};

/** Código por estado HTTP, si el código del backend no está en la tabla. */
function codigoPorEstado(estado: number): CodigoError {
  switch (estado) {
    case 401:
      return 'sin_sesion';
    case 403:
      return 'bloqueado';
    case 404:
      return 'no_encontrado';
    case 409:
      return 'no_disponible';
    case 410:
      return 'reserva_vencida';
    case 429:
      return 'demasiadas_consultas';
    case 501:
      return 'no_implementado';
    default:
      return 'desconocido';
  }
}

/** `detalle` de un `ErrorDatos` que viene de la API. */
export interface DetalleErrorApi {
  estado: number;
  /** Código estable del backend («NUMEROS_NO_DISPONIBLES»). */
  codigoApi?: string;
  /** El mismo código estable del backend, con el nombre que usa la API (`error.codigo`). */
  codigo?: string;
  detalles?: Record<string, unknown>;
  /** En `no_disponible` de una reserva: los números que ya no estaban libres («0001»). */
  numeros?: string[];
}

/** Respuesta de error `{"error": {"codigo", "mensaje", "detalles"}}` → `ErrorDatos`. */
export function errorHttp(estado: number, cuerpo: unknown): ErrorDatos {
  const error = (cuerpo as { error?: { codigo?: unknown; mensaje?: unknown; detalles?: unknown } } | null)?.error;
  const codigoApi = typeof error?.codigo === 'string' ? error.codigo : undefined;
  const detalles =
    typeof error?.detalles === 'object' && error.detalles !== null ? (error.detalles as Record<string, unknown>) : {};
  const codigo = (codigoApi && CODIGOS_API[codigoApi]) || codigoPorEstado(estado);
  const mensaje =
    typeof error?.mensaje === 'string' ? error.mensaje : 'No pudimos completar la operación. Intenta de nuevo.';
  const detalle: DetalleErrorApi = { estado, detalles };
  if (codigoApi) {
    detalle.codigoApi = codigoApi;
    detalle.codigo = codigoApi;
  }
  if (codigoApi === 'NUMEROS_NO_DISPONIBLES' && detalles.estados && typeof detalles.estados === 'object') {
    detalle.numeros = Object.keys(detalles.estados);
  }
  return new ErrorDatos(codigo, mensaje, detalle);
}

function codigoApiDe(e: unknown): string | undefined {
  return e instanceof ErrorDatos ? (e.detalle as DetalleErrorApi | undefined)?.codigoApi : undefined;
}

type Consulta = Record<string, string | number | boolean | undefined>;

interface Peticion<K extends ClaveOperacion> {
  ruta?: Record<string, string | number>;
  consulta?: Consulta;
  cuerpo?: Operaciones[K]['cuerpo'];
  encabezados?: Record<string, string>;
}

interface Envio {
  consulta?: Consulta;
  cuerpo?: unknown;
  encabezados?: Record<string, string>;
}

const espera = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/** Lo que la API no guarda de las preferencias de C16: en memoria mientras dure la app. */
const PREFERENCIAS_LOCALES: M.PreferenciasLocales = { canales: true, correo: false };

export function crearRepositorioApi(opciones: OpcionesApi): RepositorioApi {
  const base = opciones.baseUrl.replace(/\/+$/, '');
  const hacerFetch: typeof fetch = opciones.fetch ?? ((entrada, init) => fetch(entrada, init));
  const respaldo = opciones.respaldo;

  // ---- Sesión ---------------------------------------------------------------------------------

  let tokenEnMemoria: string | null = null;
  const leerToken = (): string | null => opciones.token?.() ?? tokenEnMemoria;
  const guardarToken = (token: string | null) => {
    tokenEnMemoria = token;
    opciones.guardarToken?.(token);
  };

  /** Tokens de las reservas hechas sin sesión (`X-Token-Reserva`), solo en este dispositivo. */
  const tokensReserva = new Map<Id, string>();
  /** Minutos que dura una reserva (los dice `GET /rifas/{codigo}/numeros`). */
  let minutosReserva: number | undefined;
  /** Preferencias de C16 que la API no guarda (canales y correo). */
  let preferenciasLocales: M.PreferenciasLocales = { ...PREFERENCIAS_LOCALES };

  // ---- Peticiones -----------------------------------------------------------------------------

  function urlDe(ruta: string, consulta?: Consulta): string {
    const url = new URL(`${base}${ruta.startsWith('/') ? '' : '/'}${ruta}`);
    for (const [k, v] of Object.entries(consulta ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    return url.toString();
  }

  /** Hace la petición y devuelve la respuesta sin juzgarla. Sin red → `sin_conexion`. */
  async function enviar(metodo: string, ruta: string, init: Envio = {}) {
    const encabezados: Record<string, string> = { Accept: 'application/json', ...init.encabezados };
    if (init.cuerpo !== undefined) encabezados['Content-Type'] = 'application/json';
    const token = leerToken();
    if (token) encabezados.Authorization = `Bearer ${token}`;

    let respuesta: Response;
    try {
      respuesta = await hacerFetch(urlDe(ruta, init.consulta), {
        method: metodo,
        headers: encabezados,
        ...(init.cuerpo !== undefined ? { body: JSON.stringify(init.cuerpo) } : {}),
      });
    } catch (causa) {
      throw new ErrorDatos('sin_conexion', 'Sin conexión. Revisa tu internet e intenta de nuevo.', causa);
    }

    const texto = respuesta.status === 304 ? '' : await respuesta.text();
    let cuerpo: unknown = null;
    if (texto) {
      try {
        cuerpo = JSON.parse(texto);
      } catch {
        cuerpo = texto;
      }
    }
    return { respuesta, cuerpo, token };
  }

  /** Pide JSON a la API. Errores HTTP → `ErrorDatos`; sin red → `sin_conexion`. */
  async function pedir<T>(metodo: string, ruta: string, init: Envio = {}): Promise<T> {
    const { respuesta, cuerpo, token } = await enviar(metodo, ruta, init);
    if (!respuesta.ok) {
      // Un token que la API ya no acepta no sirve: se olvida.
      if (respuesta.status === 401 && token) guardarToken(null);
      throw errorHttp(respuesta.status, cuerpo);
    }
    return cuerpo as T;
  }

  function rutaDe<K extends ClaveOperacion>(clave: K, valores?: Record<string, string | number>): string {
    return OPERACIONES[clave].ruta.replace(/\{([^}]+)\}/g, (_, nombre: string) => {
      const valor = valores?.[nombre];
      if (valor === undefined) throw new ErrorDatos('desconocido', `Falta el parámetro «${nombre}» de ${clave}.`);
      return encodeURIComponent(String(valor));
    });
  }

  /** Llama una operación del contrato, con sus tipos de cuerpo y de respuesta. */
  function llamar<K extends ClaveOperacion>(clave: K, p: Peticion<K> = {}): Promise<Operaciones[K]['salida']> {
    return pedir(OPERACIONES[clave].metodo, rutaDe(clave, p.ruta), {
      ...(p.consulta ? { consulta: p.consulta } : {}),
      ...(p.cuerpo !== undefined ? { cuerpo: p.cuerpo } : {}),
      ...(p.encabezados ? { encabezados: p.encabezados } : {}),
    });
  }

  /** `X-Token-Reserva` de una reserva sin sesión. */
  const tokenDe = (id: Id): Record<string, string> => {
    const t = tokensReserva.get(id);
    return t ? { 'X-Token-Reserva': t } : {};
  };

  /** Para ver «tuyos» en la cuadrícula sin sesión: el contrato acepta un token; va el más reciente. */
  const tokenReciente = (): Record<string, string> => {
    const t = [...tokensReserva.values()].at(-1);
    return t ? { 'X-Token-Reserva': t } : {};
  };

  function exigirSesion(): void {
    if (!leerToken()) throw new ErrorDatos('sin_sesion', 'Inicia sesión para continuar.');
  }

  /** Recuerda una consulta que no cambia (entorno, categorías); si falla, se vuelve a intentar. */
  function unaVez<T>(pedirla: () => Promise<T>): () => Promise<T> {
    let promesa: Promise<T> | null = null;
    return () => {
      promesa ??= pedirla().catch((e: unknown) => {
        promesa = null;
        throw e;
      });
      return promesa;
    };
  }
  const entorno = unaVez(() => llamar('GET /entorno'));
  const catalogoCategorias = unaVez(async () => M.catalogoCategoriasDe(await llamar('GET /categorias/catalogo')));
  /** La lista única, o `null` si no se pudo leer (el mapeo usa entonces lo que trae cada respuesta). */
  const catalogoOpcional = (): Promise<CatalogoCategorias | null> => catalogoCategorias().catch(() => null);

  // ---- Delegación -----------------------------------------------------------------------------

  const faltantes: string[] = [...SIN_CONTRATO];
  if (!rutaLista(RUTA_RANGO)) faltantes.push('numeros');
  if (!rutaLista(RUTA_NUMERO)) faltantes.push('buscarNumero');

  /** Llama al respaldo, o falla con `no_implementado` si no hay. */
  function delegar<K extends keyof RepositorioCompradores>(metodo: K, args: unknown[]): Promise<never> {
    if (!respaldo) return Promise.reject(new ErrorDatos('no_implementado', `Falta en la API: ${metodo}`));
    return (respaldo[metodo] as (...a: unknown[]) => Promise<never>).apply(respaldo, args);
  }

  const delegados = Object.fromEntries(
    SIN_CONTRATO.map((m) => [m, (...args: unknown[]) => delegar(m, args)]),
  ) as unknown as Pick<RepositorioCompradores, MetodoDelegado>;

  /** Lo delegado (chat, canal, asistente…) nombra rifas y rifadores del respaldo: esos se leen allí. */
  const rifaDelRespaldo = (id: Id) => !CODIGO_RIFA_API.test(id) && respaldo !== undefined;
  const rifadorDelRespaldo = (id: Id) => !CODIGO_USUARIO_API.test(id) && respaldo !== undefined;

  // ---- Rifas ----------------------------------------------------------------------------------

  async function resultadoConfirmado(codigo: string): Promise<ResultadoSorteo | undefined> {
    try {
      return M.resultadoDe(await llamar('GET /rifas/{codigo}/resultado', { ruta: { codigo } })) ?? undefined;
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return undefined;
      throw e;
    }
  }

  /** Rifadores vistos en las fichas: C1 pide el de cada tarjeta y así no se pide otra ficha. */
  const rifadoresVistos = new Map<Id, { rifador: Rifador; en: number }>();

  async function rifaCompleta(codigo: string) {
    const [ficha, catalogo] = await Promise.all([llamar('GET /rifas/{codigo}', { ruta: { codigo } }), catalogoOpcional()]);
    const resultado = M.estadoRifaDe(ficha.estado) === 'sorteada' ? await resultadoConfirmado(codigo) : undefined;
    const rifa = M.rifaDe(ficha, resultado, catalogo);
    const rifador = M.rifadorDe(ficha.rifador, ficha.rifador_id);
    if (rifador.id) rifadoresVistos.set(rifador.id, { rifador, en: Date.now() });
    return { rifa, rifador };
  }

  /** Recuerda las fichas pedidas durante una misma llamada (p. ej. varios boletos de una rifa). */
  function memoRifas() {
    const memo = new Map<string, ReturnType<typeof rifaCompleta>>();
    return (codigo: string) => {
      let r = memo.get(codigo);
      if (!r) {
        r = rifaCompleta(codigo);
        memo.set(codigo, r);
      }
      return r;
    };
  }

  /** Todas las páginas de un listado (100 por página, hasta 50 páginas). */
  async function todasLasPaginas<T>(
    pagina: (n: number) => Promise<{ elementos: T[]; paginas?: number | undefined; total?: number | undefined }>,
  ): Promise<T[]> {
    const salida: T[] = [];
    for (let n = 1; n <= 50; n++) {
      const { elementos, paginas, total } = await pagina(n);
      salida.push(...elementos);
      const fin = paginas !== undefined ? n >= paginas : total !== undefined ? salida.length >= total : true;
      if (fin || elementos.length === 0) break;
    }
    return salida;
  }

  function catalogo(consulta: Consulta): Promise<TarjetaRifa[]> {
    return todasLasPaginas(async (pagina) => {
      const c = await llamar('GET /rifas', { consulta: { ...consulta, pagina, por_pagina: 100 } });
      return { elementos: c.items, paginas: c.paginas, total: c.total };
    });
  }

  let catalogoReciente: { en: number; promesa: Promise<TarjetaRifa[]> } | null = null;
  /** Tarjetas del catálogo de un rifador («US-…»). No hay ruta pública del rifador (C19): sale del catálogo. */
  async function tarjetasDeRifador(id: Id): Promise<TarjetaRifa[]> {
    // C1 pide el rifador de cada tarjeta: el catálogo completo se recuerda 30 s para no pedirlo una vez por tarjeta.
    if (!catalogoReciente || Date.now() - catalogoReciente.en > 30_000) {
      const promesa = catalogo({});
      catalogoReciente = { en: Date.now(), promesa };
      promesa.catch(() => (catalogoReciente = null));
    }
    return (await catalogoReciente.promesa).filter((t) => (t.rifador_id ?? t.rifador.id) === id);
  }

  // ---- Números --------------------------------------------------------------------------------

  /** Disponibilidad con los bloques del servidor; con `desde`, `hasta` y `tamano_bloque`, en cualquier nivel. */
  async function numerosDeRifa(codigo: string, consulta?: Consulta): Promise<NumerosRifa> {
    const n = await llamar('GET /rifas/{codigo}/numeros', {
      ruta: { codigo },
      ...(consulta ? { consulta } : {}),
      encabezados: tokenReciente(),
    });
    minutosReserva = n.reserva_minutos;
    return n;
  }

  // ---- Disponibilidad en vivo -----------------------------------------------------------------

  /** Últimos conteos de cada rifa con su ETag (para `If-None-Match`). */
  const ultimosConteos = new Map<string, { etag: string | null; conteos: ConteosRifa }>();

  /** `GET /rifas/{codigo}/conteos` con ETag: si responde 304, reutiliza los últimos. */
  async function conteosEnVivo(codigo: string): Promise<ConteosRifa> {
    const previo = ultimosConteos.get(codigo);
    const encabezados: Record<string, string> = previo?.etag ? { 'If-None-Match': previo.etag } : {};
    const { respuesta, cuerpo } = await enviar('GET', rutaDe('GET /rifas/{codigo}/conteos', { codigo }), { encabezados });
    if (respuesta.status === 304 && previo) return previo.conteos;
    if (!respuesta.ok) throw errorHttp(respuesta.status, cuerpo);
    const conteos = M.conteosDe(cuerpo as ConteosEnVivo);
    ultimosConteos.set(codigo, { etag: respuesta.headers.get('ETag'), conteos });
    return conteos;
  }

  function suscribirEnVivo(codigo: string, alCambiar: (c: ConteosRifa) => void, alError?: (e: unknown) => void): () => void {
    const Fuente: ConstructorFuenteEventos | null =
      opciones.EventSource === undefined
        ? ((globalThis as { EventSource?: ConstructorFuenteEventos }).EventSource ?? null)
        : opciones.EventSource;
    const intervalo = opciones.intervaloConteosMs ?? 15_000;
    const reintento = opciones.reintentoEventosMs ?? 60_000;
    const url = urlDe(rutaDe('GET /rifas/{codigo}/numeros/eventos', { codigo }));

    let activa = true;
    let fuente: FuenteEventos | null = null;
    let sondeo: ReturnType<typeof setInterval> | null = null;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let ultimaVersion: number | null = null;

    const emitir = (c: ConteosRifa) => {
      if (!activa || c.version === ultimaVersion) return;
      ultimaVersion = c.version;
      alCambiar(c);
    };
    const avisarError = (e: unknown) => {
      if (activa) alError?.(e);
    };

    const consultar = () => {
      conteosEnVivo(codigo).then(emitir, avisarError);
    };
    const iniciarSondeo = () => {
      if (sondeo || !activa) return;
      consultar();
      sondeo = setInterval(consultar, intervalo);
    };
    const detenerSondeo = () => {
      if (sondeo) clearInterval(sondeo);
      sondeo = null;
    };
    const cerrarFuente = () => {
      if (!fuente) return;
      fuente.onerror = null;
      fuente.close();
      fuente = null;
    };

    /** Sin eventos: consulta cada `intervalo` y vuelve a intentar los eventos después. */
    const degradar = () => {
      cerrarFuente();
      iniciarSondeo();
      if (Fuente && activa && !espera) {
        espera = setTimeout(() => {
          espera = null;
          conectar();
        }, reintento);
      }
    };

    function conectar(): void {
      if (!activa) return;
      if (!Fuente) {
        iniciarSondeo();
        return;
      }
      cerrarFuente();
      let f: FuenteEventos;
      try {
        f = new Fuente(url);
      } catch {
        degradar();
        return;
      }
      fuente = f;
      f.addEventListener('conteos', (evento) => {
        if (fuente !== f) return;
        let c: ConteosRifa;
        try {
          c = M.conteosDe(JSON.parse(String(evento.data)) as ConteosEnVivo);
        } catch (e) {
          avisarError(e);
          return;
        }
        // Los eventos llegan: ya no hace falta consultar.
        detenerSondeo();
        const previo = ultimosConteos.get(codigo);
        if (!previo || previo.conteos.version !== c.version) ultimosConteos.set(codigo, { etag: null, conteos: c });
        emitir(c);
      });
      // El servidor cierra cada 5 minutos con `event: fin`: se vuelve a conectar enseguida.
      f.addEventListener('fin', () => {
        if (fuente !== f) return;
        cerrarFuente();
        conectar();
      });
      f.onerror = () => {
        if (fuente === f) degradar();
      };
    }

    conectar();
    return () => {
      activa = false;
      cerrarFuente();
      detenerSondeo();
      if (espera) clearTimeout(espera);
      espera = null;
    };
  }

  // ---- Reservas y pago ------------------------------------------------------------------------

  async function asociar(id: Id) {
    const detalle = await llamar('POST /reservas/{reserva_id}/asociacion', {
      ruta: { reserva_id: id },
      encabezados: tokenDe(id),
    });
    tokensReserva.delete(id);
    return detalle;
  }

  /** Consulta el resultado de la compra hasta que sea definitivo (C7 o C8). */
  async function esperarResultado(id: Id, referencia: string): Promise<ResultadoPago> {
    const limite = Date.now() + (opciones.esperaPagoMs ?? 120_000);
    for (;;) {
      const r = await llamar('GET /reservas/{reserva_id}/resultado', { ruta: { reserva_id: id }, encabezados: tokenDe(id) });
      const resultado = M.resultadoPagoDe(r, referencia);
      if (resultado) return resultado;
      if (Date.now() >= limite) {
        // El dominio no tiene «confirmando tu pago»: se avisa con el texto de la API (ver BRECHAS-api.md).
        throw new ErrorDatos('desconocido', r.textos[0] ?? r.titulo, { tipo: r.tipo, referencia: r.referencia_intento });
      }
      await espera(opciones.intervaloPagoMs ?? 1500);
    }
  }

  // ---- Cuenta ---------------------------------------------------------------------------------

  async function cuentaApi(): Promise<{ salida: CuentaSalida; comprador: Comprador }> {
    exigirSesion();
    const [salida, catalogo] = await Promise.all([llamar('GET /usuarios/yo/cuenta'), catalogoOpcional()]);
    return { salida, comprador: M.compradorDeCuenta(salida, catalogo) };
  }

  /** Comprador de una respuesta con la cuenta (PATCH, confirmar contacto); la lista única se pide a la par. */
  async function compradorDeSalida(pedirla: () => Promise<CuentaSalida>): Promise<Comprador> {
    const catalogo = catalogoOpcional();
    return M.compradorDeCuenta(await pedirla(), await catalogo);
  }

  /** El correo y el celular no cambian con `actualizarCuenta`: piden código (C16). */
  const contactoConCodigo = (campo: 'correo' | 'celular') =>
    new ErrorDatos('desconocido', `Para cambiar tu ${campo} te enviamos un código al ${campo} nuevo.`, {
      campo,
      usar: 'pedirCambioContacto',
    });

  /** Canal y destino de un correo o celular nuevo; error con el texto de la validación. */
  function contactoDe(nuevo: string): { canal: 'correo' | 'celular'; destino: string } {
    const error = validarContacto(nuevo);
    const canal = tipoContacto(nuevo);
    if (error || !canal) throw new ErrorDatos('desconocido', error ?? 'Escribe un correo o un celular.');
    return { canal, destino: canal === 'celular' ? limpiarCelular(nuevo) : nuevo.trim() };
  }

  // ---- Repositorio ----------------------------------------------------------------------------

  const repo: RepositorioApi = {
    modo: 'api',
    faltantes,
    ...delegados,

    /**
     * C21 Mi perfil: el perfil propio sale de la cuenta de la API (alias, ciudad, intereses).
     * El de otra persona (C22) sigue en el respaldo: el contrato no tiene perfiles públicos de compradores.
     */
    async perfilComprador(id: Id) {
      if (leerToken()) {
        let yo: Comprador | null = null;
        try {
          yo = (await cuentaApi()).comprador;
        } catch {
          yo = null;
        }
        if (yo && (yo.id === id || yo.alias === id)) {
          return {
            id: yo.id,
            alias: yo.alias,
            iniciales: `${yo.nombre.charAt(0)}${yo.apellido.charAt(0)}`.toUpperCase(),
            ciudad: yo.ciudad || undefined,
            intereses: yo.intereses,
            siguiendo: [],
            premios: [],
            aceptaMensajes: true,
          };
        }
      }
      return delegar('perfilComprador', [id]);
    },

    // Sesión y cuenta -----------------------------------------------------------------------------

    async sesion() {
      if (!leerToken()) return null;
      try {
        return (await cuentaApi()).comprador;
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'sin_sesion') return null;
        throw e;
      }
    },

    async enviarCodigo(contacto) {
      const error = validarContacto(contacto);
      const canal = tipoContacto(contacto);
      if (error || !canal) throw new ErrorDatos('desconocido', error ?? 'Escribe un correo o un celular.');
      const r = await llamar('POST /acceso/codigos', { cuerpo: { canal, destino: contacto.trim() } });
      return { enviadoA: canal === 'celular' ? formatoCelular(r.destino.replace(/^\+57/, '')) : r.destino };
    },

    async verificarCodigo(contacto, codigo) {
      const canal = tipoContacto(contacto);
      if (!canal) throw new ErrorDatos('desconocido', 'Escribe un correo o un celular.');
      const s = await llamar('POST /acceso/sesiones', {
        cuerpo: { canal, destino: contacto.trim(), codigo: codigo.replace(/\D/g, ''), app: 'compradores' },
      });
      guardarToken(s.token);
      // «Existe» = puede seguir sin el paso 3 de C5 (sus datos ya están completos).
      return { existe: s.usuario.datos_completos };
    },

    async registrar(datos) {
      exigirSesion();
      return M.compradorDe(await llamar('PUT /usuarios/yo/datos', { cuerpo: M.datosCompradorDe(datos) }));
    },

    async cerrarSesion() {
      try {
        if (leerToken()) await llamar('DELETE /acceso/sesiones/actual');
      } finally {
        guardarToken(null);
      }
    },

    async cuenta(): Promise<Cuenta> {
      const { salida, comprador } = await cuentaApi();
      // C16: datos y preferencias salen de la API. El permiso del teléfono y los reclamos de soporte
      // (que el contrato aún no tiene) salen del respaldo; sin respaldo, los valores iniciales.
      const otros = respaldo ? await respaldo.cuenta().catch(() => null) : null;
      return {
        comprador,
        notificaciones: M.preferenciasDe(salida.preferencias, preferenciasLocales),
        permisoNotificaciones: otros?.permisoNotificaciones ?? 'sin_preguntar',
        reclamos: otros?.reclamos ?? [],
      };
    },

    async guardarNotificaciones(prefs: PreferenciasNotificacion) {
      exigirSesion();
      await llamar('PUT /usuarios/yo/notificaciones', { cuerpo: M.preferenciasApi(prefs) });
      preferenciasLocales = { canales: prefs.canales, correo: prefs.correo };
    },

    async actualizarCuenta(datos) {
      const actual = datos.correo !== undefined || datos.celular !== undefined ? (await cuentaApi()).comprador : null;
      if (actual && datos.correo !== undefined && datos.correo.trim().toLowerCase() !== actual.correo.toLowerCase()) {
        throw contactoConCodigo('correo');
      }
      if (actual && datos.celular !== undefined && limpiarCelular(datos.celular) !== limpiarCelular(actual.celular)) {
        throw contactoConCodigo('celular');
      }
      const cuerpo = {
        ...(datos.alias !== undefined ? { alias: datos.alias.trim() } : {}),
        ...(datos.nombre !== undefined ? { nombres: datos.nombre.trim() } : {}),
        ...(datos.apellido !== undefined ? { apellidos: datos.apellido.trim() } : {}),
        ...(datos.ciudad !== undefined ? { ciudad: datos.ciudad.trim() } : {}),
      };
      if (Object.keys(cuerpo).length === 0) return actual ?? (await cuentaApi()).comprador;
      exigirSesion();
      return compradorDeSalida(() => llamar('PATCH /usuarios/yo', { cuerpo }));
    },

    async pedirCambioContacto(nuevo) {
      exigirSesion();
      const r = await llamar('POST /usuarios/yo/contacto', { cuerpo: contactoDe(nuevo) });
      return { enviadoA: r.canal === 'celular' ? formatoCelular(r.destino.replace(/^\+57/, '')) : r.destino };
    },

    async confirmarCambioContacto(nuevo, codigo) {
      exigirSesion();
      return compradorDeSalida(() =>
        llamar('POST /usuarios/yo/contacto/confirmacion', {
          cuerpo: { ...contactoDe(nuevo), codigo: codigo.replace(/\D/g, '') },
        }),
      );
    },

    async eliminarCuenta() {
      exigirSesion();
      await llamar('DELETE /usuarios/yo');
      // La API desactiva la cuenta: la sesión ya no sirve.
      guardarToken(null);
    },

    // Descubrir e intereses -----------------------------------------------------------------------

    async guardarIntereses(categorias) {
      // Con sesión, en la cuenta (con los códigos de grupo de la lista única); el respaldo los usa en Descubrir.
      if (leerToken()) {
        const { grupos } = await catalogoCategorias();
        const codigos = categorias.map((c) => grupos.find((g) => g.nombre === c || g.codigo === c)?.codigo ?? c);
        await llamar('PATCH /usuarios/yo', { cuerpo: { intereses: [...new Set(codigos)] } });
      } else if (!respaldo) throw new ErrorDatos('sin_sesion', 'Inicia sesión para continuar.');
      if (respaldo) await respaldo.guardarIntereses(categorias);
    },

    // Catálogo y ficha ----------------------------------------------------------------------------

    catalogoCategorias: () => catalogoCategorias(),

    async rifas(filtro: FiltroRifas = {}) {
      // El servidor filtra y ordena todo (grupo, categorías, tramo, orden); la tarjeta ya trae lo de la rifa.
      return (await catalogo(M.consultaCatalogo(filtro))).map(M.rifaDeTarjeta);
    },

    rifa: (id) => (rifaDelRespaldo(id) && respaldo ? respaldo.rifa(id) : rifaCompleta(id)),

    async comprobantes(rifaId) {
      const g = await llamar('GET /rifas/{codigo}/garantias', { ruta: { codigo: rifaId } });
      return g.filas.map(M.comprobanteDe);
    },

    // Compra --------------------------------------------------------------------------------------

    async bloques(rifaId, rango, tamano) {
      if (tamano !== undefined && (!Number.isInteger(tamano) || tamano < 1)) {
        throw new ErrorDatos('rango_invalido', 'El tamaño del bloque debe ser un entero positivo.', { tamano });
      }
      if (rango && (!Number.isInteger(rango.desde) || !Number.isInteger(rango.hasta) || rango.desde < 0 || rango.hasta < rango.desde)) {
        throw new ErrorDatos('rango_invalido', 'El rango no es válido.', { rango });
      }
      // Sin rango: bloques de 100 (hasta 10.000 números) o de 1.000. Con rango: la décima parte del rango.
      let t = tamano;
      if (t === undefined && rango) t = 10 ** Math.max(0, String(rango.hasta - rango.desde + 1).length - 2);
      if (rango && t !== undefined && Math.ceil((rango.hasta - rango.desde + 1) / t) > MAXIMO_NUMEROS_POR_CONSULTA) {
        throw new ErrorDatos('rango_invalido', 'Son demasiados bloques. Usa bloques más grandes.', { tamano });
      }
      const consulta: Consulta = rango ? { desde: rango.desde, hasta: rango.hasta } : {};
      if (t !== undefined) consulta.tamano_bloque = t;
      let n = await numerosDeRifa(rifaId, consulta);
      if (!rango && tamano === undefined) {
        // La rifa entera, con el tamaño por defecto del dominio.
        const porDefecto = n.conteos.emitidos <= 10000 ? 100 : 1000;
        if (n.tamano_bloque !== porDefecto) n = await numerosDeRifa(rifaId, { tamano_bloque: porDefecto });
      }
      const cifras = M.cifrasRifa(n.conteos.emitidos);
      return n.bloques.map((x) => {
        const b: BloqueNumeros = {
          desde: M.textoNumero(x.desde, cifras),
          hasta: M.textoNumero(x.hasta, cifras),
          disponibles: x.disponibles,
          reservados: x.reservados,
          vendidos: x.vendidos,
          tuyos: n.mios.filter((m) => m >= x.desde && m <= x.hasta).length,
        };
        // Lo tuyo va aparte: la API lo cuenta como vendido o reservado.
        const deVendidos = Math.min(b.tuyos, b.vendidos);
        b.vendidos -= deVendidos;
        b.reservados = Math.max(0, b.reservados - (b.tuyos - deVendidos));
        return b;
      });
    },

    async numeros(rifaId, rango) {
      if (rango.hasta - rango.desde + 1 > MAXIMO_NUMEROS_POR_CONSULTA) {
        throw new ErrorDatos('rango_invalido', `Puedes pedir hasta ${MAXIMO_NUMEROS_POR_CONSULTA} números por consulta.`, {
          rango,
        });
      }
      if (!Number.isInteger(rango.desde) || !Number.isInteger(rango.hasta) || rango.desde < 0 || rango.hasta < rango.desde) {
        throw new ErrorDatos('rango_invalido', 'El rango no es válido.', { rango });
      }
      if (!rutaLista(RUTA_RANGO)) return delegar('numeros', [rifaId, rango]);
      const salida = await llamar(RUTA_RANGO, {
        ruta: { codigo: rifaId },
        consulta: { desde: rango.desde, hasta: rango.hasta },
        encabezados: tokenReciente(),
      });
      const cifras = Math.max(4, ...salida.numeros.map((x) => x.texto.length));
      return salida.numeros.map((x): Numero => M.numeroDe(x, cifras));
    },

    async buscarNumero(rifaId, numero) {
      if (rutaLista(RUTA_NUMERO)) {
        const b = await llamar(RUTA_NUMERO, {
          ruta: { codigo: rifaId, numero: M.enteroDeNumero(numero) },
          encabezados: tokenReciente(),
        });
        return { numero: b.texto, estado: M.estadoNumeroDe(b) };
      }
      return delegar('buscarNumero', [rifaId, numero]);
    },

    async alAzar(rifaId, cantidadPedida, excluir = []) {
      if (!Number.isInteger(cantidadPedida) || cantidadPedida < 1 || cantidadPedida > MAXIMO_NUMEROS) {
        throw new ErrorDatos('rango_invalido', `Elige entre 1 y ${MAXIMO_NUMEROS} números.`, { cantidad: cantidadPedida });
      }
      // El servidor elige entre los libres y no reserva nada.
      const fuera = [...new Set(excluir.map(M.enteroDeNumero))];
      const r = await llamar('GET /rifas/{codigo}/numeros/azar', {
        ruta: { codigo: rifaId },
        consulta: { cantidad: cantidadPedida, ...(fuera.length > 0 ? { excluir: fuera.join(',') } : {}) },
      });
      return r.numeros_texto;
    },

    conteos: (rifaId) => (rifaDelRespaldo(rifaId) && respaldo ? respaldo.conteos(rifaId) : conteosEnVivo(rifaId)),

    suscribirConteos(rifaId, alCambiar, alError) {
      if (rifaDelRespaldo(rifaId) && respaldo) return respaldo.suscribirConteos(rifaId, alCambiar, alError);
      return suscribirEnVivo(rifaId, alCambiar, alError);
    },

    async reservar(rifaId, numeros) {
      const enteros = [...new Set(numeros.map(M.enteroDeNumero))];
      if (enteros.length === 0) throw new ErrorDatos('no_disponible', 'Elige al menos un número.', { numeros: [] });
      const r = await llamar('POST /rifas/{codigo}/reservas', { ruta: { codigo: rifaId }, cuerpo: { numeros: enteros } });
      // Sin sesión, la API entrega el token de la reserva una sola vez.
      if (r.token_reserva) tokensReserva.set(r.id, r.token_reserva);
      return M.reservaDeCreada(r, minutosReserva);
    },

    async reserva(id) {
      const r = await llamar('GET /reservas/{reserva_id}', { ruta: { reserva_id: id }, encabezados: tokenDe(id) });
      if (r.estado === 'vencida') throw new ErrorDatos('reserva_vencida', 'Tu reserva venció.', { estado: 200 });
      return M.reservaDeDetalle(r, minutosReserva);
    },

    async asociarReserva(id) {
      exigirSesion();
      return M.reservaDeDetalle(await asociar(id), minutosReserva);
    },

    async liberarReserva(id) {
      // Una reserva pagada, cancelada (pago rechazado) o vencida ya no se puede liberar: se pregunta antes
      // para no pedir un DELETE que la API responde con 409 (y que el navegador anota como error de consola).
      let vigente = true;
      try {
        vigente = (await llamar('GET /reservas/{reserva_id}', { ruta: { reserva_id: id }, encabezados: tokenDe(id) })).vigente;
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') vigente = false;
      }
      if (vigente) {
        try {
          await llamar('DELETE /reservas/{reserva_id}', { ruta: { reserva_id: id }, encabezados: tokenDe(id) });
        } catch (e) {
          // Como en el de ejemplo: liberar una reserva que ya no está activa no es un error.
          const codigo = codigoApiDe(e);
          if (codigo !== 'RESERVA_NO_ACTIVA' && codigo !== 'RESERVA_VENCIDA') throw e;
        }
      }
      tokensReserva.delete(id);
    },

    async pagar(reservaId, medio, opcionesPago = {}) {
      exigirSesion();
      try {
        // Pagar pide que la reserva sea de la cuenta: si se hizo sin sesión, se asocia primero.
        if (tokensReserva.has(reservaId)) await asociar(reservaId);
        let referencia: string;
        let url: string | null = null;
        try {
          const p = await llamar('POST /reservas/{reserva_id}/pagos', { ruta: { reserva_id: reservaId }, cuerpo: { medio } });
          referencia = p.referencia;
          url = p.url_pasarela;
        } catch (e) {
          // Si ya había un pago en curso, se sigue con ese.
          const d = e instanceof ErrorDatos ? (e.detalle as DetalleErrorApi | undefined) : undefined;
          const previa = d?.detalles?.referencia;
          if (d?.codigoApi !== 'PAGO_EN_CURSO' || typeof previa !== 'string') throw e;
          referencia = previa;
        }
        if ((await entorno()).es_ensayo) {
          // Pasarela simulada del contrato: quien paga decide el final del pago.
          await llamar('POST /ensayo/pasarela/{referencia}/resultado', {
            ruta: { referencia },
            cuerpo: { resultado: opcionesPago.simularRechazo ? 'rechazado' : 'aprobado' },
          });
        } else if (opcionesPago.simularRechazo) {
          throw new ErrorDatos('no_implementado', 'El rechazo simulado solo existe en el entorno de ensayo.');
        } else if (url && opciones.abrirPasarela) {
          await opciones.abrirPasarela(url, referencia);
        }
        return await esperarResultado(reservaId, referencia);
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') return { estado: 'reserva_vencida' };
        throw e;
      }
    },

    // Boletos y premio ----------------------------------------------------------------------------

    async boletos() {
      exigirSesion();
      const grupos = await todasLasPaginas(async (pagina) => {
        const m = await llamar('GET /boletos', { consulta: { pagina, por_pagina: 100 } });
        return { elementos: m.items, paginas: m.paginas, total: m.total };
      });
      // Cada boleto ya trae código, fecha de compra, valor y titular: no se pide su detalle.
      // La rifa completa (premio, garantías, resultado) sale de su ficha, una vez por rifa.
      const memo = memoRifas();
      const salida: BoletoConRifa[] = [];
      for (const g of grupos) {
        const { rifa, rifador } = await memo(g.rifa.codigo);
        for (const b of g.boletos) salida.push({ boleto: M.boletoDeLista(b, g), rifa, rifador });
      }
      return salida;
    },

    async boleto(id) {
      exigirSesion();
      const d = await llamar('GET /boletos/{boleto_id}', { ruta: { boleto_id: id } });
      const { rifa, rifador } = await rifaCompleta(d.talon.rifa_codigo);
      const salida: BoletoConRifa = { boleto: M.boletoDeDetalle(d), rifa, rifador };
      // El detalle ya trae la línea de tiempo (con fecha ISO en los pasos que la tienen; los pendientes sin
      // fecha van con ''): C10 no tiene que pedir otra vez la ficha para armarla.
      if (d.linea_tiempo.length > 0) salida.linea = d.linea_tiempo.map(M.eventoDe);
      return salida;
    },

    /**
     * Línea de tiempo de la rifa (C10), armada con la ficha: el contrato la trae por boleto (C10) y en el
     * verificador (C15), no por rifa. No hay fecha de entrega del premio: va la del sorteo y queda sin hacer.
     */
    async lineaTiempo(rifaId): Promise<EventoLinea[]> {
      const { rifa } = await rifaCompleta(rifaId);
      const cerrada = rifa.estado !== 'en_venta' || (rifa.cierreVentas !== '' && Date.now() >= Date.parse(rifa.cierreVentas));
      return [
        { fecha: rifa.cierreVentas, titulo: 'Cierre de ventas', hecho: cerrada },
        { fecha: rifa.fechaSorteo, titulo: 'Sorteo', hecho: rifa.estado === 'sorteada' },
        { fecha: rifa.resultado?.confirmadoEn ?? rifa.fechaSorteo, titulo: 'Resultado', hecho: rifa.resultado !== undefined },
        { fecha: rifa.fechaSorteo, titulo: 'Entrega del premio', hecho: false },
      ];
    },

    async resultado(rifaId) {
      const r = await resultadoConfirmado(rifaId);
      if (!r) throw new ErrorDatos('no_encontrado', 'Esta rifa todavía no tiene resultado.');
      return r;
    },

    // Rifadores (C19) ------------------------------------------------------------------------------
    // El id es el código público de la API («US-200005»). No hay ruta pública del rifador: sale de la
    // ficha de una de sus rifas en venta (recordada 5 minutos); sin rifas en venta, se delega.

    async rifador(id) {
      if (rifadorDelRespaldo(id)) return delegar('rifador', [id]);
      const visto = rifadoresVistos.get(id);
      if (visto && Date.now() - visto.en < 300_000) return visto.rifador;
      const [primera] = await tarjetasDeRifador(id);
      if (!primera) return delegar('rifador', [id]);
      return (await rifaCompleta(primera.codigo)).rifador;
    },

    async rifasDeRifador(id) {
      if (rifadorDelRespaldo(id)) return delegar('rifasDeRifador', [id]);
      const tarjetas = await tarjetasDeRifador(id);
      if (tarjetas.length === 0) return delegar('rifasDeRifador', [id]);
      // Las rifas pasadas no están en el contrato (solo las que están en venta).
      return { activas: tarjetas.map(M.rifaDeTarjeta).filter((r) => r.estado === 'en_venta'), pasadas: [] };
    },

    async videosDeRifador(id) {
      if (rifadorDelRespaldo(id)) return delegar('videosDeRifador', [id]);
      // El contrato no tiene videos con id (la ficha trae solo el nombre del archivo): un rifador de la API no tiene.
      if ((await tarjetasDeRifador(id)).length === 0) return delegar('videosDeRifador', [id]);
      return [];
    },

    // Verificador público -------------------------------------------------------------------------

    async verificarBoleto(codigo) {
      const limpio = codigo.trim().toUpperCase();
      if (!limpio) return { valido: false, motivo: 'formato' };
      try {
        return M.verificacionDe(await llamar('GET /verificador/{codigo}', { ruta: { codigo: limpio } }));
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') return { valido: false, motivo: 'formato' };
        if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return { valido: false, motivo: 'no_existe' };
        throw e;
      }
    },
  };

  return repo;
}
