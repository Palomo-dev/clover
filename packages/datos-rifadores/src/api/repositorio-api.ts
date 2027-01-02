/**
 * Repositorio del rifador contra la API de Clover (`docs/api/openapi.json`, tipos en `./contrato.ts`).
 *
 * - Lo que el contrato tiene «listo» va a la API (lista en `OPERACIONES_API`).
 * - Nunca se muestran datos de ejemplo. Lo que el servidor aún no ofrece (`operacionesSinRuta()`) responde
 *   `no-disponible` con un mensaje claro; está en BRECHAS-api.md de la app web.
 * - Fechas: desde la segunda ronda (01/12/2026) la API escribe toda fecha con `-05:00`; se leen tal cual.
 * - En el entorno de ensayo, si no hay sesión y se pasó `correoEnsayo`, entra solo con el código del
 *   buzón simulado (`/ensayo/buzon`), para poder recorrer la app contra la API.
 */
import type { PruebaVida } from '@clover/tokens/prueba-vida';
import { conEspera, crearMemoria, esEsperaVencida, marcaDeSesion, SIN_RESPUESTA, type Memoria, type ReglaMemoria } from '@clover/tokens/red';
import { REGLAS } from '../ejemplo/datos';
import { ciudadCorta } from '../ciudad';
import { cifrasBoleto, fijarMoneda, nombreMes } from '../formato';
import { nombrePropio } from '../lugar';
import { ErrorRepositorio, type BloqueNumeros, type DatosCuenta, type DatosPersona, type MapaNumeros, type RepositorioRifadores, type ResultadoPago } from '../repositorio';
import type {
  ArchivoParaSubir,
  ArchivoSubido,
  BorradorRifa,
  CompradorDeRifa,
  Categoria,
  Conversacion,
  CuentaBancaria,
  Documento,
  EstadoNumero,
  EstadoRifa,
  Evidencia,
  HitoRevision,
  IdLoteria,
  Liquidacion,
  NivelGarantias,
  PasoLinea,
  Pendiente,
  Porcentaje,
  PropositoArchivo,
  ReglasRifa,
  ResultadoSorteo,
  ResumenInicio,
  ResumenVentas,
  Rifa,
  RifaPasada,
  Rifador,
  Sesion,
  TamanoRifa,
  Venta,
  Verificacion,
} from '../tipos';
import {
  actaParaApi,
  conDesembolso,
  descargaDesdeApi,
  diaSorteoDesdeApi,
  conIdentidad,
  entregaDesdeApi,
  extractoDesdeApi,
  nombreDescarga,
  nombreRed,
  pasoViviendaParaApi,
  rutaDescarga,
  selloDesdeApi,
  TIPO_FORMATO,
  type DesembolsoApi,
  type DiaSorteoApi,
  type EntregaApi,
  type ExtractoApi,
  type SellosApi,
} from './cierre';
import { mensajeDeTipo } from '../validaciones';
import type * as C from './contrato';
import { enBogota, instante, soloFecha } from './fechas';
import { crearServiciosApi, OPERACIONES_SERVICIOS } from './servicios';
import {
  codigoDesdeApi,
  compraMinimaDesdeApi,
  datosPlanos,
  departamentoDesdeApi,
  entradaPremio,
  lugarDesdeApi,
  facturaDesdeApi,
  municipioDesdeApi,
  planDesdeApi,
  polizaParaApi,
  respaldoDesdeApi,
  type CodigoApi,
  type RespaldoApi,
} from './premios';
import {
  automaticasDesdeApi,
  casoDesdeApi,
  conversacionDesdeApi,
  fotoCompleta,
  grupoDesdeApi,
  mensajeDesdeApi,
  motivoReporte,
  preguntaDesdeApi,
  registroDesdeApi,
  TEMAS_API,
  tipoSoporte,
  videoDesdeApi,
  type AutomaticasApi,
  type CasoApi,
  type ConversacionApi,
  type GrupoApi,
  type MensajeChatApi,
  type PreguntaApi,
  type RegistroApi,
  type VideoApi,
} from './social';

export { enBogota };

// ---------------------------------------------------------------- Cobertura

/** Operaciones que hoy salen de la API. */
export const OPERACIONES_API = [
  'obtenerSesion',
  'cerrarSesion',
  'registrarTelefono',
  'llaveNavegador',
  'obtenerReglas',
  'fechasDeLoteria',
  'obtenerCategorias',
  'listarBancos',
  'subirArchivo',
  'registrar',
  'verificarCodigo',
  'reenviarCodigo',
  'ingresoCelular',
  'enviarIdentidad',
  'revisarCedula',
  'avanceIdentidad',
  'empezarPruebaVida',
  'pasoPruebaVida',
  'obtenerVerificacion',
  'leerCertificacion',
  'leerFactura',
  'leerSerial',
  'guardarCuentaBancaria',
  'obtenerRifador',
  'actualizarPerfil',
  'sugerirCiudad',
  'obtenerInicio',
  'listarRifas',
  'listarHistorial',
  'listarDocumentos',
  'renovarCertificado',
  'obtenerBorrador',
  'guardarBorrador',
  'descartarBorrador',
  'pagarYEnviar',
  'resultadoPagoPrevio',
  'obtenerRifa',
  'corregirRifa',
  'publicarRifa',
  'bajarCompraMinima',
  'obtenerVentas',
  'listarVentasRecientes',
  'listarCompradores',
  'ventasDeTodas',
  'obtenerMapa',
  'obtenerBloques',
  'obtenerNumero',
  'obtenerResultado',
  'obtenerLiquidacion',
  'obtenerExtracto',
  'pedirCodigoCuenta',
  'recordarCuentaBancaria',
  'revisarRegistro',
  'obtenerRespaldo',
  'pedirCodigoRespaldo',
  'firmarRespaldo',
  'subirPolizaRespaldo',
  'pedirTopeRespaldo',
  'buscarMunicipios',
  'listarDepartamentos',
  'cambiarModoPremio',
  'agregarPremio',
  'guardarPremio',
  'quitarPremio',
  'ordenarPremios',
  'guardarPruebaPremio',
  'guardarGastos',
  'obtenerEntrega',
  'proponerEntrega',
  'aceptarEntrega',
  'registrarActa',
  'guardarDeclaracionGanador',
  'guardarPasoVivienda',
  'listarDescargas',
  'descargarDocumento',
  'obtenerDiaSorteo',
  'pedirReprogramacion',
  'obtenerSello',
  'reporteSellos',
  'listarVideos',
  'leerFotoPremio',
  'subirVideo',
  'retirarVideo',
  'listarConversaciones',
  'marcarLeida',
  'listarMensajes',
  'enviarMensaje',
  'reportarConversacion',
  'bloquearConversacion',
  'desbloquearConversacion',
  'listarGrupos',
  'crearGrupo',
  'unirseAGrupo',
  'listarSolicitudesGrupo',
  'resolverSolicitudGrupo',
  'listarPreguntas',
  'responderPregunta',
  'sugerenciasAsistente',
  'preguntarAsistente',
  'obtenerAutomaticas',
  'guardarAutomaticas',
  'listarRegistroAutomatico',
  'listarCasosSoporte',
  'abrirCasoSoporte',
  'avisarSorteoAleatorio',
  ...OPERACIONES_SERVICIOS,
] as const;

type Operacion = Exclude<keyof RepositorioRifadores, 'origen' | 'olvidar'>;

/** Operaciones que el servidor aún no ofrece: responden `no-disponible`, nunca con datos de ejemplo. */
export function operacionesSinRuta(repo: RepositorioRifadores): Operacion[] {
  return (Object.keys(repo) as (keyof RepositorioRifadores)[]).filter(
    (k): k is Operacion => k !== 'origen' && k !== 'olvidar' && !(OPERACIONES_API as readonly string[]).includes(k),
  );
}

// ---------------------------------------------------------------- Cliente HTTP

export interface OpcionesApi {
  /** URL base de la API (`http://localhost:8000` o un proxy como `/api-clover`). `baseUrl` es un alias. */
  url?: string;
  baseUrl?: string;
  /** Lee el token guardado (cabecera Authorization: Bearer). */
  token?: () => string | null;
  /** Guarda el token que entrega `POST /acceso/sesiones`. */
  guardarToken?: (token: string | null) => void;
  /**
   * La web: la sesión va en una cookie que la página no puede leer. `token` y `guardarToken` manejan entonces una marca
   * que solo dice que hay sesión y cambia en cada ingreso.
   */
  sesionEnCookie?: boolean;
  /** Solo en ensayo: correo con el que se entra solo, leyendo el código del buzón simulado. */
  correoEnsayo?: string;
  /** Idioma de la app (`es`, `en`, `pt`): va en `Accept-Language` en cada llamada. */
  idioma?: () => string | null;
  /**
   * Los bytes de un archivo del teléfono. En Expo hace falta: su `fetch` no manda `{uri}` y la subida falla antes de salir.
   */
  leerArchivo?: (uri: string) => Promise<Uint8Array>;
  /** Lleva a la página de la pasarela. En la web se sale de esta pestaña y la pasarela devuelve al resumen de la rifa. */
  abrirPasarela?: (url: string, referencia: string) => Promise<void>;
  /** Para pruebas: cuánto se espera al banco y cada cuánto se pregunta. */
  esperaPagoMs?: number;
  intervaloPagoMs?: number;
  /** fetch inyectable para pruebas. */
  fetch?: typeof fetch;
  /**
   * Coljuegos 2025 (A-06, sesión única): la API cerró esta sesión porque la persona entró en otro dispositivo
   * (`401 SESION_REEMPLAZADA`). El repositorio borra el token, no vuelve a entrar solo y avisa con el mensaje
   * de la API; la app muestra «Abriste Clover en otro dispositivo» y lleva a ingresar.
   */
  alSesionReemplazada?: (mensaje: string) => void;
  /**
   * La sesión de esta persona venció (o no hay ninguna): el repositorio borra el token y avisa una vez para que la app
   * lleve a ingresar. Sin esta opción, en ensayo se entra con `correoEnsayo`, que puede ser otra cuenta.
   */
  alSesionVencida?: (huboSesion: boolean) => void;
}

/** Código de la API cuando otra sesión de la misma persona reemplazó a esta (A-06). */
export const SESION_REEMPLAZADA = 'SESION_REEMPLAZADA';

/** Error de la API con su código estable (`{"error": {"codigo", "mensaje"}}`). */
export class ErrorApi extends ErrorRepositorio {
  constructor(
    codigo: ErrorRepositorio['codigo'],
    mensaje: string,
    codigoApi: string,
    public readonly estadoHttp: number,
    detalles: Record<string, unknown> = {},
  ) {
    super(codigo, mensaje, codigoApi, detalles);
    this.name = 'ErrorApi';
  }
}

const pruebaVidaDesdeApi = (p: C.PruebaSalida): PruebaVida => ({ id: p.id, pasos: p.pasos, hechos: p.hechos, siguiente: p.siguiente, selfie: p.selfie_ref });

type Pedir = <T>(ruta: string, init?: RequestInit & { json?: unknown }) => Promise<T>;
type PedirCrudo = (ruta: string, init?: RequestInit & { json?: unknown }) => Promise<Response>;

/**
 * Lo que se recuerda un momento para no volver a pedirlo al pasar de una pantalla a otra. Aquí no va nada que cambie
 * mientras se mira: una rifa abierta y sus ventas, mensajes, día del sorteo, verificación, entregas ni regalos.
 */
const SE_RECUERDA: readonly ReglaMemoria[] = [
  [/^\/rifador\/(rifas\?|inicio$|ventas$|preguntas|videos\?)/, 15_000],
  [/^\/avisos\/no-leidos/, 15_000],
  [/^\/(rifador\/(perfil|perfil-publico|cuenta-bancaria|historial|documentos)|usuarios\/yo|usuarios\/yo\/textos-legales|cuenta\/bloqueos)(\?|$)/, 30_000],
];

/**
 * Las lecturas iguales que coinciden en el tiempo salen en una sola petición: una pantalla la arman varias partes y
 * cada una pide lo suyo. Las de `SE_RECUERDA` sirven además unos segundos. Un cambio (POST, PUT, PATCH, DELETE) borra
 * las dos cosas al salir y al volver, para que nadie reciba lo de antes del cambio.
 */
export function crearCliente(opciones: OpcionesApi, memoria: Memoria = crearMemoria(SE_RECUERDA)): Pedir {
  const crudo = crearClienteCrudo(opciones);
  const enCamino = new Map<string, Promise<string | undefined>>();
  return async function pedir<T>(ruta: string, init?: RequestInit & { json?: unknown }): Promise<T> {
    const esLectura = (init?.method ?? 'GET').toUpperCase() === 'GET' && init?.json === undefined;
    if (!esLectura) {
      const cortar = () => {
        enCamino.clear();
        memoria.olvidar();
      };
      cortar();
      try {
        return deTexto<T>(await leerTexto(await crudo(ruta, init)));
      } finally {
        cortar();
      }
    }
    // Con opciones propias (cancelar, cabeceras) la petición es solo de quien la hizo.
    if (init && Object.keys(init).some((k) => k !== 'method' && init[k as keyof typeof init] !== undefined)) {
      return deTexto<T>(await leerTexto(await crudo(ruta, init)));
    }
    const quien = `${opciones.token?.() ?? ''}|${opciones.idioma?.() ?? ''}`;
    const clave = `${quien}|${ruta}`;
    let texto = enCamino.get(clave);
    if (!texto) {
      const nueva = memoria.leer(ruta, quien, () => crudo(ruta, init).then(leerTexto));
      texto = nueva;
      enCamino.set(clave, nueva);
      const olvidar = () => {
        if (enCamino.get(clave) === nueva) enCamino.delete(clave);
      };
      nueva.then(olvidar, olvidar);
    }
    // Cada quien recibe su propia copia.
    return deTexto<T>(await texto);
  };
}

const SIN_RED = 'No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.';

/** Lo que trae la respuesta. Si se corta a medio camino, es falta de conexión. */
async function leerTexto(r: Response): Promise<string | undefined> {
  if (r.status === 204) return undefined;
  try {
    return await r.text();
  } catch {
    throw new ErrorRepositorio('red', SIN_RED);
  }
}
const deTexto = <T,>(t: string | undefined): T => (t === undefined ? undefined : JSON.parse(t)) as T;

/** La respuesta tal cual (para bajar archivos). Los errores salen igual que en `crearCliente`. */
const direccionDe = ({ url, baseUrl }: Pick<OpcionesApi, 'url' | 'baseUrl'>): string => (url ?? baseUrl ?? 'http://localhost:8000').replace(/\/$/, '');

export function crearClienteCrudo({ url: u, baseUrl, token, sesionEnCookie, idioma, fetch: f }: OpcionesApi): PedirCrudo {
  const url = direccionDe({ url: u, baseUrl });
  const hacer = conEspera(f ?? ((entrada, init) => fetch(entrada, init)));
  return async function pedirCrudo(ruta: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
    const { json, ...resto } = init;
    const cabeceras = new Headers(resto.headers);
    cabeceras.set('Accept', 'application/json');
    const lengua = idioma?.();
    if (lengua) cabeceras.set('Accept-Language', lengua);
    // Con FormData (POST /archivos) el Content-Type con su separador lo pone fetch.
    if (json !== undefined) cabeceras.set('Content-Type', 'application/json');
    const t = token?.();
    const conCookie = sesionEnCookie && (t || ruta === '/acceso/sesiones');
    if (conCookie) cabeceras.set('X-Clover-App', 'rifadores');
    else if (t && !sesionEnCookie) cabeceras.set('Authorization', `Bearer ${t}`);
    let r: Response;
    try {
      r = await hacer(`${url}${ruta}`, { ...resto, headers: cabeceras, ...(conCookie ? { credentials: 'include' as const } : {}), ...(json !== undefined ? { body: JSON.stringify(json) } : {}) });
    } catch (causa) {
      const dudoso = !/^get$/i.test(resto.method ?? 'GET') && esEsperaVencida(causa);
      throw new ErrorRepositorio('red', dudoso ? SIN_RESPUESTA : SIN_RED);
    }
    if (r.ok) return r;
    let codigoApi = '';
    let mensaje = 'Algo salió mal. Inténtalo de nuevo.';
    let detalles: Record<string, unknown> = {};
    try {
      const cuerpo = (await r.json()) as { error?: { codigo?: string; mensaje?: string; detalles?: Record<string, unknown> }; detail?: unknown };
      if (cuerpo.error?.mensaje) mensaje = cuerpo.error.mensaje;
      else if (typeof cuerpo.detail === 'string') mensaje = cuerpo.detail;
      codigoApi = cuerpo.error?.codigo ?? '';
      detalles = cuerpo.error?.detalles ?? {};
    } catch {
      /* sin cuerpo */
    }
    const codigo: ErrorRepositorio['codigo'] = /CUPO/.test(codigoApi)
      ? 'sin-cupo'
      : r.status === 401 || r.status === 403
        ? 'no-autorizado'
        : r.status === 404
          ? 'no-encontrado'
          : r.status === 400 || r.status === 409 || r.status === 413 || r.status === 415 || r.status === 422
            ? 'invalido'
            : 'red';
    throw new ErrorApi(codigo, mensaje, codigoApi, r.status, detalles);
  };
}

/**
 * Lo que es igual para todos y se pide seguido (el pulso de un en vivo): sin sesión, sin idioma y sin encabezados
 * propios. Con el de la sesión (`X-Clover-App`) el navegador pregunta antes si puede (CORS), y el pulso contesta 405.
 */
export function crearClientePublico({ url: u, baseUrl, fetch: f }: OpcionesApi): <T>(ruta: string) => Promise<T> {
  const url = direccionDe({ url: u, baseUrl });
  const hacer = conEspera(f ?? ((entrada, init) => fetch(entrada, init)));
  return async function pedirPublico<T>(ruta: string): Promise<T> {
    let r: Response;
    try {
      r = await hacer(`${url}${ruta}`, { method: 'GET', credentials: 'omit' });
    } catch {
      throw new ErrorRepositorio('red', SIN_RED);
    }
    if (!r.ok) throw new ErrorRepositorio(r.status === 404 ? 'no-encontrado' : 'red', 'Algo salió mal. Inténtalo de nuevo.');
    return deTexto<T>(await leerTexto(r));
  };
}

// ---------------------------------------------------------------- Traducciones

/** `01/12/2026` → `2026-12-01`. */
function isoDesdeTexto(texto: string | null | undefined): string | undefined {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(texto ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

const ESTADOS: Record<string, EstadoRifa> = {
  borrador: 'Borrador',
  en_revision: 'En revisión',
  aprobada: 'Aprobada',
  con_observaciones: 'Con observaciones',
  devuelta: 'Con observaciones',
  radicada: 'Radicada',
  autorizada: 'Autorizada',
  en_venta: 'En venta',
  ventas_cerradas: 'Ventas cerradas',
  sorteo_por_confirmar: 'Ventas cerradas',
  ganador_no_vendido: 'Ganador no vendido',
  sorteada: 'Sorteada',
  premio_entregado: 'Premio entregado',
  liquidada: 'Liquidada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
};
const VISIBLES = new Set<string>(Object.values(ESTADOS));

/**
 * `aprobada` es el final de la revisión en una rifa `verificada` (ya se puede publicar), pero un paso interno en una de
 * `cinco_garantias`, que sigue «En revisión» hasta que responda el operador.
 */
export function estadoRifa(codigo: string, visible?: string | null, nivel?: NivelGarantias): EstadoRifa {
  if (codigo === 'aprobada' && nivel !== 'verificada') return 'En revisión';
  return ESTADOS[codigo] ?? (visible && VISIBLES.has(visible) ? (visible as EstadoRifa) : 'En revisión');
}

const HITOS: Record<string, { estado: EstadoRifa; nota?: string }> = {
  enviada: { estado: 'En revisión', nota: 'Enviada' },
  con_observaciones: { estado: 'Con observaciones' },
  corregida: { estado: 'En revisión', nota: 'Corregida' },
  aprobada: { estado: 'Aprobada' },
  radicada: { estado: 'Radicada', nota: 'Radicada ante el operador' },
  autorizada: { estado: 'Autorizada' },
  en_venta: { estado: 'En venta' },
};

/** `GET /categorias/catalogo` → categorías del dominio (lista única de la API). */
export function categoriasDesdeApi(c: C.CatalogoCategorias): Categoria[] {
  return [...c.categorias]
    .sort((a, b) => a.orden - b.orden)
    .map((x) => ({
      codigo: x.codigo,
      nombre: x.nombre,
      grupo: x.grupo,
      grupoNombre: x.grupo_nombre,
      estado: x.estado === 'habilitada' ? 'habilitada' : 'por validar',
      disponibleParaCrear: x.disponible_para_crear,
    }));
}
const NOMBRE_EVIDENCIA: Record<string, string> = {
  factura: 'Factura de compra',
  serial: 'Serial del motor y del chasis',
  propiedad: 'Prueba de propiedad',
};

/** Regla del catálogo de la API (`{"partes": [{"fuente": "serie", "ultimas": 1}, {"fuente": "numero", "ultimas": 4}]}`). */
export function reglaDesdeApi(regla: Record<string, unknown>): TamanoRifa['regla'] | null {
  const partes = Array.isArray(regla.partes) ? (regla.partes as { fuente?: string; ultimas?: number }[]) : [];
  if (!partes.length || partes.some((p) => typeof p.ultimas !== 'number')) return null;
  if (partes.every((p) => p.fuente === 'numero')) return { tipo: 'ultimas-cifras', cifras: partes.reduce((s, p) => s + (p.ultimas ?? 0), 0) };
  const serie = partes.find((p) => p.fuente === 'serie');
  const numero = partes.find((p) => p.fuente === 'numero');
  if (partes.length === 2 && partes[0]?.fuente === 'serie' && serie && numero) {
    return { tipo: 'numero-y-serie', cifrasSerie: serie.ultimas ?? 0, cifrasNumero: numero.ultimas ?? 0 };
  }
  return null;
}

/** `TamanoSalida` del contrato → `TamanoRifa`. Ojo: en la API `cifras` son las del ganador y `ancho_numero` las del boleto. */
export function tamanoDesdeApi(t: C.TamanoSalida): TamanoRifa | null {
  const regla = reglaDesdeApi(t.regla);
  if (!regla) return null;
  return {
    boletos: t.cantidad,
    cifras: t.ancho_numero ?? cifrasBoleto(t.cantidad),
    regla,
    estado: t.estado === 'habilitado' ? 'habilitado' : 'por validar',
  };
}

interface ParametroApi {
  clave: string;
  valor: unknown;
  unidad: string;
  fuente: string;
}

function porcentaje(lista: ParametroApi[], clave: string, respaldo: Porcentaje): Porcentaje {
  const p = lista.find((x) => x.clave === clave);
  if (!p || typeof p.valor !== 'number') return respaldo;
  return { valor: p.unidad === 'pb' ? p.valor / 100 : p.valor, origen: p.fuente === 'ley' ? 'ley' : 'supuesto' };
}

function numero(lista: ParametroApi[], clave: string, respaldo: number): number {
  const p = lista.find((x) => x.clave === clave);
  return p && typeof p.valor === 'number' ? (p.unidad === 'pb' ? p.valor / 100 : p.valor) : respaldo;
}

/** Número opcional: `undefined` si la API no publica el parámetro (así no se escribe ningún plazo a mano). */
function numeroSi(lista: ParametroApi[], clave: string): number | undefined {
  const p = lista.find((x) => x.clave === clave);
  return p && typeof p.valor === 'number' ? (p.unidad === 'pb' ? p.valor / 100 : p.valor) : undefined;
}

const origenDe = (lista: ParametroApi[], clave: string): 'ley' | 'supuesto' => (lista.find((x) => x.clave === clave)?.fuente === 'ley' ? 'ley' : 'supuesto');

/** `uvt_valor` puede venir como número o por año (`{"2026": 49799}`): se toma el del año más reciente. */
function valorUvt(lista: ParametroApi[]): number | undefined {
  const v = lista.find((x) => x.clave === 'uvt_valor')?.valor;
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object') {
    const anios = Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number').sort((a, b) => b[0].localeCompare(a[0]));
    return anios[0]?.[1];
  }
  return undefined;
}

/**
 * Reglas de Coljuegos 2025 (bloque a de `docs/coljuegos/PLAN.md`) que llegan por `GET /parametros`. Lo que la API
 * aún no publica queda sin definir: la app no lo inventa.
 */
function reglasColjuegos(lista: ParametroApi[]): Partial<ReglasRifa> {
  const r: Partial<ReglasRifa> = {};
  const regla = lista.find((x) => x.clave === 'cierre_ventas_regla')?.valor;
  if (typeof regla === 'string') r.cierreVentas = { regla: regla === 'dia_habil_anterior' ? 'dia_habil_anterior' : 'horas_antes', origen: origenDe(lista, 'cierre_ventas_regla') };
  else if (lista.some((x) => x.clave === 'cierre_ventas_horas_antes')) r.cierreVentas = { regla: 'horas_antes', origen: origenDe(lista, 'cierre_ventas_horas_antes') };
  const meses = numeroSi(lista, 'plazo_reclamo_premio_meses');
  const dias = numeroSi(lista, 'plazo_reclamo_premio_dias');
  if (meses !== undefined) r.plazoReclamoPremio = { meses, origen: origenDe(lista, 'plazo_reclamo_premio_meses') };
  else if (dias !== undefined) r.plazoReclamoPremio = { dias, origen: origenDe(lista, 'plazo_reclamo_premio_dias') };
  const opcionales: [keyof ReglasRifa, string][] = [
    ['reservaMinutos', 'reserva_minutos'],
    ['plazoEntregaDias', 'plazo_entrega_dias'],
    ['verificacionDiasHabiles', 'verificacion_dias_habiles'],
    ['verificacionVideollamadaDiasHabiles', 'verificacion_videollamada_dias_habiles'],
    ['edadMinima', 'edad_minima'],
  ];
  for (const [campo, clave] of opcionales) {
    const v = numeroSi(lista, clave);
    if (v !== undefined) (r as Record<string, unknown>)[campo] = v;
  }
  const hora = lista.find((x) => x.clave === 'verificacion_hora_limite')?.valor;
  if (typeof hora === 'string') r.verificacionHoraLimite = hora;
  return r;
}

/** A-21: gastos de administración y timbre, solo si la API los publica (el timbre necesita también el umbral y la UVT). */
function cargosColjuegos(lista: ParametroApi[]): Partial<ReglasRifa['porcentajes']> {
  const r: Partial<ReglasRifa['porcentajes']> = {};
  const gastos = numeroSi(lista, 'gastos_administracion_pb');
  if (gastos !== undefined) r.gastosAdministracion = { valor: gastos, origen: origenDe(lista, 'gastos_administracion_pb') };
  const timbre = numeroSi(lista, 'timbre_pb');
  const umbralUvt = numeroSi(lista, 'timbre_umbral_uvt');
  const uvt = valorUvt(lista);
  if (timbre !== undefined && umbralUvt !== undefined && uvt !== undefined) {
    r.timbre = { valor: timbre, origen: origenDe(lista, 'timbre_pb'), umbral: Math.round(umbralUvt * uvt) };
  }
  return r;
}

/**
 * Catálogo de tamaños desde los parámetros: `tamanos_rifa` como lista de `TamanoSalida` (contrato
 * actual), `catalogo_tamanos`, o el formato anterior `{"1000": 3}` (todos «habilitado»).
 */
export function catalogoDesdeParametros(lista: ParametroApi[], tamanos?: unknown): TamanoRifa[] | null {
  if (Array.isArray(tamanos)) {
    const t = (tamanos as C.TamanoSalida[]).map(tamanoDesdeApi).filter((x): x is TamanoRifa => !!x);
    if (t.length) return t.sort((a, b) => a.boletos - b.boletos);
  }
  const completo = lista.find((x) => x.clave === 'catalogo_tamanos')?.valor;
  if (Array.isArray(completo)) {
    const validos = completo.filter(
      (t): t is TamanoRifa => !!t && typeof t === 'object' && typeof (t as TamanoRifa).boletos === 'number' && !!(t as TamanoRifa).regla,
    );
    if (validos.length) return validos.map((t) => ({ ...t, estado: t.estado === 'por validar' ? 'por validar' : 'habilitado' }));
  }
  const simple = lista.find((x) => x.clave === 'tamanos_rifa')?.valor;
  if (simple && typeof simple === 'object' && !Array.isArray(simple)) {
    const t = Object.entries(simple as Record<string, unknown>)
      .map(([k, v]) => ({ boletos: Number(k), cifrasRegla: Number(v) }))
      .filter((x) => Number.isInteger(x.boletos) && x.boletos > 0 && Number.isInteger(x.cifrasRegla))
      .sort((a, b) => a.boletos - b.boletos)
      .map<TamanoRifa>((x) => ({ boletos: x.boletos, cifras: cifrasBoleto(x.boletos), regla: { tipo: 'ultimas-cifras', cifras: x.cifrasRegla }, estado: 'habilitado' }));
    if (t.length) return t;
  }
  return null;
}

/** Traduce `GET /parametros` (lista sola o `{ parametros, tamanos_rifa }`) a las reglas del simulador. */
export function reglasDesdeParametros(respuesta: ParametroApi[] | C.ParametrosSalida, base: ReglasRifa, nivel?: NivelGarantias): ReglasRifa {
  const lista: ParametroApi[] = Array.isArray(respuesta) ? respuesta : (respuesta.parametros as ParametroApi[]);
  const tamanos = catalogoDesdeParametros(lista, Array.isArray(respuesta) ? undefined : respuesta.tamanos_rifa) ?? base.tamanos;
  const reglas: ReglasRifa = {
    porcentajes: {
      derechos: porcentaje(lista, 'derechos_explotacion_pb', base.porcentajes.derechos),
      comision: porcentaje(lista, 'comision_plataforma_pb', base.porcentajes.comision),
      poliza: porcentaje(lista, 'poliza_prima_pb', base.porcentajes.poliza),
      pasarela: porcentaje(lista, 'pasarela_pb', base.porcentajes.pasarela),
      premioMinimo: porcentaje(lista, 'premio_minimo_pb', base.porcentajes.premioMinimo),
      ...cargosColjuegos(lista),
    },
    tamanos,
    diasMinimosSorteo: numero(lista, 'dias_minimos_sorteo', base.diasMinimosSorteo),
    rifasPorMes: numero(lista, 'max_rifas_mes', base.rifasPorMes),
    umbralDobleAprobacion: numero(lista, 'umbral_doble_aprobacion', base.umbralDobleAprobacion),
    horasCierreAntesDelSorteo: numero(lista, 'cierre_ventas_horas_antes', base.horasCierreAntesDelSorteo),
    escenarioParcial: numero(lista, 'simulador_escenario_parcial_pb', base.escenarioParcial),
    ...reglasColjuegos(lista),
    ...reglasNuevas(lista),
  };
  return reglasDelNivel(reglas, lista, nivel);
}

/** Las reglas de `verificada` reemplazan a las generales: sin derechos ni póliza, y sin pago previo. El premio mínimo es el mismo. */
function reglasDelNivel(r: ReglasRifa, lista: ParametroApi[], nivel: NivelGarantias | undefined): ReglasRifa {
  if (!nivel) return r;
  if (nivel !== 'verificada') return { ...r, nivelGarantias: nivel };
  const { gastosAdministracion: _gastos, timbre: _timbre, ...porcentajes } = r.porcentajes;
  void _gastos;
  void _timbre;
  return {
    ...r,
    nivelGarantias: nivel,
    porcentajes: {
      ...porcentajes,
      sinPagoPrevio: true,
      derechos: { valor: 0, origen: 'supuesto' },
      poliza: { valor: 0, origen: 'supuesto' },
    },
    rifasPorMes: numero(lista, 'verificada_max_rifas_mes', r.rifasPorMes),
    diasMinimosSorteo: numero(lista, 'verificada_dias_minimos_sorteo', r.diasMinimosSorteo),
  };
}

/** Compra mínima, combos y sorteo con número aleatorio, solo si la API los publica. */
function reglasNuevas(lista: ParametroApi[]): Partial<ReglasRifa> {
  const valor = (clave: string) => lista.find((x) => x.clave === clave)?.valor;
  const texto = (clave: string) => (typeof valor(clave) === 'string' ? (valor(clave) as string) : undefined);
  const r: Partial<ReglasRifa> = {};
  const topeBoletos = numeroSi(lista, 'compra_minima_tope_boletos');
  const topePesos = numeroSi(lista, 'compra_minima_tope_pesos');
  if (topeBoletos !== undefined && topePesos !== undefined) r.compraMinima = { topeBoletos, topePesos };
  const minimo = numeroSi(lista, 'combo_minimo_premios');
  const maximo = numeroSi(lista, 'combo_maximo_premios');
  if (minimo !== undefined && maximo !== undefined) r.combo = { minimo, maximo };
  const plazo = numeroSi(lista, 'declaracion_plazo_dias_habiles');
  if (plazo !== undefined) r.plazoDeclaracionDiasHabiles = plazo;
  const revision = numeroSi(lista, 'entrega_revision_dias_habiles');
  if (revision !== undefined) r.revisionActaDiasHabiles = revision;
  const pago = numeroSi(lista, 'desembolso_plazo_dias_habiles');
  if (pago !== undefined) r.pagoDiasHabiles = pago;
  if (valor('gna_disponible') !== undefined) {
    const redes = valor('transmision_redes');
    const desde = texto('gna_hora_desde');
    const hasta = texto('gna_hora_hasta');
    const omision = texto('gna_hora_omision');
    r.sorteoAleatorio = {
      disponible: valor('gna_disponible') === true,
      ...(desde ? { horaDesde: desde } : {}),
      ...(hasta ? { horaHasta: hasta } : {}),
      ...(omision ? { horaOmision: omision } : {}),
      ...(Array.isArray(redes) ? { redes: redes.map((x) => nombreRed(String(x))) } : {}),
    };
  }
  return r;
}

function evidenciaDesdeApi(e: C.EvidenciaSalida): Evidencia {
  const id = (['factura', 'serial', 'propiedad'] as const).find((x) => x === e.tipo) ?? 'factura';
  const datos = datosPlanos(e.datos);
  const leida = facturaDesdeApi(e.lectura);
  return { id, nombre: NOMBRE_EVIDENCIA[id] ?? e.tipo, archivo: e.archivo_ref, estado: 'Cargada', ...(datos ? { datos } : {}), ...(leida ? { leida } : {}) };
}

/** La API da la observación en texto libre: se busca en él qué prueba nombra. */
function evidenciaObservada(texto: string): Evidencia['id'] | null {
  const donde = ([['factura', /factura/i], ['serial', /serial|chasis|motor|\bvin\b|imei/i], ['propiedad', /propiedad|tarjeta/i]] as const)
    .map(([id, re]) => ({ id, en: texto.search(re) }))
    .filter((x) => x.en >= 0)
    .sort((a, b) => a.en - b.en);
  return donde[0]?.id ?? null;
}

/** Nivel de garantías, compra mínima, lugar, combo y tipo de sorteo: iguales en la rifa y en el borrador. */
function datosNuevos(d: C.RifaDetalle): Pick<Rifa, 'nivelGarantias' | 'nivelNombre' | 'compraMinima' | 'lugar' | 'combo' | 'tipoSorteo'> {
  // Las respuestas grabadas de antes no traen estos campos.
  const p = d as Partial<C.RifaDetalle>;
  const minima = p.numeros?.compra_minima_detalle;
  const lugar = p.sorteo?.lugar;
  return {
    ...(p.nivel_garantias ? { nivelGarantias: p.nivel_garantias } : {}),
    ...(p.nivel_nombre ? { nivelNombre: p.nivel_nombre } : {}),
    ...(minima ? { compraMinima: compraMinimaDesdeApi(minima) } : {}),
    ...(lugar ? { lugar: { ...lugarDesdeApi(lugar), ...(p.autoriza ? { autoriza: p.autoriza.texto } : {}) } } : {}),
    ...(p.plan_premios?.es_combo ? { combo: planDesdeApi(p.plan_premios) } : {}),
    ...(p.sorteo?.tipo_sorteo === 'gna' ? { tipoSorteo: 'aleatorio' as const } : {}),
  };
}

type Conteo = Pick<Rifa, 'vendidos' | 'reservados' | 'disponibles'>;

/** `RifaDetalle` del contrato → `Rifa` del dominio. `vendidos` y `reservados` vienen aparte. */
export function rifaDesdeDetalle(d: C.RifaDetalle, conteo: Conteo = { vendidos: 0, reservados: 0 }): Rifa {
  const sorteo = d.sorteo.fecha_sorteo ? enBogota(d.sorteo.fecha_sorteo) : null;
  // Solo los hechos (enviada, observaciones, corregida, radicada, autorizada, en venta). `en_revision`
  // marca dónde va la rifa, no es un hecho: si se tomara, R13 lo leería como una corrección.
  const linea: HitoRevision[] = d.linea_tiempo
    .filter((h) => h.fecha && h.estado !== 'pendiente' && h.clave in HITOS && (h.clave !== 'aprobada' || d.nivel_garantias === 'verificada'))
    .map((h) => {
      const base = HITOS[h.clave] ?? { estado: 'En revisión' as EstadoRifa };
      const nota = h.detalle ?? base.nota;
      return { estado: base.estado, fecha: enBogota(h.fecha as string).fecha, ...(nota ? { nota } : {}) };
    });
  const nuevos = datosNuevos(d);
  const observada = d.estado === 'devuelta' || d.estado === 'con_observaciones' ? evidenciaObservada(d.que_corregir?.texto ?? d.observaciones ?? '') : null;
  const rifa: Rifa = {
    id: d.codigo,
    titulo: d.premio.nombre ?? 'Rifa sin nombre',
    estado: estadoRifa(d.estado, d.estado_visible, d.nivel_garantias),
    premio: {
      nombre: d.premio.nombre ?? '',
      categoria: d.premio.categoria ?? '',
      descripcion: d.premio.descripcion ?? '',
      valor: d.premio.valor ?? 0,
      fotos: d.premio.fotos.length,
      tieneVideo: !!d.premio.video,
      fotosRef: d.premio.fotos,
      ...(d.premio.video ? { videoRef: d.premio.video } : {}),
    },
    boletos: d.numeros.cantidad ?? 0,
    precio: d.numeros.precio ?? 0,
    loteria: (d.sorteo.loteria?.codigo ?? 'medellin') as IdLoteria,
    fechaSorteo: sorteo?.fecha ?? '',
    horaSorteo: sorteo?.hora ?? '',
    // En un combo las pruebas van por premio, en `combo.premios`.
    evidencias: nuevos.combo
      ? []
      : d.evidencias
          .filter((e) => e.tipo in NOMBRE_EVIDENCIA)
          .map(evidenciaDesdeApi)
          .map((e) => (e.id === observada ? { ...e, estado: 'Por corregir' as const, ...(d.que_corregir ? { nota: d.que_corregir.texto } : {}) } : e)),
    linea,
    creada: enBogota(d.creada_en).fecha,
    vendidos: conteo.vendidos,
    reservados: conteo.reservados,
    ...(typeof conteo.disponibles === 'number' ? { disponibles: conteo.disponibles } : {}),
    enlace: d.enlace ?? '',
    puedeDescartar: d.puede_descartar ?? false,
    ...nuevos,
    ...(d.acciones?.puede_publicar !== undefined ? { puedePublicar: d.acciones.puede_publicar } : {}),
  };
  if (d.que_corregir) rifa.queCorregir = d.que_corregir;
  if (d.sorteo.cierre_ventas_en) rifa.cierreVentas = enBogota(d.sorteo.cierre_ventas_en).instante;
  if (d.numero_autorizacion) rifa.autorizacion = d.numero_autorizacion;
  if (d.enviada_en) rifa.enviada = enBogota(d.enviada_en).fecha;
  if (d.pago_previo?.comprobante_derechos) rifa.comprobanteDerechos = d.pago_previo.comprobante_derechos;
  if (d.pago_previo?.derechos) rifa.derechosPagados = d.pago_previo.derechos;
  if (d.poliza.modo === 'aliada' || d.poliza.modo === 'propia') {
    rifa.poliza = {
      modo: d.poliza.modo,
      ...(d.poliza.numero ? { numero: `Póliza N.º ${d.poliza.numero}` } : {}),
      valorAsegurado: d.poliza.valor_asegurado ?? d.premio.valor ?? 0,
      costo: d.poliza.prima ?? 0,
      vigente: true,
      ...(d.poliza.documento_ref ? { documentoRef: d.poliza.documento_ref } : {}),
    };
  }
  return rifa;
}

/** `RifaDetalle` en borrador → `BorradorRifa`. */
export function borradorDesdeDetalle(d: C.RifaDetalle): BorradorRifa {
  const primeroIncompleto = d.pasos.find((p) => !p.completo)?.numero ?? d.pasos.length;
  const b: BorradorRifa = {
    id: d.codigo,
    paso: primeroIncompleto,
    premio: {
      ...(d.premio.nombre ? { nombre: d.premio.nombre } : {}),
      ...(d.premio.categoria ? { categoria: d.premio.categoria } : {}),
      ...(d.premio.descripcion ? { descripcion: d.premio.descripcion } : {}),
      ...(d.premio.valor ? { valor: d.premio.valor } : {}),
      fotos: d.premio.fotos.length,
      tieneVideo: !!d.premio.video,
      fotosRef: d.premio.fotos,
      ...(d.premio.video ? { videoRef: d.premio.video } : {}),
    },
    // Siempre las tres pruebas del premio, en orden; las que la API aún no tiene quedan «Pendiente».
    // En un combo van por premio, en `combo.premios`.
    evidencias: d.plan_premios?.es_combo ? [] : (['factura', 'serial', 'propiedad'] as const).map((id) => {
      const e = d.evidencias.find((x) => x.tipo === id);
      return e ? evidenciaDesdeApi(e) : { id, nombre: NOMBRE_EVIDENCIA[id] ?? id, estado: 'Pendiente' as const };
    }),
    actualizado: enBogota(d.actualizada_en).instante,
    ...datosNuevos(d),
  };
  // El servidor responde «todo el país» aunque nadie lo haya elegido: en el borrador, ese paso sigue pendiente.
  if ((d.sorteo as Partial<C.SorteoSalida>).lugar_elegido === false) delete b.lugar;
  if (d.numeros.cantidad) b.boletos = d.numeros.cantidad;
  if (d.numeros.precio) b.precio = d.numeros.precio;
  if (d.sorteo.loteria?.codigo) b.loteria = d.sorteo.loteria.codigo as IdLoteria;
  if (d.sorteo.fecha_sorteo) b.fechaSorteo = enBogota(d.sorteo.fecha_sorteo).fecha;
  if (d.sorteo.fecha_sorteo && b.tipoSorteo === 'aleatorio') b.horaSorteo = enBogota(d.sorteo.fecha_sorteo).hora;
  if (d.sorteo.cierre_ventas_en) b.cierreVentas = enBogota(d.sorteo.cierre_ventas_en).instante;
  if (d.poliza.modo === 'aliada' || d.poliza.modo === 'propia') {
    b.poliza = {
      modo: d.poliza.modo,
      valorAsegurado: d.poliza.valor_asegurado ?? 0,
      costo: d.poliza.prima ?? 0,
      vigente: true,
      ...(d.poliza.numero ? { numero: d.poliza.numero } : {}),
      ...(d.poliza.documento_ref ? { documentoRef: d.poliza.documento_ref } : {}),
    };
  }
  return b;
}

const ESTADO_VERIFICACION: Record<string, Verificacion['estado']> = {
  aprobada: 'Aprobada',
  revision_manual: 'En revisión manual',
  en_revision_manual: 'En revisión manual',
  rechazada: 'Rechazada',
};

export function verificacionDesdeApi(v: C.EstadoVerificacionRespuesta): Verificacion {
  const estado = ESTADO_VERIFICACION[v.estado] ?? (v.estado_visible as Verificacion['estado']);
  return {
    estado,
    enviada: v.enviada_en ? enBogota(v.enviada_en).instante : '',
    ...(v.resuelta_en ? { resuelta: enBogota(v.resuelta_en).instante } : {}),
    ...(v.motivo ? { motivo: v.motivo.texto } : {}),
    ...(v.respuesta_estimada
      ? {
          respuestaEstimada: {
            etiqueta: v.respuesta_estimada.etiqueta,
            en: enBogota(v.respuesta_estimada.en).instante,
            texto: v.respuesta_estimada.texto,
            pie: v.respuesta_estimada.pie,
          },
        }
      : {}),
    puedeReintentar: v.puede_reintentar,
    ...(v.videollamada
      ? {
          videollamada: {
            estado: v.videollamada.estado,
            agendarAntesDe: enBogota(v.videollamada.agendar_antes_de).instante,
            ...(v.videollamada.agendada_para ? { agendadaPara: enBogota(v.videollamada.agendada_para).instante } : {}),
            ...(v.videollamada.enlace ? { enlace: v.videollamada.enlace } : {}),
          },
        }
      : {}),
  };
}

export function cuentaDesdeApi(c: C.CuentaBancariaRespuesta): CuentaBancaria {
  const desde = instante(c.pagos_automaticos_desde ?? null);
  return {
    banco: c.banco,
    tipo: c.tipo === 'corriente' ? 'Corriente' : 'Ahorros',
    terminaEn: c.ultimos4,
    titular: c.titular,
    documentoTitular: c.nit_visible ?? '',
    verificada: c.confirmada,
    ...(desde ? { pagosSolosDesde: desde } : {}),
    ...(c.espera_texto ? { esperaTexto: c.espera_texto } : {}),
    ...(c.estado === 'devuelta' ? { devuelta: { motivo: c.motivo_devolucion ?? '', ...(c.devuelta_en ? { en: enBogota(c.devuelta_en).instante } : {}) } } : {}),
  };
}

/**
 * Perfil de la API + cuenta + perfil público (R19) + contacto de la cuenta (`GET /usuarios/yo`).
 * `seguidores` queda en `null` si no se pudo leer el perfil público.
 */
export function rifadorDesdeApi(
  p: C.PerfilRifadorRespuesta,
  cuenta: C.CuentaBancariaRespuesta | null,
  publico: C.PerfilPublicoRespuesta | null = null,
  usuario: C.UsuarioPublico | null = null,
): Rifador {
  const r: Rifador = {
    id: p.usuario_id,
    nombre: p.nombre_titular,
    tipoPersona: p.tipo_persona === 'juridica' ? 'juridica' : 'natural',
    ciudad: publico?.ciudad ?? p.ciudad ?? '',
    descripcion: publico?.descripcion ?? '',
    verificado: p.verificado,
    rifasRealizadas: publico?.rifas_realizadas ?? p.rifas_realizadas,
    premiosEntregados: publico?.premios_entregados ?? p.premios_entregados,
    seguidores: publico ? publico.seguidores : null,
    enCloverDesde: enBogota(p.creado_en).fecha.slice(0, 7),
    correo: usuario?.correo ?? '',
    celular: usuario?.celular ?? '',
  };
  if (publico?.foto_ref) r.fotoRef = publico.foto_ref;
  if (publico?.entregas_a_tiempo) r.entregasATiempo = { cuantos: publico.entregas_a_tiempo.cuantos, total: publico.entregas_a_tiempo.total };
  if (publico?.reclamos_resueltos) r.reclamosResueltos = { cuantos: publico.reclamos_resueltos.cuantos, total: publico.reclamos_resueltos.total };
  if (p.nit_visible) r.nit = p.nit_visible;
  if (p.representante_nombre) r.representante = { nombre: p.representante_nombre, cedula: p.documento };
  if (cuenta) r.cuentaBancaria = cuentaDesdeApi(cuenta);
  const estado = ESTADO_VERIFICACION[p.estado_verificacion];
  if (estado) r.verificacion = { estado, enviada: p.verificado_en ? enBogota(p.verificado_en).instante : '' };
  return r;
}

const RUTA_TAREA: Record<string, string> = {
  R5: '/cuenta/banco', R7: '/crear/premio', R13: '/rifas', R14: '/rifas', R16: '/rifas', R17: '/rifas', R21: '/videos', R22: '/mensajes', R26: '/preguntas',
};

/** Los contadores de mensajes y preguntas llegan en `null` mientras esos módulos no existan en la API. */
export function inicioDesdeApi(i: C.InicioRespuesta, rifas: Rifa[]): ResumenInicio {
  const hoy = isoDesdeTexto(i.fecha_texto) ?? new Date().toISOString().slice(0, 10);
  const mes = Number(i.cupo.mes.split('-')[1] ?? 1);
  const proxima = i.cupo.restantes === 0 ? isoDesdeTexto(i.cupo.proximo_mes_desde) : undefined;
  const pendientes: Pendiente[] = i.tareas.map((t) => ({
    id: t.codigo,
    tipo: /pregunt/i.test(t.texto) ? 'pregunta' : /video/i.test(t.texto) ? 'video' : /entrega/i.test(t.texto) ? 'entrega' : /observaci|corrig/i.test(t.texto) ? 'observacion' : 'datos',
    texto: t.texto,
    ruta: (t.rifa && /R1[3-7]/.test(t.pantalla) ? `/rifas/${t.rifa}` : RUTA_TAREA[t.pantalla]) ?? '/inicio',
  }));
  return {
    hoy,
    rifasActivas: rifas,
    ventasHoy: { boletos: i.ventas_hoy?.boletos ?? 0, recaudo: i.ventas_hoy?.recaudo ?? 0 },
    cupo: { mes: nombreMes(mes), usadas: i.cupo.usadas, maximo: i.cupo.maximo, ...(proxima ? { proximaFecha: proxima } : {}) },
    pendientes,
    mensajesSinLeer: i.mensajes_sin_leer ?? null,
    preguntasSinResponder: i.preguntas_sin_responder ?? null,
  };
}

const ESTADO_NUMERO: Record<string, EstadoNumero> = { disponible: 'Disponible', reservado: 'Reservado', vendido: 'Vendido' };

type RangoApi = C.NumerosEnRango;
type NumerosApi = C.NumerosRifa;

const LOTERIA: [RegExp, IdLoteria][] = [[/manizales/i, 'manizales'], [/bogot/i, 'bogota'], [/boyac/i, 'boyaca'], [/medell/i, 'medellin'], [/tolima/i, 'tolima'], [/huila/i, 'huila']];

export function resultadoDesdeApi(s: C.SorteoRifador): ResultadoSorteo | null {
  const r = s.resultado;
  if (!r || !r.numero_premio_mayor || !r.numero_ganador) return null;
  const confirmado = r.confirmado_en ? enBogota(r.confirmado_en).fecha : '';
  const res: ResultadoSorteo = {
    rifaId: s.rifa_codigo,
    loteria: LOTERIA.find(([re]) => re.test(r.loteria))?.[1] ?? 'medellin',
    fecha: enBogota(r.fecha_sorteo).fecha,
    numeroPremioMayor: r.numero_premio_mayor,
    cifras: r.cifras,
    boletoGanador: Number(r.numero_ganador),
    vendido: r.ganador_vendido ?? false,
    cierreVentas: s.cierre_ventas_en ? enBogota(s.cierre_ventas_en).instante : '',
    vendidosAlCierre: s.cierre?.vendidos ?? r.boletos_vendidos ?? 0,
  };
  if (r.serie) res.seriePremioMayor = r.serie;
  if (s.siguiente_intento?.fecha_sorteo) res.siguienteSorteo = enBogota(s.siguiente_intento.fecha_sorteo).fecha;
  const ge = s.ganador_entrega;
  const nombre = ge?.nombre_publico ?? s.ganador?.nombre_publico ?? r.ganador_nombre_publico;
  if (nombre) {
    res.ganador = {
      alias: nombre,
      nombre: ge?.nombre_completo ?? nombre,
      ciudad: ge?.ciudad ?? '',
      // Fecha en que Clover verificó la identidad del ganador; vacía mientras esté pendiente.
      verificado: soloFecha(ge?.identidad_verificada_en) ?? (ge ? '' : confirmado),
    };
  }
  if (ge) {
    res.ganadorEntrega = {
      numero: ge.numero,
      nombrePublico: ge.nombre_publico,
      nombreCompleto: ge.nombre_completo ?? ge.nombre_publico,
      ciudad: ge.ciudad ?? '',
      verificacionIdentidad: ge.verificacion_identidad,
      verificacionTexto: ge.verificacion_identidad_texto,
      ...(ge.notificado_en ? { notificado: enBogota(ge.notificado_en).instante } : {}),
      ...(ge.identidad_verificada_en ? { identidadVerificada: enBogota(ge.identidad_verificada_en).instante } : {}),
    };
    res.lineaGanador = ge.linea_tiempo.map(pasoDesdeApi);
  }
  const cerradas = instante(s.ventas_cerradas_en);
  if (cerradas) res.ventasCerradas = cerradas;
  const publicado = instante(s.resultado_publicado_en ?? ge?.resultado_publicado_en);
  if (publicado) res.resultadoPublicado = publicado;
  return res;
}

export function pasoDesdeApi(h: C.HitoSorteo): PasoLinea {
  return { paso: h.paso, titulo: h.titulo, estado: h.estado, ...(h.fecha ? { fecha: enBogota(h.fecha).instante } : {}) };
}

const PASO_DESEMBOLSO: Record<string, Liquidacion['linea'][number]['estado']> = {
  entrega_registrada: 'Entrega registrada',
  en_revision: 'En revisión',
  aprobado: 'Aprobado',
  transferido: 'Transferido',
};

export function liquidacionDesdeApi(l: C.LiquidacionSalida, umbral: number, cuentaTerminaEn = ''): Liquidacion {
  const extra: Partial<Liquidacion> = {
    estadoTexto: l.estado_desembolso_texto,
    ...(l.doble_aprobacion ? { textoDobleAprobacion: l.doble_aprobacion.texto } : {}),
    ...(l.cuenta_destino
      ? { cuentaDestino: { banco: l.cuenta_destino.banco, tipo: l.cuenta_destino.tipo_visible, titular: l.cuenta_destino.titular, terminaEn: l.cuenta_destino.ultimos4 } }
      : {}),
    ...(l.nivel_garantias === 'verificada' ? { comisionDescontada: l.comision_descontada ?? l.comision_causada } : {}),
  };
  // Segunda ronda: la API da la línea del desembolso con fechas, la doble aprobación y la cuenta de destino.
  if (l.linea_desembolso?.length) {
    const linea = l.linea_desembolso
      .filter((h) => h.paso in PASO_DESEMBOLSO && h.estado !== 'pendiente')
      .map((h) => ({
        estado: PASO_DESEMBOLSO[h.paso] ?? 'Entrega registrada',
        ...(h.fecha ? { fecha: enBogota(h.fecha).fecha } : {}),
        ...(h.estado === 'actual' ? { actual: true } : {}),
        ...(h.estado === 'actual' && l.nota ? { nota: l.nota } : {}),
      }));
    return {
      rifaId: l.rifa_codigo,
      ventas: l.ventas,
      pasarela: l.costo_pasarela,
      derechosAjustados: l.derechos_causados,
      devolucionDerechos: l.devolucion_derechos,
      comisionAjustada: l.comision_causada,
      devolucionComision: l.devolucion_comision,
      desembolso: l.desembolso,
      adelanto: l.pagado_por_adelantado,
      linea: linea.length ? linea : [{ estado: 'Entrega registrada', actual: true }],
      dobleAprobacion: l.doble_aprobacion?.requerida ?? l.desembolso > (l.doble_aprobacion?.umbral ?? umbral),
      cuentaTerminaEn: l.cuenta_destino?.ultimos4 ?? cuentaTerminaEn,
      ...extra,
    };
  }
  // Forma de la primera ronda (sin `linea_desembolso`): solo el estado actual.
  const orden = ['entrega_registrada', 'en_revision', 'aprobado', 'transferido'];
  const nombres = ['Entrega registrada', 'En revisión', 'Aprobado', 'Transferido'] as const;
  // `espera_entrega` (o cualquier estado anterior): aún no hay ningún paso hecho; la entrega va primero, sin fecha.
  const actual = orden.indexOf(l.estado_desembolso);
  if (actual < 0) {
    return {
      rifaId: l.rifa_codigo,
      ventas: l.ventas,
      pasarela: l.costo_pasarela,
      derechosAjustados: l.derechos_causados,
      devolucionDerechos: l.devolucion_derechos,
      comisionAjustada: l.comision_causada,
      devolucionComision: l.devolucion_comision,
      desembolso: l.desembolso,
      adelanto: l.pagado_por_adelantado,
      linea: [{ estado: 'Entrega registrada', actual: true, ...(l.nota ? { nota: l.nota } : {}) }],
      dobleAprobacion: l.desembolso > umbral,
      cuentaTerminaEn,
      ...extra,
    };
  }
  return {
    rifaId: l.rifa_codigo,
    ventas: l.ventas,
    pasarela: l.costo_pasarela,
    derechosAjustados: l.derechos_causados,
    devolucionDerechos: l.devolucion_derechos,
    comisionAjustada: l.comision_causada,
    devolucionComision: l.devolucion_comision,
    desembolso: l.desembolso,
    adelanto: l.pagado_por_adelantado,
    linea: nombres.slice(0, actual + 1).map((estado, i) => ({
      estado,
      ...(i === actual ? { fecha: enBogota(l.calculada_en).fecha } : {}),
      ...(i === actual && l.nota ? { nota: l.nota } : {}),
    })),
    dobleAprobacion: l.desembolso > umbral,
    cuentaTerminaEn,
    ...extra,
  };
}

// ---- R14: ventas de la rifa

/** `GET /rifador/rifas/{codigo}/ventas` → resumen de ventas. */
export function ventasDesdeApi(v: C.VentasRifaRespuesta): ResumenVentas {
  return {
    rifaId: v.rifa_codigo,
    ...(v.estado in ESTADOS ? { estado: estadoRifa(v.estado, v.estado_visible) } : {}),
    vendidos: v.total.boletos,
    reservados: v.reservados_ahora,
    disponibles: Math.max(0, v.emitidos - v.total.boletos - v.reservados_ahora),
    recaudo: v.total.recaudo,
    hoy: { boletos: v.hoy.boletos, recaudo: v.hoy.recaudo },
    compradoresDistintos: v.compradores_distintos,
    ...(typeof v.compras === 'number' ? { compras: v.compras } : {}),
    ...(v.por_departamento?.length ? { porDepartamento: v.por_departamento.map(({ nombre, boletos }) => ({ nombre, boletos })) } : {}),
    ultimosDias: v.por_dia.map((d) => ({ fecha: d.fecha.slice(0, 10), boletos: d.boletos })),
  };
}

const MEDIO: Record<string, Venta['medio']> = { pse: 'PSE', tarjeta: 'Tarjeta débito o crédito', nequi: 'Nequi', daviplata: 'Daviplata' };

/** Una venta reciente (`GET …/ventas/recientes`). La API no da un id: se arma con la hora y los números. */
export function ventaDesdeApi(v: C.VentaReciente, base = ''): Venta {
  const boletos = v.numeros
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n));
  return {
    id: `${v.hora}·${v.numeros}`,
    boletos,
    comprador: { alias: v.alias, nombre: v.alias, ciudad: '', ...fotoCompleta(base, v.foto_url) },
    instante: enBogota(v.hora).instante,
    total: v.total,
    medio: (v.medio && MEDIO[v.medio]) || 'PSE',
  };
}

// ---- R18: historial y documentos

export function rifaPasadaDesdeApi(h: C.HistorialFila): RifaPasada {
  const p: RifaPasada = {
    id: h.codigo,
    titulo: h.nombre ?? 'Rifa sin nombre',
    boletos: h.cantidad_boletos ?? 0,
    precio: h.precio_boleto ?? 0,
    vendidos: h.vendidos,
    loteria: LOTERIA.find(([re]) => re.test(h.loteria ?? ''))?.[1] ?? 'medellin',
    fechaSorteo: soloFecha(h.fecha_sorteo) ?? '',
    boletoGanador: h.ganador_numero ? Number(h.ganador_numero) : -1,
    entregado: soloFecha(h.entrega_fecha) ?? '',
    estado: estadoRifa(h.estado, h.estado_visible),
    boletosTexto: h.boletos_texto,
  };
  if (h.portada) p.fotosRef = [h.portada];
  if (h.ganador_numero) p.cifras = h.ganador_numero.length;
  if (h.sorteo_texto) p.sorteoTexto = h.sorteo_texto;
  if (h.ganador_texto) p.ganadorTexto = h.ganador_texto;
  return p;
}

export function documentoDesdeApi(d: C.DocumentoRifador): Documento {
  const doc: Documento = {
    id: d.rifa_codigo ? `${d.tipo}-${d.rifa_codigo}` : d.tipo,
    nombre: d.nombre,
    fecha: soloFecha(d.fecha) ?? '',
    tipo: d.tipo,
    grupo: d.grupo,
    estado: d.estado_visible,
  };
  if (d.detalle) doc.detalle = d.detalle;
  if (d.vence) doc.vence = d.vence.slice(0, 10);
  if (d.rifa_codigo) doc.rifaId = d.rifa_codigo;
  const archivo = (d as { archivo_ref?: string | null }).archivo_ref;
  if (archivo) doc.archivo = archivo;
  const nueva = d.renovacion;
  if (nueva) doc.renovacion = { estado: nueva.estado === 'devuelta' ? 'devuelto' : 'en revisión', enviada: soloFecha(nueva.enviada_en) ?? '', ...(nueva.motivo ? { motivo: nueva.motivo } : {}) };
  return doc;
}

/** `DatosPersona` → `SolicitudRegistro` del contrato. */
export function solicitudRegistro(tipo: 'natural' | 'juridica', p?: DatosPersona): C.SolicitudRegistro {
  const s: C.SolicitudRegistro = {
    tipo_persona: tipo,
    mayor_de_edad: p?.mayorDeEdad ?? false,
    acepta_terminos: p?.aceptaTerminos ?? false,
    autoriza_datos: p?.autorizaDatos ?? false,
  };
  if (p?.ciudad) s.ciudad = p.ciudad;
  if (tipo === 'natural') {
    if (p?.nombre) s.nombre_completo = p.nombre;
    if (p?.cedula) s.numero_cedula = p.cedula.replace(/\D/g, '');
  } else {
    if (p?.razonSocial) s.razon_social = p.razonSocial;
    if (p?.nit) s.nit = p.nit.replace(/\./g, '');
    if (p?.representante) s.representante_nombre = p.representante;
    if (p?.cedulaRepresentante) s.representante_cedula = p.cedulaRepresentante.replace(/\D/g, '');
    if (p?.certificado) s.certificado_camara_ref = p.certificado;
  }
  return s;
}

/**
 * @deprecated Desde la segunda ronda `GET /rifador/rifas/{codigo}/ventas` da las ventas de hoy por rifa.
 * Ventas de hoy de una rifa a partir del total de hoy de todas.
 */
export function ventasDeHoy(inicio: C.InicioRespuesta, vendidosRifa: number, precio: number): { boletos: number; recaudo: number } {
  const total = inicio.ventas_hoy?.boletos ?? 0;
  if (inicio.rifas_activas.length <= 1) return { boletos: total, recaudo: inicio.ventas_hoy?.recaudo ?? 0 };
  const boletos = Math.min(total, vendidosRifa);
  return { boletos, recaudo: boletos * precio };
}

// ---------------------------------------------------------------- Repositorio

export function crearRepositorioApi(opciones: OpcionesApi): RepositorioRifadores {
  let tokenMemoria: string | null = null;
  const leerToken = () => opciones.token?.() ?? tokenMemoria;
  const guardar = (t: string | null) => {
    tokenMemoria = t;
    opciones.guardarToken?.(t);
    if (!t) fijarMoneda(null);
    // Puede ser otra persona: lo que se recordaba de sus mensajes ya no sirve.
    conocidas.clear();
    rifaDePregunta.clear();
    charlaAsistente = null;
  };
  const memoria = crearMemoria(SE_RECUERDA);
  const pedir = crearCliente({ ...opciones, token: leerToken }, memoria);
  const urlApi = direccionDe(opciones);
  const pedirCrudo = crearClienteCrudo({ ...opciones, token: leerToken });
  let pendiente: { canal: 'correo' | 'celular'; destino: string; tipoPersona: 'natural' | 'juridica'; persona?: DatosPersona } | null = null;
  let reglasCache: Promise<ReglasRifa> | null = null;
  let categoriasCache: Promise<Categoria[]> | null = null;
  let entornoCache: Promise<C.InfoEntorno> | null = null;
  const numerosCache = new Map<string, { en: number; datos: Promise<NumerosApi> }>();

  const entorno = () => {
    entornoCache ??= pedir<C.InfoEntorno>('/entorno');
    entornoCache.catch(() => (entornoCache = null));
    return entornoCache;
  };

  /**
   * En ensayo, entra con el código del buzón simulado. Devuelve true si quedó con sesión.
   * Una sola entrada a la vez: las pantallas piden muchas cosas en paralelo y todas esperan la misma
   * (si cada una pidiera su código, cada código nuevo invalidaría el anterior).
   */
  let entrando: Promise<boolean> | null = null;
  /** La sesión la reemplazó otro dispositivo: no se vuelve a entrar sola (se pelearían las dos). */
  let reemplazada = false;
  /** Token que entró solo con `correoEnsayo`: cuando vence, se renueva sin preguntar. */
  let tokenEnsayo: string | null = null;
  let telefono: string | null = null;
  function entrarEnsayo(): Promise<boolean> {
    if (reemplazada) return Promise.resolve(false);
    entrando ??= intentarEntrar().finally(() => {
      entrando = null;
    });
    return entrando;
  }

  async function intentarEntrar(): Promise<boolean> {
    if (!opciones.correoEnsayo) return false;
    const e = await entorno();
    if (!e.es_ensayo) return false;
    const destino = opciones.correoEnsayo;
    await pedir<C.CodigoEnviado>('/acceso/codigos', { method: 'POST', json: { canal: 'correo', destino } });
    const buzon = await pedir<C.MensajeBuzon[]>(`/ensayo/buzon?destino=${encodeURIComponent(destino)}`);
    const ultimo = [...buzon].sort((a, b) => b.creado_en.localeCompare(a.creado_en))[0];
    const codigo = /\b(\d{6})\b/.exec(ultimo?.cuerpo ?? '')?.[1];
    if (!codigo) return false;
    const s = await pedir<C.SesionAbierta>('/acceso/sesiones', { method: 'POST', json: { canal: 'correo', destino, codigo, app: 'rifadores' } });
    tokenEnsayo = opciones.sesionEnCookie ? marcaDeSesion() : s.token;
    guardar(tokenEnsayo);
    return true;
  }

  /** Venció la sesión con la que alguien ingresó: nunca se cambia por la cuenta de ensayo. */
  function avisarVencida(huboSesion: boolean) {
    if (reemplazada) return;
    reemplazada = true;
    guardar(null);
    opciones.alSesionVencida?.(huboSesion);
  }

  /** Llamada con sesión: si no hay token (o venció) y es ensayo, entra y reintenta una vez. */
  const conSesion = <T>(ruta: string, init?: RequestInit & { json?: unknown }): Promise<T> =>
    protegida(async () => {
      const r = await pedir<T>(ruta, init);
      if (ruta === '/rifador/perfil' || ruta === '/rifador/inicio') fijarMoneda((r as { moneda?: string } | undefined)?.moneda);
      return r;
    });

  async function protegida<T>(llamar: () => Promise<T>): Promise<T> {
    if (!leerToken()) await entrarEnsayo();
    const usado = leerToken();
    try {
      return await llamar();
    } catch (e) {
      if (!(e instanceof ErrorRepositorio && e.codigo === 'no-autorizado')) throw e;
      if (e.codigoApi === SESION_REEMPLAZADA) {
        if (!reemplazada) {
          reemplazada = true;
          guardar(null);
          opciones.alSesionReemplazada?.(e.message);
        }
        throw e;
      }
      // Otra llamada ya renovó la sesión mientras esta iba en camino: basta con reintentar.
      const actual = leerToken();
      if (actual && actual !== usado) return llamar();
      const vencio = !!opciones.alSesionVencida && e instanceof ErrorApi && e.estadoHttp === 401;
      if (vencio && usado && usado !== tokenEnsayo) {
        avisarVencida(true);
        throw e;
      }
      if (await entrarEnsayo()) return llamar();
      if (vencio) avisarVencida(!!usado && usado !== tokenEnsayo);
      throw e;
    }
  }

  const reglas = () => {
    // `REGLAS` solo sirve de respaldo para un parámetro que la API no publique.
    reglasCache ??= (async () => {
      const [parametros, nivel] = await Promise.all([pedir<C.ParametrosSalida>('/parametros'), entorno().then((e) => e.nivel_garantias_defecto as NivelGarantias | undefined)]);
      return reglasDesdeParametros(parametros, REGLAS, nivel);
    })();
    reglasCache.catch(() => (reglasCache = null));
    return reglasCache;
  };

  async function filas(): Promise<C.RifaFila[]> {
    return (await conSesion<C.Pagina_RifaFila_>('/rifador/rifas?pagina=1&por_pagina=100')).items;
  }

  const detalle = (codigo: string) => conSesion<C.RifaDetalle>(`/rifador/rifas/${encodeURIComponent(codigo)}`);

  /** Todas las rifas con su detalle, en una sola petición. */
  async function filasConDetalle(): Promise<{ fila: C.RifaFila; detalle: C.RifaDetalle }[]> {
    const r = await conSesion<C.Pagina_RifaFila_>('/rifador/rifas?pagina=1&por_pagina=100&con_detalle=true');
    return Promise.all(r.items.map(async (fila) => ({ fila, detalle: fila.detalle ?? (await detalle(fila.codigo)) })));
  }

  const conteoDeInicio = (a: C.RifaInicio): Conteo => ({ vendidos: a.vendidos ?? 0, reservados: a.reservados ?? 0, ...(typeof a.disponibles === 'number' ? { disponibles: a.disponibles } : {}) });

  async function conteo(codigo: string): Promise<Conteo> {
    const inicio = await conSesion<C.InicioRespuesta>('/rifador/inicio');
    const activa = inicio.rifas_activas.find((r) => r.codigo === codigo);
    if (activa) return conteoDeInicio(activa);
    const fila = (await filas()).find((f) => f.codigo === codigo);
    return { vendidos: fila?.vendidos ?? 0, reservados: 0 };
  }

  /** Solo la pasarela dice si un pago pasó: se le pregunta al servidor hasta que lo sepa o se acabe la espera. */
  async function comoQuedoElPago(codigo: string, referencia: string): Promise<{ rifa: Rifa; pago: ResultadoPago }> {
    const limite = Date.now() + (opciones.esperaPagoMs ?? 20_000);
    for (;;) {
      const p = await conSesion<C.EstadoDePago>(`/pagos/${encodeURIComponent(referencia)}`);
      if (p.estado === 'pendiente' && Date.now() < limite) {
        await new Promise((listo) => setTimeout(listo, opciones.intervaloPagoMs ?? 1500));
        continue;
      }
      const pago: ResultadoPago = {
        aprobado: p.estado === 'aprobado',
        referencia,
        simulado: !/^https?:/.test(p.url_pasarela ?? 'https:'),
        ...(p.estado === 'pendiente' ? { pendiente: true as const } : {}),
        monto: p.monto,
        medio: p.medio,
        ...(p.resuelto_en ? { pagadoEn: p.resuelto_en } : {}),
      };
      return { rifa: await rifa(codigo), pago };
    }
  }

  async function rifa(codigo: string): Promise<Rifa> {
    const [d, c] = await Promise.all([detalle(codigo), conteo(codigo)]);
    return rifaDesdeDetalle(d, c);
  }

  function numeros(codigo: string): Promise<NumerosApi> {
    const c = numerosCache.get(codigo);
    if (c && Date.now() - c.en < 30_000) return c.datos;
    const datos = pedir<NumerosApi>(`/rifas/${encodeURIComponent(codigo)}/numeros`);
    numerosCache.set(codigo, { en: Date.now(), datos });
    datos.catch(() => numerosCache.delete(codigo));
    return datos;
  }

  /** `POST /archivos` (multipart: `proposito` antes que `archivo`). */
  async function subir(proposito: PropositoArchivo, archivo: ArchivoParaSubir, nombre?: string): Promise<ArchivoSubido> {
    const datos = new FormData();
    // La foto de una prueba (chasis, serial) es una evidencia: el servidor acepta imagen o PDF.
    datos.append('proposito', proposito === 'evidencia_foto' ? 'evidencia' : proposito);
    if (typeof Blob !== 'undefined' && archivo instanceof Blob) {
      const n = nombre ?? ('name' in archivo && typeof archivo.name === 'string' ? archivo.name : 'archivo');
      datos.append('archivo', archivo, n);
    } else {
      // React Native: { uri, name, type }; Expo necesita además los bytes.
      const { leerArchivo } = opciones;
      const { uri } = archivo as { uri: string };
      datos.append('archivo', { ...archivo, ...(leerArchivo ? { bytes: () => leerArchivo(uri) } : {}) } as unknown as Blob);
    }
    const a = await conSesion<C.ArchivoSalida>('/archivos', { method: 'POST', body: datos }).catch((e: unknown) => {
      // El servidor nombra todos los tipos que recibe; aquí los documentos van solo en PDF y eso es lo que se ofrece.
      throw e instanceof ErrorRepositorio && e.codigoApi === 'TIPO_NO_PERMITIDO' ? new ErrorRepositorio(e.codigo, mensajeDeTipo(proposito), e.codigoApi, e.detalles) : e;
    });
    return { referencia: a.referencia, proposito, nombre: a.nombre, tipo: a.tipo_contenido, tamano: a.tamano };
  }

  async function perfilCompleto(): Promise<Rifador> {
    const [p, cuenta, publico, usuario] = await Promise.all([
      conSesion<C.PerfilRifadorRespuesta>('/rifador/perfil'),
      conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria').catch(() => null),
      conSesion<C.PerfilPublicoRespuesta>('/rifador/perfil-publico').catch(() => null),
      conSesion<C.UsuarioPublico>('/usuarios/yo').catch(() => null),
    ]);
    return rifadorDesdeApi(p, cuenta, publico, usuario);
  }

  const rutaRifa = (id: string) => `/rifador/rifas/${encodeURIComponent(id)}`;

  /** Cada cambio de un combo devuelve la rifa completa: se entrega su plan. */
  /** Unas rutas devuelven la rifa entera y otras solo el premio o la prueba: en ese caso se vuelve a leer la rifa. */
  async function cambiarPlan(id: string, resto: string, method: string, json?: unknown) {
    const d = await conSesion<Partial<C.RifaDetalle>>(`${rutaRifa(id)}${resto}`, { method, ...(json !== undefined ? { json } : {}) });
    return planDesdeApi(d.plan_premios ?? (await conSesion<C.RifaDetalle>(rutaRifa(id))).plan_premios);
  }

  const cuentaParaApi = (c: DatosCuenta & { codigo?: string }) => ({
    banco: c.banco,
    tipo: c.tipo.toLowerCase(),
    numero: c.numero,
    numero_confirmacion: c.numero,
    certificacion_ref: c.certificacion ?? 'certificacion-bancaria.pdf',
    titular_certificacion: c.titular,
    ...(c.codigo ? { codigo: c.codigo } : {}),
  });

  // ---- Mensajes: lo que hace falta recordar entre llamadas
  const conocidas = new Map<string, ConversacionApi>();
  /** De qué rifa es cada pregunta: la respuesta de `PUT …/respuesta` no lo repite. */
  const rifaDePregunta = new Map<string, string>();
  /** Una sola conversación con el asistente por sesión de la app. */
  let charlaAsistente: Promise<string> | null = null;

  const conversacion = async (id: string): Promise<ConversacionApi> => {
    const c = conocidas.get(id) ?? (await conSesion<ConversacionApi>(`/conversaciones/${encodeURIComponent(id)}`));
    conocidas.set(id, c);
    return c;
  };
  const marcarLeida = (id: string) => conSesion<unknown>(`/conversaciones/${encodeURIComponent(id)}/lectura`, { method: 'POST', json: {} }).then(() => undefined);
  const grupo = async (id: string) => grupoDesdeApi(await conSesion<GrupoApi>(`/grupos/${encodeURIComponent(id)}`));

  /** Recorre las páginas de una lista con cursor, hasta 200 elementos. */
  async function todas<T>(ruta: string): Promise<T[]> {
    const lista: T[] = [];
    let cursor: string | null = null;
    do {
      const r: { items: T[]; siguiente_cursor: string | null } = await conSesion(`${ruta}${ruta.includes('?') ? '&' : '?'}limite=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      lista.push(...r.items);
      cursor = r.siguiente_cursor;
    } while (cursor && lista.length < 200);
    return lista;
  }

  /** En un combo hay una entrega por premio. */
  const conPremio = (premioId?: string) => (premioId ? `?premio=${encodeURIComponent(premioId)}` : '');

  const noDisponible = (mensaje: string) => () => Promise.reject(new ErrorRepositorio('no-disponible', mensaje));

  return {
    ...crearServiciosApi({ conSesion, protegida, pedir, pedirPublico: crearClientePublico(opciones), pedirCrudo, todas, subir, rutaRifa, fotoDe: (ruta) => fotoCompleta(urlApi, ruta), olvidar: memoria.olvidar }, verificacionDesdeApi),
    origen: 'api',
    olvidar: () => {
      memoria.olvidar();
      numerosCache.clear();
    },

    // ---- Sesión y reglas
    obtenerSesion: async () => {
      const e = await entorno();
      let perfil: C.PerfilRifadorRespuesta;
      try {
        perfil = await conSesion<C.PerfilRifadorRespuesta>('/rifador/perfil');
      } catch (err) {
        if (err instanceof ErrorRepositorio && (err.codigo === 'no-autorizado' || err.codigo === 'no-encontrado')) return null;
        throw err;
      }
      const [cuenta, publico, usuario] = await Promise.all([
        conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria').catch(() => null),
        conSesion<C.PerfilPublicoRespuesta>('/rifador/perfil-publico').catch(() => null),
        conSesion<C.UsuarioPublico>('/usuarios/yo').catch(() => null),
      ]);
      const s: Sesion = { rifador: rifadorDesdeApi(perfil, cuenta, publico, usuario), hoy: enBogota(e.hora_servidor).fecha, ensayo: e.es_ensayo };
      return s;
    },
    registrarTelefono: async (token, plataforma) => {
      await conSesion('/usuarios/yo/dispositivos', { method: 'POST', json: { token, plataforma } });
      telefono = token;
    },
    llaveNavegador: async () => (await pedir<C.LlaveNavegador>('/avisos/navegador')).llave,
    cerrarSesion: async () => {
      const t = leerToken();
      const suyo = telefono;
      telefono = null;
      pendiente = null;
      tokenEnsayo = null;
      // Primero se avisa al servidor (la llamada lleva el token) y enseguida se borra aquí: sin conexión también se sale.
      const aviso = t
        ? (suyo ? pedir(`/usuarios/yo/dispositivos/${encodeURIComponent(suyo)}`, { method: 'DELETE' }).catch(() => undefined) : Promise.resolve())
            // El token (o la marca de la cookie) ya se borró de aquí: va puesto, para que la sesión se cierre después de quitar el teléfono.
            .then(() => pedir('/acceso/sesiones/actual', { method: 'DELETE', ...(suyo ? (opciones.sesionEnCookie ? { credentials: 'include' as const, headers: { 'X-Clover-App': 'rifadores' } } : { headers: { Authorization: `Bearer ${t}` } }) : {}) }))
            .catch(() => undefined)
        : undefined;
      guardar(null);
      await aviso;
    },
    obtenerReglas: () => reglas(),
    fechasDeLoteria: async (loteria, desde, hasta) =>
      (await pedir<C.FechaSalida[]>(`/loterias/${loteria}/fechas?desde=${desde}&hasta=${hasta}`)).map((f) => ({
        fecha: f.fecha,
        cierreVentas: f.cierre_ventas_en,
        ...(f.en_vez_de ? { enVezDe: f.en_vez_de } : {}),
      })),
    obtenerCategorias: () => {
      categoriasCache ??= pedir<C.CatalogoCategorias>('/categorias/catalogo').then(categoriasDesdeApi);
      categoriasCache.catch(() => (categoriasCache = null));
      return categoriasCache;
    },
    listarBancos: () => conSesion<string[]>('/rifador/cuenta-bancaria/bancos'),
    subirArchivo: (proposito, archivo, nombre) => subir(proposito, archivo, nombre),
    leerFactura: async (rifaId, referencia, { premioId, serial } = {}) => {
      const { lectura } = await conSesion<C.LeerFacturaSalida>(`${rutaRifa(rifaId)}/factura/lectura`, {
        method: 'POST',
        json: { archivo_ref: referencia, ...(premioId ? { premio_id: premioId } : {}), ...(serial ? { serial } : {}) },
      });
      return facturaDesdeApi(lectura) ?? null;
    },
    leerSerial: async (rifaId, referencia, { premioId, factura } = {}) => {
      const { lectura } = await conSesion<C.LeerSerialSalida>(`${rutaRifa(rifaId)}/serial/lectura`, {
        method: 'POST',
        json: { archivo_ref: referencia, ...(premioId ? { premio_id: premioId } : {}), ...(factura ? { factura_ref: factura } : {}) },
      });
      if (!lectura) return null;
      return {
        ...(lectura.serial ? { serial: lectura.serial } : {}),
        ...(lectura.motor ? { motor: lectura.motor } : {}),
        ...(lectura.en_factura ? { enFactura: lectura.en_factura } : {}),
      };
    },
    leerCertificacion: async (referencia) => {
      const l = await conSesion<C.LecturaCertificacion>('/rifador/cuenta-bancaria/certificacion', { method: 'POST', json: { certificacion_ref: referencia } });
      return {
        leida: l.leida,
        ...(l.banco ? { banco: l.banco } : {}),
        ...(l.tipo ? { tipo: l.tipo === 'ahorros' ? ('Ahorros' as const) : ('Corriente' as const) } : {}),
        ...(l.numero ? { numero: l.numero } : {}),
        ...(l.expedida ? { expedida: l.expedida.split('-').reverse().join('/') } : {}),
      };
    },

    // ---- Alta
    registrar: async (datos) => {
      pendiente = { canal: datos.medio, destino: datos.contacto, tipoPersona: datos.tipoPersona, ...(datos.persona ? { persona: datos.persona } : {}) };
      const r = await pedir<C.CodigoEnviado>('/acceso/codigos', { method: 'POST', json: { canal: datos.medio, destino: datos.contacto } });
      return { codigoEnviadoA: r.destino, segundosParaReenviar: Math.max(0, Math.round((Date.parse(r.reenviar_desde) - Date.now()) / 1000)) };
    },
    verificarCodigo: async (codigo) => {
      if (!pendiente) throw new ErrorRepositorio('invalido', 'Primero escribe tu correo o tu celular.');
      try {
        const s = await pedir<C.SesionAbierta>('/acceso/sesiones', {
          method: 'POST',
          json: { canal: pendiente.canal, destino: pendiente.destino, codigo, app: 'rifadores' },
        });
        guardar(opciones.sesionEnCookie ? marcaDeSesion() : s.token);
        reemplazada = false;
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === 'invalido') {
          const quedan = e.detalles.intentos_restantes;
          return { valido: false, codigoApi: e.codigoApi, mensaje: e.message, ...(typeof quedan === 'number' ? { intentosRestantes: quedan } : {}) };
        }
        throw e;
      }
      // Con la sesión abierta, el certificado de Cámara se sube y va su referencia en el registro.
      let persona = pendiente.persona;
      if (persona?.certificadoArchivo) {
        const a = await subir('certificado_camara', persona.certificadoArchivo, persona.certificado);
        persona = { ...persona, certificado: a.referencia };
      }
      // El registro del rifador. Si ya estaba registrado, la API lo dice y se sigue.
      try {
        await pedir('/rifador/registro', { method: 'POST', json: solicitudRegistro(pendiente.tipoPersona, persona) });
      } catch (e) {
        // Ya tenía cuenta: el código lo dejó adentro. Cualquier otro choque (cédula o NIT de otra persona) se muestra.
        if (!(e instanceof ErrorApi && e.codigoApi === 'RIFADOR_YA_REGISTRADO')) throw e;
      }
      return { valido: true };
    },
    ingresoCelular: async () => (await entorno()).ingreso_celular === true,
    reenviarCodigo: async () => {
      if (!pendiente) throw new ErrorRepositorio('invalido', 'Primero escribe tu correo o tu celular.');
      const r = await pedir<C.CodigoEnviado>('/acceso/codigos', { method: 'POST', json: { canal: pendiente.canal, destino: pendiente.destino } });
      return { segundosParaReenviar: Math.max(0, Math.round((Date.parse(r.reenviar_desde) - Date.now()) / 1000)) };
    },
    enviarIdentidad: async (docs) =>
      verificacionDesdeApi(
        await conSesion<C.EstadoVerificacionRespuesta>('/rifador/verificacion', {
          method: 'POST',
          json: {
            cedula_frente_ref: docs.frente,
            cedula_reverso_ref: docs.reverso,
            selfie_ref: docs.selfie,
            biometria_autorizada: docs.autorizaBiometricos,
            ...(docs.escenarioEnsayo ? { escenario: docs.escenarioEnsayo } : {}),
          },
        }),
      ),
    revisarCedula: async (lado, foto) => {
      const { referencia } = await subir('identidad', foto, `cedula-${lado}.jpg`);
      await conSesion('/identidad/documento/lado', { method: 'POST', json: { archivo: referencia, lado } });
      return referencia;
    },
    avanceIdentidad: async () => {
      const a = await conSesion<C.AvanceSalida>('/identidad/avance');
      return { ...(a.frente ? { frente: a.frente } : {}), ...(a.respaldo ? { reverso: a.respaldo } : {}), ...(a.selfie ? { selfie: a.selfie } : {}) };
    },
    empezarPruebaVida: async () => pruebaVidaDesdeApi(await conSesion<C.PruebaSalida>('/identidad/rostro', { method: 'POST', json: { biometria_autorizada: true } })),
    pasoPruebaVida: async (id, paso, foto) => {
      const { referencia } = await subir('identidad', foto, `rostro-${paso}.jpg`);
      return pruebaVidaDesdeApi(await conSesion<C.PruebaSalida>(`/identidad/rostro/${encodeURIComponent(id)}/pasos`, { method: 'POST', json: { paso, archivo: referencia } }));
    },
    obtenerVerificacion: async () => {
      try {
        const v = await conSesion<C.EstadoVerificacionRespuesta>('/rifador/verificacion');
        return v.estado === 'sin_enviar' ? null : verificacionDesdeApi(v);
      } catch (e) {
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return null;
        throw e;
      }
    },
    guardarCuentaBancaria: async (c) =>
      cuentaDesdeApi(
        await conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria', {
          method: 'PUT',
          json: cuentaParaApi(c),
        }),
      ),
    // Una cuenta nueva o cambiada se confirma con un código al correo o al celular de la persona.
    pedirCodigoCuenta: async (c, canal) =>
      codigoDesdeApi(await conSesion<CodigoApi>('/rifador/cuenta-bancaria/codigo', { method: 'POST', json: { ...cuentaParaApi(c), ...(canal ? { canal } : {}) } })),
    recordarCuentaBancaria: async () => {
      const r = await conSesion<C.RecordatorioBanco>('/rifador/cuenta-bancaria/recordatorio', { method: 'POST' });
      const proximo = instante(r.proximo_en);
      return { texto: r.texto, ...(r.enviado_a ? { enviadoA: r.enviado_a } : {}), ...(proximo ? { proximo } : {}) };
    },
    revisarRegistro: async ({ tipoPersona, contacto, medio, persona }) => {
      const cedula = tipoPersona === 'juridica' ? persona?.cedulaRepresentante : persona?.cedula;
      const r = await pedir<C.ValidacionRegistro>('/rifador/registro/validacion', {
        method: 'POST',
        json: {
          tipo_persona: tipoPersona,
          canal: medio,
          destino: contacto,
          ...(tipoPersona === 'juridica' && persona?.nit ? { nit: persona.nit } : {}),
          ...(cedula ? { cedula } : {}),
        } satisfies C.SolicitudValidacion,
      });
      return {
        puedeSeguir: r.puede_seguir,
        campos: r.campos.map((c) => ({ campo: c.campo === 'nit' || c.campo === 'cedula' || c.campo === 'destino' ? c.campo : ('datos' as const), codigo: c.codigo, mensaje: c.mensaje })),
        aviso: r.aviso,
      };
    },
    obtenerRifador: () => perfilCompleto(),
    // Perfil público (R19): la API edita descripción, ciudad y foto; el nombre sale de la verificación.
    actualizarPerfil: async (cambios) => {
      const cuerpo: C.SolicitudPerfilPublico = {};
      if (cambios.descripcion !== undefined) cuerpo.descripcion = cambios.descripcion;
      if (cambios.ciudad !== undefined) cuerpo.ciudad = cambios.ciudad;
      if (cambios.fotoRef !== undefined) cuerpo.foto_ref = cambios.fotoRef;
      if (Object.keys(cuerpo).length) await conSesion('/rifador/perfil-publico', { method: 'PATCH', json: cuerpo });
      return perfilCompleto();
    },
    sugerirCiudad: async (punto) => {
      if (!punto) {
        const { ciudad } = await conSesion<C.CiudadSugerida>('/rifador/perfil-publico/ciudad-sugerida');
        return ciudad ? ciudadCorta(ciudad) : null;
      }
      // Con dos decimales (más o menos un kilómetro) alcanza para saber el municipio: el punto exacto no se manda.
      const q = new URLSearchParams({ latitud: punto.latitud.toFixed(2), longitud: punto.longitud.toFixed(2) });
      const { municipio } = await pedir<C.UbicacionSalida>(`/municipios/ubicacion?${q}`);
      return municipio ? ciudadCorta(nombrePropio(municipio.nombre)) : null;
    },

    // ---- Inicio y rifas
    obtenerInicio: async () => {
      const [i, todas] = await Promise.all([conSesion<C.InicioRespuesta>('/rifador/inicio'), filasConDetalle()]);
      const rifas = await Promise.all(
        i.rifas_activas.map(async (a) =>
          rifaDesdeDetalle(todas.find((x) => x.fila.codigo === a.codigo)?.detalle ?? (await detalle(a.codigo)), conteoDeInicio(a)),
        ),
      );
      // El inicio todavía no trae los mensajes sin leer: los da su propio contador. Si falla, queda sin número.
      const sinLeer = i.mensajes_sin_leer ?? (await conSesion<{ no_leidos: number }>('/mensajes/contador').then((c) => c.no_leidos, () => null));
      return { ...inicioDesdeApi(i, rifas), mensajesSinLeer: sinLeer };
    },
    listarRifas: async () => (await filasConDetalle()).map((x) => rifaDesdeDetalle(x.detalle, { vendidos: x.fila.vendidos, reservados: 0 })),
    obtenerRifa: (id) => rifa(id),
    listarHistorial: async () => {
      const r = await conSesion<C.Pagina_HistorialFila_>('/rifador/historial?pagina=1&por_pagina=100');
      return r.items.map(rifaPasadaDesdeApi);
    },
    listarDocumentos: async () => {
      const r = await conSesion<{ items: C.DocumentoRifador[] } | C.DocumentoRifador[]>('/rifador/documentos');
      return (Array.isArray(r) ? r : r.items).map(documentoDesdeApi);
    },
    renovarCertificado: async (archivo, nombre) => {
      const { referencia } = await subir('certificado_camara', archivo, nombre);
      return (await conSesion<{ items: C.DocumentoRifador[] }>('/rifador/documentos/certificado', { method: 'POST', json: { archivo_ref: referencia } })).items.map(documentoDesdeApi);
    },

    // ---- Crear rifa
    obtenerBorrador: async () => {
      const b = (await filasConDetalle()).find((x) => x.fila.estado === 'borrador');
      // Quien espera a que el servidor calcule algo lo relee: el borrador se pide fresco.
      return b ? borradorDesdeDetalle(await detalle(b.fila.codigo)) : null;
    },
    guardarBorrador: async (b) => {
      const guardada = /^RF-/.test(b.id);
      const actual = guardada ? await detalle(b.id) : await conSesion<C.RifaDetalle>('/rifador/rifas', { method: 'POST' });
      const codigo = actual.codigo;
      const base = rutaRifa(codigo);
      const esCombo = actual.plan_premios?.es_combo ?? false;
      const p = b.premio;
      if (esCombo) {
        // La categoría, el valor y las fotos son de cada premio (`guardarPremio`). El nombre lo arma el servidor
        // hasta que se escribe otro: solo va si cambió.
        const cambios = {
          ...(p.nombre !== undefined && p.nombre !== (actual.premio.nombre ?? '') ? { nombre: p.nombre || null } : {}),
          ...(p.descripcion !== undefined && p.descripcion !== (actual.premio.descripcion ?? '') ? { descripcion: p.descripcion || null } : {}),
          ...(p.videoRef && p.videoRef !== actual.premio.video ? { video: p.videoRef } : p.tieneVideo === false && actual.premio.video ? { video: null } : {}),
        };
        if (Object.keys(cambios).length) await conSesion(`${base}/premio?parcial=true`, { method: 'PUT', json: cambios });
      } else if (p.nombre || p.categoria || p.descripcion || p.valor || p.fotosRef?.length || p.videoRef || (p.fotosRef && actual.premio.fotos.length) || (p.tieneVideo === false && actual.premio.video)) {
        await conSesion(`${base}/premio?parcial=true`, {
          method: 'PUT',
          json: {
            nombre: p.nombre ?? null,
            descripcion: p.descripcion ?? null,
            categoria: p.categoria ?? null,
            valor: p.valor ?? null,
            // Las fotos y el video van por su referencia de `POST /archivos`. Sin referencias (borradores
            // viejos), en ensayo la API todavía acepta nombres de archivo.
            // Quitarlas todas también se guarda: si no, vuelven a salir al abrir el borrador.
            ...(p.fotosRef?.length || (p.fotosRef && actual.premio.fotos.length)
              ? { fotos: p.fotosRef }
              : p.fotos
                ? { fotos: Array.from({ length: p.fotos }, (_, i) => `foto-premio-${i + 1}.jpg`) }
                : {}),
            ...(p.videoRef ? { video: p.videoRef } : p.tieneVideo ? { video: 'video-premio.mp4' } : p.tieneVideo === false && actual.premio.video ? { video: null } : {}),
          },
        });
      }
      if (b.boletos || b.precio || b.compraMinima) {
        await conSesion(`${base}/numeros?parcial=true`, {
          method: 'PUT',
          json: { cantidad: b.boletos ?? null, precio: b.precio ?? null, ...(b.compraMinima ? { compra_minima: b.compraMinima.cantidad } : {}) },
        });
      }
      const tipo = b.tipoSorteo === 'aleatorio' ? 'gna' : 'loteria';
      if (b.tipoSorteo && tipo !== (actual.sorteo.tipo_sorteo ?? 'loteria')) await conSesion(`${base}/tipo-sorteo`, { method: 'PUT', json: { tipo_sorteo: tipo } });
      if (b.loteria || b.fechaSorteo || b.lugar) {
        await conSesion(`${base}/sorteo?parcial=true`, {
          method: 'PUT',
          json: {
            loteria: tipo === 'gna' ? null : (b.loteria ?? null),
            fecha: b.fechaSorteo ?? null,
            ...(tipo === 'gna' && b.horaSorteo ? { hora: b.horaSorteo } : {}),
            ...(b.lugar ? { lugar: { tipo: b.lugar.tipo, codigos: b.lugar.codigos } } : {}),
          },
        });
      }
      // Una rifa «Verificada por Clover» no lleva póliza: la API la rechaza (`POLIZA_NO_APLICA`).
      if (b.poliza && actual.nivel_garantias !== 'verificada') {
        await conSesion(`${base}/poliza?parcial=true`, {
          method: 'PUT',
          json: {
            modo: b.poliza.modo,
            numero: b.poliza.numero ?? null,
            valor_asegurado: b.poliza.valorAsegurado || null,
            ...(b.poliza.documentoRef ? { documento_ref: b.poliza.documentoRef } : {}),
          },
        });
      }
      if (!esCombo) {
        const guardadas = new Map(actual.evidencias.map((e) => [e.tipo, e]));
        // Van las pruebas nuevas, las que cambiaron de archivo y las que solo cambiaron de datos (chasis, motor…).
        const cargadas = b.evidencias.filter((x) => {
          if (!x.archivo && x.estado !== 'Cargada' && x.estado !== 'Aprobada') return false;
          const g = guardadas.get(x.id);
          return !g || (!!x.archivo && g.archivo_ref !== x.archivo) || cambianDatos(g.datos, x.datos);
        });
        for (const e of cargadas) {
          const g = guardadas.get(e.id);
          const datos = { ...datosPlanos(g?.datos), ...e.datos };
          await conSesion(`${base}/evidencias`, {
            method: 'POST',
            json: { tipo: e.id, archivo_ref: e.archivo ?? g?.archivo_ref ?? `${e.id}.pdf`, ...(Object.keys(datos).length ? { datos } : {}) },
          });
        }
      }
      return { ...borradorDesdeDetalle(await detalle(codigo)), paso: b.paso };
    },
    // `DELETE /rifador/rifas/{codigo}`: 204, o 409 `RIFA_NO_DESCARTABLE` / `PAGO_PREVIO_PENDIENTE` con su mensaje.
    descartarBorrador: async () => {
      const b = (await filas()).find((x) => x.estado === 'borrador');
      if (b) await conSesion(`/rifador/rifas/${encodeURIComponent(b.codigo)}`, { method: 'DELETE' });
    },
    pagarYEnviar: async (borradorId, medio = 'pse') => {
      const base = rutaRifa(borradorId);
      const [e, d] = await Promise.all([entorno(), detalle(borradorId)]);
      // «Verificada por Clover» no paga por adelantado: se envía directo a revisión.
      if (d.nivel_garantias === 'verificada') {
        await conSesion(`${base}/envio`, { method: 'POST', json: { confirma_veracidad: true, acepta_reglamento: true } });
        return { rifa: await rifa(borradorId), pago: { aprobado: true, referencia: '', simulado: e.es_ensayo, sinPago: true } };
      }
      let referencia: string;
      let url: string | null;
      try {
        const nuevo = await conSesion<C.PagoPrevioCreado>(`${base}/pago-previo`, {
          method: 'POST',
          json: { medio: medio.toLowerCase(), confirma_veracidad: true, acepta_reglamento: true },
        });
        referencia = nuevo.referencia;
        url = nuevo.url_pasarela;
      } catch (error) {
        // Ya había un pago abierto: se sigue con ese, para no cobrar dos veces.
        const previa = error instanceof ErrorApi && error.codigoApi === 'PAGO_PREVIO_PENDIENTE' ? (await detalle(borradorId)).pago_previo?.referencia : null;
        if (!previa) throw error;
        referencia = previa;
        url = (await conSesion<C.EstadoDePago>(`/pagos/${encodeURIComponent(previa)}`)).url_pasarela;
      }
      if (url && /^https?:/.test(url)) {
        if (!opciones.abrirPasarela) throw new ErrorRepositorio('no-disponible', 'Aquí no se puede abrir la página de pagos.');
        await opciones.abrirPasarela(url, referencia);
      } else if (e.es_ensayo) {
        // Sin una pasarela de verdad, quien paga decide el final del pago.
        await conSesion(`/ensayo/pasarela/${encodeURIComponent(referencia)}/resultado`, { method: 'POST', json: { resultado: 'aprobado' } });
      }
      return comoQuedoElPago(borradorId, referencia);
    },
    resultadoPagoPrevio: (rifaId, referencia) => comoQuedoElPago(rifaId, referencia),
    corregirRifa: async (id, evidenciaId, archivo, datos) => {
      const base = rutaRifa(id);
      if (archivo || datos) {
        const g = (await detalle(id)).evidencias.find((e) => e.tipo === evidenciaId);
        const ref = archivo ?? g?.archivo_ref;
        if (!ref) throw new ErrorRepositorio('invalido', 'Sube el archivo de esta prueba.');
        const todos = { ...datosPlanos(g?.datos), ...datos };
        await conSesion(`${base}/evidencias`, { method: 'POST', json: { tipo: evidenciaId, archivo_ref: ref, ...(Object.keys(todos).length ? { datos: todos } : {}) } });
      }
      await conSesion(`${base}/reenvio`, { method: 'POST' });
      return rifa(id);
    },
    publicarRifa: async (id) => {
      await conSesion(`${rutaRifa(id)}/publicacion`, { method: 'POST' });
      return rifa(id);
    },
    obtenerRespaldo: async (id) => {
      try {
        return respaldoDesdeApi(await conSesion<RespaldoApi>(`${rutaRifa(id)}/respaldo`));
      } catch (e) {
        // `RESPALDO_NO_APLICA`: lleva la póliza de una aseguradora.
        if (e instanceof ErrorApi && (e.codigo === 'no-encontrado' || e.codigoApi === 'RESPALDO_NO_APLICA')) return null;
        throw e;
      }
    },
    pedirCodigoRespaldo: async (id) => codigoDesdeApi(await conSesion<CodigoApi>(`${rutaRifa(id)}/respaldo/codigo`, { method: 'POST' })),
    firmarRespaldo: async (id, codigo) => respaldoDesdeApi(await conSesion<RespaldoApi>(`${rutaRifa(id)}/respaldo/firma`, { method: 'POST', json: { codigo, acepta: true } })),
    subirPolizaRespaldo: async (id, p) => respaldoDesdeApi(await conSesion<RespaldoApi>(`${rutaRifa(id)}/respaldo/poliza`, { method: 'PUT', json: polizaParaApi(p) })),
    pedirTopeRespaldo: async (id) => respaldoDesdeApi(await conSesion<RespaldoApi>(`${rutaRifa(id)}/respaldo/tope`, { method: 'POST' })),

    // ---- Dónde se vende
    buscarMunicipios: async (texto, departamento) => {
      const q = new URLSearchParams({ pagina: '1', por_pagina: '100' });
      if (texto.trim()) q.set('q', texto.trim());
      if (departamento) q.set('departamento', departamento);
      return (await pedir<C.Pagina_MunicipioSalida_>(`/municipios?${q}`)).items.map(municipioDesdeApi);
    },
    listarDepartamentos: async () => (await pedir<C.DepartamentoSalida[]>('/municipios/departamentos')).map(departamentoDesdeApi),
    bajarCompraMinima: async (id, cantidad) => {
      await conSesion(`${rutaRifa(id)}/compra-minima`, { method: 'PUT', json: { cantidad } });
      return rifa(id);
    },

    // ---- Combos
    cambiarModoPremio: (id, esCombo) => cambiarPlan(id, `/modo-premio`, 'PUT', { es_combo: esCombo }),
    agregarPremio: (id, p) => cambiarPlan(id, `/premios?parcial=true`, 'POST', entradaPremio(p)),
    guardarPremio: (id, premioId, p) => cambiarPlan(id, `/premios/${encodeURIComponent(premioId)}?parcial=true`, 'PUT', entradaPremio(p)),
    quitarPremio: (id, premioId) => cambiarPlan(id, `/premios/${encodeURIComponent(premioId)}`, 'DELETE'),
    ordenarPremios: (id, ids) => cambiarPlan(id, `/premios/orden`, 'PUT', { premios: ids }),
    guardarPruebaPremio: (id, premioId, { tipo, archivo, datos }) =>
      cambiarPlan(id, `/premios/${encodeURIComponent(premioId)}/evidencias`, 'POST', { tipo, archivo_ref: archivo, ...(datos ? { datos } : {}) }),
    guardarGastos: (id, quienPaga) => cambiarPlan(id, `/gastos`, 'PUT', { quien_paga: quienPaga }),

    // ---- Vender y cerrar
    obtenerVentas: async (rifaId) => {
      // Lo que queda a la venta lo dice el conteo de números: el de un boleto devuelto no es vendido ni disponible.
      const [ventas, n] = await Promise.all([
        conSesion<C.VentasRifaRespuesta>(`/rifador/rifas/${encodeURIComponent(rifaId)}/ventas`),
        numeros(rifaId).catch(() => null),
      ]);
      return { ...ventasDesdeApi(ventas), ...(n ? { disponibles: n.conteos.disponibles } : {}) };
    },
    ventasDeTodas: async () =>
      (await conSesion<C.VentasDeUnaRifa[]>('/rifador/ventas')).map((v) => ({
        rifaId: v.ventas.rifa_codigo,
        ventas: ventasDesdeApi(v.ventas),
        recientes: v.recientes.map((x) => ventaDesdeApi(x, urlApi)),
      })),
    listarVentasRecientes: async (rifaId, limite = 20) => {
      const r = await conSesion<C.Pagina_VentaReciente_>(
        `/rifador/rifas/${encodeURIComponent(rifaId)}/ventas/recientes?pagina=1&por_pagina=${Math.max(1, Math.min(100, limite))}`,
      );
      return r.items.map((x) => ventaDesdeApi(x, urlApi));
    },
    listarCompradores: async (rifaId, { orden = 'recientes', alias = '', cuantos = 20 } = {}) => {
      const items: CompradorDeRifa[] = [];
      const porPagina = Math.max(1, Math.min(100, cuantos));
      let total = 0;
      for (let pagina = 1; items.length < cuantos; pagina += 1) {
        const filtro = new URLSearchParams({ orden, ...(alias.trim() ? { alias: alias.trim() } : {}), pagina: String(pagina), por_pagina: String(porPagina) });
        const r = await conSesion<C.Pagina_CompradorDeRifa_>(`${rutaRifa(rifaId)}/compradores?${filtro.toString()}`);
        total = r.total;
        for (const c of r.items) {
          // Si alguien compra mientras se piden las páginas, una persona puede salir en dos.
          if (items.some((x) => x.clave === c.clave)) continue;
          items.push({ clave: c.clave, alias: c.alias, boletos: c.boletos, ultimaCompra: enBogota(c.ultima_compra).instante, ...(c.numero !== null ? { numero: c.numero } : {}), ...fotoCompleta(urlApi, c.foto_url) });
        }
        if (pagina >= r.paginas) break;
      }
      return { items: items.slice(0, cuantos), total };
    },
    obtenerMapa: async (rifaId, rango) => {
      const n = await numeros(rifaId);
      const total = n.conteos.emitidos;
      const desde = Math.max(0, rango?.desde ?? 0);
      const hasta = Math.min(total - 1, rango?.hasta ?? total - 1);
      const estados: EstadoNumero[] = [];
      // `/numeros/rango` acepta hasta 1.000 números por llamada.
      for (let a = desde; a <= hasta; a += 1000) {
        const b = Math.min(hasta, a + 999);
        const r = await pedir<RangoApi>(`/rifas/${encodeURIComponent(rifaId)}/numeros/rango?desde=${a}&hasta=${b}`);
        for (const x of r.numeros) estados[x.numero - desde] = ESTADO_NUMERO[x.estado] ?? 'Disponible';
      }
      const mapa: MapaNumeros = { rifaId, total, desde, estados: Array.from({ length: hasta - desde + 1 }, (_, i) => estados[i] ?? 'Disponible') };
      return mapa;
    },
    obtenerBloques: async (rifaId, tamanoBloque) => {
      const n = await numeros(rifaId);
      const bloques = n.bloques;
      const propio = n.tamano_bloque ?? (bloques[0] ? bloques[0].hasta - bloques[0].desde + 1 : 0);
      if (tamanoBloque && tamanoBloque !== propio) {
        throw new ErrorRepositorio('invalido', `La API agrupa los números en bloques de ${propio}.`);
      }
      return bloques.map<BloqueNumeros>((b) => {
        return { desde: b.desde, hasta: b.hasta, vendidos: b.vendidos, reservados: b.reservados, disponibles: b.disponibles };
      });
    },
    obtenerNumero: async (rifaId, n) => {
      const total = (await numeros(rifaId)).conteos.emitidos;
      if (!Number.isInteger(n) || n < 0 || n >= total) throw new ErrorRepositorio('invalido', 'Ese número no existe en esta rifa.');
      const r = await conSesion<C.NumeroVendido>(`${rutaRifa(rifaId)}/numeros/${n}`);
      return { numero: r.numero, estado: ESTADO_NUMERO[r.estado] ?? 'Disponible', ...(r.alias ? { comprador: r.alias } : {}), ...(r.comprado_en ? { comprado: enBogota(r.comprado_en).instante } : {}) };
    },
    obtenerResultado: async (rifaId) => {
      const r = resultadoDesdeApi(await conSesion<C.SorteoRifador>(`${rutaRifa(rifaId)}/sorteo`));
      // La ruta del sorteo siempre dice «pendiente»; si Clover ya verificó a quien ganó, lo sabe la de la entrega.
      if (r?.ganadorEntrega?.verificacionIdentidad !== 'pendiente') return r;
      return conIdentidad(r, await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega`).catch(() => null));
    },
    obtenerLiquidacion: async (rifaId) => {
      try {
        const [l, cuenta, desembolso] = await Promise.all([
          conSesion<C.LiquidacionSalida>(`${rutaRifa(rifaId)}/liquidacion`),
          conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria').catch(() => null),
          conSesion<DesembolsoApi>(`${rutaRifa(rifaId)}/desembolso`).catch(() => null),
        ]);
        const liquidacion = liquidacionDesdeApi(l, (await reglas()).umbralDobleAprobacion, cuenta?.ultimos4 ?? '');
        return desembolso ? conDesembolso(liquidacion, desembolso) : liquidacion;
      } catch (e) {
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return null;
        throw e;
      }
    },
    obtenerExtracto: async (desde, hasta) => extractoDesdeApi(await conSesion<ExtractoApi>(`/rifador/extracto?desde=${desde}&hasta=${hasta}`)),
    obtenerEntrega: async (rifaId, premioId) => {
      try {
        return entregaDesdeApi(await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega${conPremio(premioId)}`));
      } catch (e) {
        // `ENTREGA_NO_ENCONTRADA`: aún no hay a quién entregarle.
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return { rifaId, estado: 'Por coordinar' };
        throw e;
      }
    },
    proponerEntrega: async (rifaId, p, premioId) =>
      entregaDesdeApi(
        await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega/propuesta${conPremio(premioId)}`, {
          method: 'POST',
          json: {
            fecha: p.fecha,
            ...(p.franja ? { franja: p.franja } : {}),
            ...(p.hora ? { hora: p.hora } : {}),
            lugar: p.lugar,
            quien_entrega: p.quienEntrega,
            telefono: p.telefono,
            ...(p.comentario ? { comentario: p.comentario } : {}),
          },
        }),
      ),
    aceptarEntrega: async (rifaId, premioId, datos) =>
      entregaDesdeApi(
        await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega/aceptacion${conPremio(premioId)}`, {
          method: 'POST',
          ...(datos ? { json: { lugar: datos.lugar, quien_entrega: datos.quienEntrega, telefono: datos.telefono } } : {}),
        }),
      ),
    registrarActa: async (rifaId, acta, premioId) => {
      const ahora = enBogota((await pedir<C.InfoEntorno>('/entorno')).hora_servidor).instante;
      return entregaDesdeApi(await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega/acta${conPremio(premioId)}`, { method: 'POST', json: actaParaApi(acta, ahora) }));
    },
    guardarDeclaracionGanador: async (rifaId, archivoRef, premioId) => {
      await conSesion(`${rutaRifa(rifaId)}/entrega/declaracion-ganador${conPremio(premioId)}`, { method: 'PUT', json: { archivo_ref: archivoRef } });
    },
    guardarPasoVivienda: async (rifaId, paso, datos, premioId) =>
      entregaDesdeApi(await conSesion<EntregaApi>(`${rutaRifa(rifaId)}/entrega/vivienda/${paso}${conPremio(premioId)}`, { method: 'PUT', json: pasoViviendaParaApi(datos) })),
    // La forma vieja del acta no lleva fotos, firmas ni el código de quien ganó, y el servidor los exige: va `registrarActa`.
    registrarEntrega: noDisponible('Todavía no puedes registrar el acta por aquí. Escríbele a soporte de Clover y te ayudamos.'),

    // ---- Descargas
    listarDescargas: async (rifaId) => {
      const r = await conSesion<{ documentos: C.DocumentoSalida[] }>(`${rutaRifa(rifaId)}/documentos`);
      return r.documentos.map(descargaDesdeApi).filter((d) => d !== null);
    },
    descargarDocumento: async (pedido) => {
      const ruta = rutaDescarga(pedido);
      if (!ruta) throw new ErrorRepositorio('invalido', pedido.clave === 'archivo' ? 'Ese documento no está guardado.' : 'Elige de qué rifa es el documento.');
      const r = await protegida(() => pedirCrudo(ruta, { headers: { Accept: '*/*' } }));
      const formato = pedido.clave === 'sellos' ? 'csv' : (pedido.formato ?? 'pdf');
      return {
        nombre: nombreDescarga(r.headers.get('Content-Disposition'), `clover-${pedido.clave.replace(/_/g, '-')}${pedido.rifaId ? `-${pedido.rifaId.toLowerCase()}` : ''}.${formato}`),
        tipo: r.headers.get('Content-Type')?.split(';')[0] ?? TIPO_FORMATO[formato],
        contenido: await r.blob(),
      };
    },

    // ---- Transparencia del sorteo (TR2, TR3)
    obtenerDiaSorteo: async (rifaId) => diaSorteoDesdeApi(await conSesion<DiaSorteoApi>(`${rutaRifa(rifaId)}/dia-sorteo`)),
    pedirReprogramacion: async (rifaId, p) => {
      const d = await conSesion<DiaSorteoApi>(`${rutaRifa(rifaId)}/reprogramaciones`, { method: 'POST', json: { fecha_propuesta: `${p.fecha}T${p.hora}:00-05:00` } });
      const dia = diaSorteoDesdeApi(d);
      if (!dia) throw new ErrorRepositorio('no-encontrado', 'Esta rifa no tiene un sorteo con número aleatorio.');
      return dia;
    },
    obtenerSello: async (rifaId) => selloDesdeApi(await conSesion<SellosApi>(`${rutaRifa(rifaId)}/sellos`)),
    reporteSellos: async (rifaId) => (await protegida(() => pedirCrudo(`${rutaRifa(rifaId)}/sellos.csv`, { headers: { Accept: '*/*' } }))).text(),
    avisarSorteoAleatorio: async () => {
      await conSesion('/rifador/avisos/sorteo-aleatorio', { method: 'PUT' });
    },

    // ---- Videos
    listarVideos: async () => (await todas<VideoApi>('/rifador/videos')).map(videoDesdeApi),
    subirVideo: async (v) => {
      if (!v.archivoVideo || !v.duracionSegundos || !v.ancho || !v.alto) throw new ErrorRepositorio('invalido', 'No pudimos leer el video. Elígelo de nuevo.');
      const archivo = await subir('video_contenido', v.archivoVideo, v.archivo);
      const portada = v.portadaImagen ? await subir('portada_video', v.portadaImagen, 'portada') : null;
      return videoDesdeApi(
        await conSesion<VideoApi>('/rifador/videos', {
          method: 'POST',
          json: {
            rifa_codigo: v.rifaId,
            ...(v.titulo.trim() ? { titulo_video: v.titulo.trim() } : {}),
            texto: v.texto,
            duracion_segundos: Math.round(v.duracionSegundos),
            ancho: v.ancho,
            alto: v.alto,
            archivo_ref: archivo.referencia,
            ...(portada ? { portada_ref: portada.referencia } : { portada_segundo: Math.round(v.portadaSegundo) }),
            ...(v.premios ? { premios: v.premios } : {}),
          },
        }),
      );
    },
    retirarVideo: async (id) => videoDesdeApi(await conSesion<VideoApi>(`/rifador/videos/${encodeURIComponent(id)}/retiro`, { method: 'POST' })),

    // ---- Mensajes, canal y grupos
    listarConversaciones: async () => {
      // La bandeja no dice a quién bloqueaste: se cruza con la lista de bloqueos.
      const [r, bloqueos] = await Promise.all([
        conSesion<{ items: ConversacionApi[] }>('/mensajes/bandeja'),
        conSesion<{ items: { codigo: string }[] }>('/cuenta/bloqueos').catch(() => ({ items: [] })),
      ]);
      const bloqueadas = new Set(bloqueos.items.map((x) => x.codigo));
      r.items.forEach((c) => conocidas.set(c.codigo, c));
      return r.items.map((c) => ({ ...conversacionDesdeApi(c, urlApi), ...(c.contraparte && bloqueadas.has(c.contraparte.codigo) ? { bloqueada: true } : {}) }));
    },
    marcarLeida,
    listarMensajes: async (id) => {
      const r = await conSesion<{ items: MensajeChatApi[] }>(`/conversaciones/${encodeURIComponent(id)}/mensajes?limite=50`);
      // Abrir la conversación la deja leída; si ese aviso falla, los mensajes se muestran igual.
      void marcarLeida(id).catch(() => undefined);
      return r.items.map((m) => mensajeDesdeApi(m, id, urlApi));
    },
    enviarMensaje: async (id, texto, con = {}) => {
      const c = await conversacion(id);
      const foto = con.foto ? (await subir('adjunto_mensaje', con.foto)).referencia : null;
      const nombre = con.idCliente ? { id_cliente: con.idCliente } : {};
      // En el canal de la rifa no se conversa: lo que escribe quien la creó es una novedad.
      if (c.tipo === 'canal' && c.rifa) {
        return mensajeDesdeApi(await conSesion<MensajeChatApi>(`${rutaRifa(c.rifa.codigo)}/canal/novedades`, { method: 'POST', json: { texto, ...(foto ? { foto_ref: foto } : {}), ...nombre } }), id);
      }
      return mensajeDesdeApi(
        await conSesion<MensajeChatApi>(`/conversaciones/${encodeURIComponent(id)}/mensajes`, { method: 'POST', json: { texto, ...(foto ? { adjuntos: [foto] } : {}), ...(con.rifaId ? { rifa_codigo: con.rifaId } : {}), ...nombre } }),
        id,
      );
    },
    reportarConversacion: async (id, motivo) => {
      await conSesion('/reportes', { method: 'POST', json: { objeto_tipo: 'conversacion', objeto_id: id, motivo_codigo: motivoReporte(motivo), detalle: motivo } });
    },
    bloquearConversacion: async (id): Promise<Conversacion> => {
      const c = await conversacion(id);
      if (!c.contraparte) throw new ErrorRepositorio('invalido', 'Solo puedes bloquear a una persona.');
      await conSesion(`/bloqueos/${encodeURIComponent(c.contraparte.codigo)}`, { method: 'PUT' });
      conocidas.delete(id);
      return { ...conversacionDesdeApi(c, urlApi), bloqueada: true };
    },
    desbloquearConversacion: async (id): Promise<Conversacion> => {
      const c = await conversacion(id);
      if (!c.contraparte) throw new ErrorRepositorio('invalido', 'Solo puedes desbloquear a una persona.');
      await conSesion(`/bloqueos/${encodeURIComponent(c.contraparte.codigo)}`, { method: 'DELETE' });
      conocidas.delete(id);
      return conversacionDesdeApi(c, urlApi);
    },
    listarGrupos: async () => {
      const r = await conSesion<{ items: GrupoApi[]; cerrados?: GrupoApi[] }>('/grupos');
      // La lista no trae la descripción ni el enlace: están en cada grupo.
      // `items` los trae también: los cerrados llegan aparte y van al final.
      const abiertos = r.items.filter((g) => !r.cerrados?.some((c) => c.codigo === g.codigo));
      return Promise.all([...abiertos, ...(r.cerrados ?? [])].map((g) => grupo(g.codigo).catch(() => grupoDesdeApi(g))));
    },
    crearGrupo: async ({ foto, ...datos }) => {
      const ref = foto ? (await subir('foto_grupo', foto)).referencia : null;
      return grupoDesdeApi(await conSesion<GrupoApi>('/grupos', { method: 'POST', json: { ...datos, ...(ref ? { foto_ref: ref } : {}) } }));
    },
    unirseAGrupo: async (enlace) => {
      const codigo = enlace.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
      const g = await conSesion<{ codigo: string; nombre: string }>(`/grupos/enlace/${encodeURIComponent(codigo)}`);
      const r = await conSesion<{ mi_estado: string }>(`/grupos/${encodeURIComponent(g.codigo)}/union`, { method: 'POST', json: { enlace: codigo } });
      return { grupo: g.nombre, estado: r.mi_estado === 'activo' ? 'adentro' : 'pendiente' };
    },
    listarSolicitudesGrupo: async (id) => {
      const r = await conSesion<{ items: { codigo: string; nombre: string; foto_url?: string | null; solicitado_en: string }[] }>(`/grupos/${encodeURIComponent(id)}/solicitudes`);
      return r.items.map((x) => ({ persona: x.codigo, nombre: x.nombre, ...fotoCompleta(urlApi, x.foto_url), instante: enBogota(x.solicitado_en).instante }));
    },
    resolverSolicitudGrupo: async (id, persona, aceptar) => {
      await conSesion(`/grupos/${encodeURIComponent(id)}/solicitudes/${encodeURIComponent(persona)}/${aceptar ? 'aceptacion' : 'rechazo'}`, { method: 'POST' });
    },

    // ---- Preguntas de la ficha
    listarPreguntas: async () => {
      const listas = await Promise.all([todas<PreguntaApi>('/rifador/preguntas?estado=pendientes'), todas<PreguntaApi>('/rifador/preguntas?estado=respondidas')]);
      return listas.flat().map((p) => {
        rifaDePregunta.set(p.codigo, p.rifa_codigo ?? '');
        return preguntaDesdeApi(p);
      });
    },
    responderPregunta: async (id, respuesta) =>
      preguntaDesdeApi(await conSesion<PreguntaApi>(`/rifador/preguntas/${encodeURIComponent(id)}/respuesta`, { method: 'PUT', json: { texto: respuesta } }), rifaDePregunta.get(id)),

    // ---- Asistente y respuestas automáticas
    sugerenciasAsistente: async (contexto, referencia) => {
      if (contexto === 'pregunta' && referencia) {
        const p = await conSesion<{ sugerencia: string | null }>(`/asistente/preguntas/${encodeURIComponent(referencia)}/sugerencia`, { method: 'POST' });
        return p.sugerencia ? [{ id: `${referencia}-1`, titulo: 'Respuesta sugerida', texto: p.sugerencia, aplicable: true }] : [];
      }
      if (contexto !== 'chat' || !referencia) return [];
      const c = await conversacion(referencia);
      if (!c.rifa || c.tipo !== 'rifador') return [];
      const r = await conSesion<{ sugerencias: { texto: string }[] }>('/asistente/sugerencias-respuesta', {
        method: 'POST',
        json: { rifa_codigo: c.rifa.codigo, conversacion_id: referencia },
      });
      return r.sugerencias.map((x, i) => ({ id: `${referencia}-${i + 1}`, titulo: 'Respuesta sugerida', texto: x.texto, aplicable: true }));
    },
    preguntarAsistente: async (texto) => {
      charlaAsistente ??= conSesion<{ id: string }>('/asistente/conversaciones', { method: 'POST', json: { app: 'rifadores' } }).then((x) => x.id);
      charlaAsistente.catch(() => (charlaAsistente = null));
      const m = await conSesion<{ id: string; texto: string; creado_en: string }>(`/asistente/conversaciones/${encodeURIComponent(await charlaAsistente)}/mensajes`, { method: 'POST', json: { texto } });
      return { id: m.id, conversacionId: 'asistente', autor: 'sistema', texto: m.texto, instante: enBogota(m.creado_en).instante };
    },
    obtenerAutomaticas: async (rifaId) => automaticasDesdeApi(await conSesion<AutomaticasApi>(`${rutaRifa(rifaId)}/respuestas-automaticas`)),
    guardarAutomaticas: async (c) =>
      automaticasDesdeApi(
        await conSesion<AutomaticasApi>(`${rutaRifa(c.rifaId)}/respuestas-automaticas`, {
          method: 'PUT',
          json: { activa: c.activa, ...(c.modo ? { modo: c.modo } : {}), temas: TEMAS_API.filter((t) => c.temas[t]) },
        }),
      ),
    listarRegistroAutomatico: async (rifaId) => {
      const r = await conSesion<{ items: RegistroApi[] }>(`${rutaRifa(rifaId)}/respuestas-automaticas/registro?por_pagina=100`);
      return r.items.map((x) => registroDesdeApi(x, rifaId));
    },
    listarCasosSoporte: async () => (await conSesion<{ items: CasoApi[] }>('/rifador/soporte?por_pagina=100')).items.map(casoDesdeApi),
    abrirCasoSoporte: async (c) =>
      casoDesdeApi(await conSesion<CasoApi>('/rifador/soporte', { method: 'POST', json: { tipo: tipoSoporte(c.tema), descripcion: c.texto.trim(), asunto: c.tema, ...(c.rifaId ? { rifa_codigo: c.rifaId } : {}) } })),
  };
}

/** Cambió algún dato escrito a mano (chasis, motor, serial…) frente a lo que ya tiene el servidor. */
function cambianDatos(guardados: Record<string, unknown> | null | undefined, nuevos: Record<string, string | number> | undefined): boolean {
  const limpio = (v: unknown) => String(v ?? '').replace(/\s/g, '').toUpperCase();
  return Object.entries(nuevos ?? {}).some(([k, v]) => limpio(v) !== limpio(guardados?.[k]));
}
