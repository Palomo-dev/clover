/**
 * Repositorio del rifador contra la API de Clover (`docs/api/openapi.json`, tipos en `./contrato.ts`).
 *
 * - Lo que el contrato tiene «listo» va a la API (lista en `OPERACIONES_API`).
 * - Lo que el backend no trae en esta entrega (videos, mensajes, grupos, preguntas, asistente,
 *   respuestas automáticas, entrega del premio, casos de soporte) responde con los datos de ejemplo
 *   (`operacionesEjemplo()`), solo para el rifador sembrado; está en BRECHAS-api.md de la app web.
 * - Fechas: desde la segunda ronda (01/12/2026) la API escribe toda fecha con `-05:00`; se leen tal cual.
 * - En el entorno de ensayo, si no hay sesión y se pasó `correoEnsayo`, entra solo con el código del
 *   buzón simulado (`/ensayo/buzon`), para poder recorrer la app contra la API.
 */
import { crearRepositorioEjemplo } from '../ejemplo/repositorio-ejemplo';
import { RIFADOR } from '../ejemplo/datos';
import { cifrasBoleto, nombreMes } from '../formato';
import { ErrorRepositorio, type BloqueNumeros, type DatosPersona, type MapaNumeros, type RepositorioRifadores } from '../repositorio';
import type {
  ArchivoParaSubir,
  ArchivoSubido,
  BorradorRifa,
  Categoria,
  CuentaBancaria,
  Documento,
  EstadoNumero,
  EstadoRifa,
  Evidencia,
  HitoRevision,
  IdLoteria,
  Liquidacion,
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
import type * as C from './contrato';

// ---------------------------------------------------------------- Cobertura

/** Operaciones que hoy salen de la API. */
export const OPERACIONES_API = [
  'obtenerSesion',
  'obtenerReglas',
  'obtenerCategorias',
  'subirArchivo',
  'registrar',
  'verificarCodigo',
  'reenviarCodigo',
  'enviarIdentidad',
  'obtenerVerificacion',
  'guardarCuentaBancaria',
  'obtenerRifador',
  'actualizarPerfil',
  'obtenerInicio',
  'listarRifas',
  'listarHistorial',
  'listarDocumentos',
  'obtenerBorrador',
  'guardarBorrador',
  'descartarBorrador',
  'pagarYEnviar',
  'obtenerRifa',
  'corregirRifa',
  'publicarRifa',
  'obtenerVentas',
  'listarVentasRecientes',
  'obtenerMapa',
  'obtenerBloques',
  'obtenerNumero',
  'obtenerResultado',
  'obtenerLiquidacion',
] as const;

type Operacion = Exclude<keyof RepositorioRifadores, 'origen'>;

/** Operaciones que siguen con datos de ejemplo hasta que el contrato las ofrezca. */
export function operacionesEjemplo(repo: RepositorioRifadores): Operacion[] {
  return (Object.keys(repo) as (keyof RepositorioRifadores)[]).filter(
    (k): k is Operacion => k !== 'origen' && !(OPERACIONES_API as readonly string[]).includes(k),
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
  /** Solo en ensayo: correo con el que se entra solo, leyendo el código del buzón simulado. */
  correoEnsayo?: string;
  /** fetch inyectable para pruebas. */
  fetch?: typeof fetch;
  /**
   * Coljuegos 2025 (A-06, sesión única): la API cerró esta sesión porque la persona entró en otro dispositivo
   * (`401 SESION_REEMPLAZADA`). El repositorio borra el token, no vuelve a entrar solo y avisa con el mensaje
   * de la API; la app muestra «Abriste Clover en otro dispositivo» y lleva a ingresar.
   */
  alSesionReemplazada?: (mensaje: string) => void;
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
  ) {
    super(codigo, mensaje, codigoApi);
    this.name = 'ErrorApi';
  }
}

type Pedir = <T>(ruta: string, init?: RequestInit & { json?: unknown }) => Promise<T>;

export function crearCliente({ url: u, baseUrl, token, fetch: f }: OpcionesApi): Pedir {
  const url = (u ?? baseUrl ?? 'http://localhost:8000').replace(/\/$/, '');
  return async function pedir<T>(ruta: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
    const { json, ...resto } = init;
    const cabeceras = new Headers(resto.headers);
    cabeceras.set('Accept', 'application/json');
    // Con FormData (POST /archivos) el Content-Type con su separador lo pone fetch.
    if (json !== undefined) cabeceras.set('Content-Type', 'application/json');
    const t = token?.();
    if (t) cabeceras.set('Authorization', `Bearer ${t}`);
    let r: Response;
    try {
      r = await (f ?? fetch)(`${url}${ruta}`, { ...resto, headers: cabeceras, ...(json !== undefined ? { body: JSON.stringify(json) } : {}) });
    } catch {
      throw new ErrorRepositorio('red', 'No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.');
    }
    if (r.ok) return (r.status === 204 ? undefined : await r.json()) as T;
    let codigoApi = '';
    let mensaje = 'Algo salió mal. Inténtalo de nuevo.';
    try {
      const cuerpo = (await r.json()) as { error?: { codigo?: string; mensaje?: string }; detail?: unknown };
      if (cuerpo.error?.mensaje) mensaje = cuerpo.error.mensaje;
      else if (typeof cuerpo.detail === 'string') mensaje = cuerpo.detail;
      codigoApi = cuerpo.error?.codigo ?? '';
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
    throw new ErrorApi(codigo, mensaje, codigoApi, r.status);
  };
}

// ---------------------------------------------------------------- Traducciones

/**
 * Partes de una fecha de la API. Desde la segunda ronda toda fecha viene con la zona de Bogotá
 * (`2027-01-15T23:00:00-05:00`): se lee tal cual, sin convertir. También acepta `AAAA-MM-DD`.
 */
export function enBogota(iso: string): { fecha: string; hora: string; instante: string } {
  const fecha = iso.slice(0, 10);
  const hora = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : '00:00';
  const segundos = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(iso) ? iso.slice(17, 19) : '00';
  return { fecha, hora, instante: `${fecha}T${hora}:${segundos}-05:00` };
}

/** Fecha opcional de la API → `AAAA-MM-DD`, o `undefined`. */
const soloFecha = (iso: string | null | undefined): string | undefined => (iso ? enBogota(iso).fecha : undefined);
/** Instante opcional de la API → `…-05:00`, o `undefined`. */
const instante = (iso: string | null | undefined): string | undefined => (iso ? enBogota(iso).instante : undefined);

/** `01/12/2026` → `2026-12-01`. */
function isoDesdeTexto(texto: string | null | undefined): string | undefined {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(texto ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

const ESTADOS: Record<string, EstadoRifa> = {
  borrador: 'Borrador',
  en_revision: 'En revisión',
  aprobada: 'En revisión',
  con_observaciones: 'Con observaciones',
  devuelta: 'Con observaciones',
  radicada: 'Radicada',
  autorizada: 'Autorizada',
  en_venta: 'En venta',
  ventas_cerradas: 'Ventas cerradas',
  sorteo_por_confirmar: 'Ventas cerradas',
  sorteada: 'Sorteada',
  premio_entregado: 'Premio entregado',
  liquidada: 'Liquidada',
};
const VISIBLES = new Set<string>(Object.values(ESTADOS));

export function estadoRifa(codigo: string, visible?: string | null): EstadoRifa {
  return ESTADOS[codigo] ?? (visible && VISIBLES.has(visible) ? (visible as EstadoRifa) : 'En revisión');
}

const HITOS: Record<string, { estado: EstadoRifa; nota?: string }> = {
  enviada: { estado: 'En revisión', nota: 'Enviada' },
  con_observaciones: { estado: 'Con observaciones' },
  corregida: { estado: 'En revisión', nota: 'Corregida' },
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
export function reglasDesdeParametros(respuesta: ParametroApi[] | C.ParametrosSalida, base: ReglasRifa): ReglasRifa {
  const lista: ParametroApi[] = Array.isArray(respuesta) ? respuesta : (respuesta.parametros as ParametroApi[]);
  const tamanos = catalogoDesdeParametros(lista, Array.isArray(respuesta) ? undefined : respuesta.tamanos_rifa) ?? base.tamanos;
  return {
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
  };
}

function evidenciaDesdeApi(e: C.EvidenciaSalida): Evidencia {
  const id = (['factura', 'serial', 'propiedad'] as const).find((x) => x === e.tipo) ?? 'factura';
  const datos = Object.fromEntries(Object.entries(e.datos ?? {}).filter((x): x is [string, string | number] => typeof x[1] === 'string' || typeof x[1] === 'number'));
  return { id, nombre: NOMBRE_EVIDENCIA[id] ?? e.tipo, archivo: e.archivo_ref, estado: 'Cargada', ...(Object.keys(datos).length ? { datos } : {}) };
}

/** `RifaDetalle` del contrato → `Rifa` del dominio. `vendidos` y `reservados` vienen aparte. */
export function rifaDesdeDetalle(d: C.RifaDetalle, conteo: { vendidos: number; reservados: number } = { vendidos: 0, reservados: 0 }): Rifa {
  const sorteo = d.sorteo.fecha_sorteo ? enBogota(d.sorteo.fecha_sorteo) : null;
  // Solo los hechos (enviada, observaciones, corregida, radicada, autorizada, en venta). `en_revision`
  // marca dónde va la rifa, no es un hecho: si se tomara, R13 lo leería como una corrección.
  const linea: HitoRevision[] = d.linea_tiempo
    .filter((h) => h.fecha && h.estado !== 'pendiente' && h.clave in HITOS)
    .map((h) => {
      const base = HITOS[h.clave] ?? { estado: 'En revisión' as EstadoRifa };
      const nota = h.detalle ?? base.nota;
      return { estado: base.estado, fecha: enBogota(h.fecha as string).fecha, ...(nota ? { nota } : {}) };
    });
  const rifa: Rifa = {
    id: d.codigo,
    titulo: d.premio.nombre ?? 'Rifa sin nombre',
    estado: estadoRifa(d.estado, d.estado_visible),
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
    evidencias: d.evidencias.map(evidenciaDesdeApi),
    linea,
    creada: enBogota(d.creada_en).fecha,
    vendidos: conteo.vendidos,
    reservados: conteo.reservados,
    enlace: d.enlace ?? '',
    puedeDescartar: d.puede_descartar ?? false,
  };
  if (d.sorteo.cierre_ventas_en) rifa.cierreVentas = enBogota(d.sorteo.cierre_ventas_en).instante;
  if (d.numero_autorizacion) rifa.autorizacion = d.numero_autorizacion;
  if (d.enviada_en) rifa.enviada = enBogota(d.enviada_en).fecha;
  if (d.pago_previo?.comprobante_derechos) rifa.comprobanteDerechos = d.pago_previo.comprobante_derechos;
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
    evidencias: (['factura', 'serial', 'propiedad'] as const).map((id) => {
      const e = d.evidencias.find((x) => x.tipo === id);
      return e ? evidenciaDesdeApi(e) : { id, nombre: NOMBRE_EVIDENCIA[id] ?? id, estado: 'Pendiente' as const };
    }),
    actualizado: enBogota(d.actualizada_en).instante,
  };
  if (d.numeros.cantidad) b.boletos = d.numeros.cantidad;
  if (d.numeros.precio) b.precio = d.numeros.precio;
  if (d.sorteo.loteria?.codigo) b.loteria = d.sorteo.loteria.codigo as IdLoteria;
  if (d.sorteo.fecha_sorteo) b.fechaSorteo = enBogota(d.sorteo.fecha_sorteo).fecha;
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
  };
}

export function cuentaDesdeApi(c: C.CuentaBancariaRespuesta): CuentaBancaria {
  return {
    banco: c.banco,
    tipo: c.tipo === 'corriente' ? 'Corriente' : 'Ahorros',
    terminaEn: c.ultimos4,
    titular: c.titular,
    documentoTitular: c.nit_visible ?? '',
    verificada: c.confirmada,
  };
}

/**
 * Perfil de la API + cuenta + perfil público (R19) + contacto de la cuenta (`GET /usuarios/yo`).
 * `seguidores` llega en `null` mientras no exista la capa social.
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

const LOTERIA: [RegExp, IdLoteria][] = [[/manizales/i, 'manizales'], [/bogot/i, 'bogota'], [/boyac/i, 'boyaca'], [/medell/i, 'medellin']];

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
    vendidos: v.total.boletos,
    reservados: v.reservados_ahora,
    disponibles: Math.max(0, v.emitidos - v.total.boletos - v.reservados_ahora),
    recaudo: v.total.recaudo,
    hoy: { boletos: v.hoy.boletos, recaudo: v.hoy.recaudo },
    compradoresDistintos: v.compradores_distintos,
    ultimosDias: v.por_dia.map((d) => ({ fecha: d.fecha.slice(0, 10), boletos: d.boletos })),
  };
}

const MEDIO: Record<string, Venta['medio']> = { pse: 'PSE', tarjeta: 'Tarjeta débito o crédito', nequi: 'Nequi', daviplata: 'Daviplata' };

/** Una venta reciente (`GET …/ventas/recientes`). La API no da un id: se arma con la hora y los números. */
export function ventaDesdeApi(v: C.VentaReciente): Venta {
  const boletos = v.numeros
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n));
  return {
    id: `${v.hora}·${v.numeros}`,
    boletos,
    comprador: { alias: v.alias, nombre: v.nombre_publico, ciudad: '' },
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
  let esSemilla: Promise<boolean> | null = null;
  const leerToken = () => opciones.token?.() ?? tokenMemoria;
  const guardar = (t: string | null) => {
    tokenMemoria = t;
    opciones.guardarToken?.(t);
    // Otra persona: se vuelve a preguntar de quién es la sesión.
    esSemilla = null;
  };
  const pedir = crearCliente({ ...opciones, token: leerToken });
  const ejemplo = crearRepositorioEjemplo();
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
    guardar(s.token);
    return true;
  }

  /** Llamada con sesión: si no hay token (o venció) y es ensayo, entra y reintenta una vez. */
  async function conSesion<T>(ruta: string, init?: RequestInit & { json?: unknown }): Promise<T> {
    if (!leerToken()) await entrarEnsayo();
    const usado = leerToken();
    try {
      return await pedir<T>(ruta, init);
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
      if (actual && actual !== usado) return pedir<T>(ruta, init);
      if (await entrarEnsayo()) return pedir<T>(ruta, init);
      throw e;
    }
  }

  const reglas = () => {
    reglasCache ??= (async () => reglasDesdeParametros(await pedir<C.ParametrosSalida>('/parametros'), await ejemplo.obtenerReglas()))();
    reglasCache.catch(() => (reglasCache = null));
    return reglasCache;
  };

  async function filas(): Promise<C.RifaFila[]> {
    const r = await conSesion<C.RifaFila[] | C.Pagina_RifaFila_>('/rifador/rifas?pagina=1&por_pagina=100');
    return Array.isArray(r) ? r : r.items;
  }

  const detalle = (codigo: string) => conSesion<C.RifaDetalle>(`/rifador/rifas/${encodeURIComponent(codigo)}`);

  async function conteo(codigo: string): Promise<{ vendidos: number; reservados: number }> {
    const inicio = await conSesion<C.InicioRespuesta>('/rifador/inicio');
    const activa = inicio.rifas_activas.find((r) => r.codigo === codigo);
    if (activa) return { vendidos: activa.vendidos ?? 0, reservados: activa.reservados ?? 0 };
    const fila = (await filas()).find((f) => f.codigo === codigo);
    return { vendidos: fila?.vendidos ?? 0, reservados: 0 };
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
    datos.append('proposito', proposito);
    if (typeof Blob !== 'undefined' && archivo instanceof Blob) {
      const n = nombre ?? ('name' in archivo && typeof archivo.name === 'string' ? archivo.name : 'archivo');
      datos.append('archivo', archivo, n);
    } else {
      // React Native: { uri, name, type }.
      datos.append('archivo', archivo as unknown as Blob);
    }
    const a = await conSesion<C.ArchivoSalida>('/archivos', { method: 'POST', body: datos });
    return { referencia: a.referencia, proposito: a.proposito as PropositoArchivo, nombre: a.nombre, tipo: a.tipo_contenido, tamano: a.tamano };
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

  /**
   * Lo que el backend aún no tiene (mensajes, preguntas, videos, grupos, historial…) sale del ejemplo, que
   * es la historia de Motos del Valle. Solo se muestra a ese rifador; a cualquier otro se le devuelve vacío,
   * para no enseñarle mensajes o videos ajenos.
   */
  const delEjemplo = () => {
    esSemilla ??= conSesion<C.PerfilRifadorRespuesta>('/rifador/perfil')
      .then((p) => p.nombre_titular === RIFADOR.nombre)
      .catch(() => false);
    return esSemilla;
  };
  const soloSemilla =
    <A extends unknown[], T>(leer: (...a: A) => Promise<T>, vacio: T) =>
    async (...a: A): Promise<T> =>
      (await delEjemplo()) ? leer(...a) : vacio;

  return {
    ...ejemplo,
    origen: 'api',
    listarVideos: soloSemilla(ejemplo.listarVideos, []),
    listarConversaciones: soloSemilla(ejemplo.listarConversaciones, []),
    listarMensajes: soloSemilla(ejemplo.listarMensajes, []),
    listarGrupos: soloSemilla(ejemplo.listarGrupos, []),
    listarPreguntas: soloSemilla(ejemplo.listarPreguntas, []),
    listarRegistroAutomatico: soloSemilla(ejemplo.listarRegistroAutomatico, []),
    listarCasosSoporte: soloSemilla(ejemplo.listarCasosSoporte, []),
    // Transparencia del sorteo (TR2, TR3): el módulo del backend aún no existe; el ejemplo solo para el rifador sembrado.
    obtenerDiaSorteo: soloSemilla(ejemplo.obtenerDiaSorteo, null),
    obtenerSello: soloSemilla(ejemplo.obtenerSello, null),
    reporteSellos: soloSemilla(ejemplo.reporteSellos, 'numero,huella,estado,registro,fecha\n'),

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
    obtenerReglas: () => reglas(),
    obtenerCategorias: () => {
      categoriasCache ??= pedir<C.CatalogoCategorias>('/categorias/catalogo').then(categoriasDesdeApi);
      categoriasCache.catch(() => (categoriasCache = null));
      return categoriasCache;
    },
    subirArchivo: (proposito, archivo, nombre) => subir(proposito, archivo, nombre),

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
        guardar(s.token);
        reemplazada = false;
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === 'invalido') return { valido: false };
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
        if (!(e instanceof ErrorApi && e.estadoHttp === 409)) throw e;
      }
      return { valido: true };
    },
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
    obtenerVerificacion: async () => {
      try {
        return verificacionDesdeApi(await conSesion<C.EstadoVerificacionRespuesta>('/rifador/verificacion'));
      } catch (e) {
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return null;
        throw e;
      }
    },
    guardarCuentaBancaria: async (c) =>
      cuentaDesdeApi(
        await conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria', {
          method: 'PUT',
          json: {
            banco: c.banco,
            tipo: c.tipo.toLowerCase(),
            numero: c.numero,
            numero_confirmacion: c.numero,
            certificacion_ref: c.certificacion ?? 'certificacion-bancaria.pdf',
            titular_certificacion: c.titular,
          },
        }),
      ),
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

    // ---- Inicio y rifas
    obtenerInicio: async () => {
      const i = await conSesion<C.InicioRespuesta>('/rifador/inicio');
      const rifas = await Promise.all(
        i.rifas_activas.map(async (a) => rifaDesdeDetalle(await detalle(a.codigo), { vendidos: a.vendidos ?? 0, reservados: a.reservados ?? 0 })),
      );
      return inicioDesdeApi(i, rifas);
    },
    listarRifas: async () => {
      const f = await filas();
      return Promise.all(f.map(async (x) => rifaDesdeDetalle(await detalle(x.codigo), { vendidos: x.vendidos, reservados: 0 })));
    },
    obtenerRifa: (id) => rifa(id),
    listarHistorial: async () => {
      const r = await conSesion<C.Pagina_HistorialFila_>('/rifador/historial?pagina=1&por_pagina=100');
      return r.items.map(rifaPasadaDesdeApi);
    },
    listarDocumentos: async () => {
      const r = await conSesion<{ items: C.DocumentoRifador[] } | C.DocumentoRifador[]>('/rifador/documentos');
      return (Array.isArray(r) ? r : r.items).map(documentoDesdeApi);
    },

    // ---- Crear rifa
    obtenerBorrador: async () => {
      const b = (await filas()).find((x) => x.estado === 'borrador');
      return b ? borradorDesdeDetalle(await detalle(b.codigo)) : null;
    },
    guardarBorrador: async (b) => {
      let codigo = /^RF-/.test(b.id) ? b.id : '';
      if (!codigo) codigo = (await conSesion<C.RifaDetalle>('/rifador/rifas', { method: 'POST' })).codigo;
      const base = `/rifador/rifas/${encodeURIComponent(codigo)}`;
      const p = b.premio;
      if (p.nombre || p.categoria || p.descripcion || p.valor) {
        await conSesion(`${base}/premio?parcial=true`, {
          method: 'PUT',
          json: {
            nombre: p.nombre ?? null,
            categoria: p.categoria ?? null,
            descripcion: p.descripcion ?? null,
            valor: p.valor ?? null,
            // Las fotos y el video van por su referencia de `POST /archivos`. Sin referencias (borradores
            // viejos), en ensayo la API todavía acepta nombres de archivo.
            ...(p.fotosRef?.length
              ? { fotos: p.fotosRef }
              : p.fotos
                ? { fotos: Array.from({ length: p.fotos }, (_, i) => `foto-premio-${i + 1}.jpg`) }
                : {}),
            ...(p.videoRef ? { video: p.videoRef } : p.tieneVideo ? { video: 'video-premio.mp4' } : {}),
          },
        });
      }
      if (b.boletos || b.precio) await conSesion(`${base}/numeros?parcial=true`, { method: 'PUT', json: { cantidad: b.boletos ?? null, precio: b.precio ?? null } });
      if (b.loteria || b.fechaSorteo) await conSesion(`${base}/sorteo?parcial=true`, { method: 'PUT', json: { loteria: b.loteria ?? null, fecha: b.fechaSorteo ?? null } });
      if (b.poliza) {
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
      const actual = await detalle(codigo);
      const guardadas = new Map(actual.evidencias.map((e) => [e.tipo, e.archivo_ref]));
      // Cada evidencia va con la referencia de su archivo (`POST /archivos`): las nuevas y las que cambiaron de archivo.
      const cargadas = b.evidencias.filter(
        (x) => (x.archivo || x.estado === 'Cargada' || x.estado === 'Aprobada') && (!guardadas.has(x.id) || (!!x.archivo && guardadas.get(x.id) !== x.archivo)),
      );
      for (const e of cargadas) {
        await conSesion(`${base}/evidencias`, { method: 'POST', json: { tipo: e.id, archivo_ref: e.archivo ?? `${e.id}.pdf`, ...(e.datos ? { datos: e.datos } : {}) } });
      }
      return { ...borradorDesdeDetalle(await detalle(codigo)), paso: b.paso };
    },
    // `DELETE /rifador/rifas/{codigo}`: 204, o 409 `RIFA_NO_DESCARTABLE` / `PAGO_PREVIO_PENDIENTE` con su mensaje.
    descartarBorrador: async () => {
      const b = (await filas()).find((x) => x.estado === 'borrador');
      if (b) await conSesion(`/rifador/rifas/${encodeURIComponent(b.codigo)}`, { method: 'DELETE' });
    },
    pagarYEnviar: async (borradorId, medio = 'pse') => {
      const base = `/rifador/rifas/${encodeURIComponent(borradorId)}`;
      const pago = await conSesion<C.PagoPrevioCreado>(`${base}/pago-previo`, {
        method: 'POST',
        json: { medio: medio.toLowerCase(), confirma_veracidad: true, acepta_reglamento: true },
      });
      const e = await entorno();
      // La pasarela es simulada: en ensayo se aprueba el pago con el adaptador de ensayo.
      if (e.es_ensayo) await conSesion(`/ensayo/pasarela/${encodeURIComponent(pago.referencia)}/resultado`, { method: 'POST', json: { resultado: 'aprobado' } });
      const r = await rifa(borradorId);
      return { rifa: r, pago: { aprobado: true, referencia: pago.referencia, simulado: e.es_ensayo } };
    },
    corregirRifa: async (id, evidenciaId, archivo) => {
      const base = `/rifador/rifas/${encodeURIComponent(id)}`;
      await conSesion(`${base}/evidencias`, { method: 'POST', json: { tipo: evidenciaId, archivo_ref: archivo } });
      await conSesion(`${base}/reenvio`, { method: 'POST' });
      return rifa(id);
    },
    publicarRifa: async (id) => {
      await conSesion(`/rifador/rifas/${encodeURIComponent(id)}/publicacion`, { method: 'POST' });
      return rifa(id);
    },

    // ---- Vender y cerrar
    obtenerVentas: async (rifaId) => ventasDesdeApi(await conSesion<C.VentasRifaRespuesta>(`/rifador/rifas/${encodeURIComponent(rifaId)}/ventas`)),
    listarVentasRecientes: async (rifaId, limite = 20) => {
      const r = await conSesion<C.Pagina_VentaReciente_>(
        `/rifador/rifas/${encodeURIComponent(rifaId)}/ventas/recientes?pagina=1&por_pagina=${Math.max(1, Math.min(100, limite))}`,
      );
      return r.items.map(ventaDesdeApi);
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
      const r = await pedir<C.BusquedaNumero>(`/rifas/${encodeURIComponent(rifaId)}/numeros/${String(n).padStart(cifrasBoleto(total), '0')}`);
      return { numero: r.numero, estado: ESTADO_NUMERO[r.estado] ?? 'Disponible' };
    },
    obtenerResultado: async (rifaId) => resultadoDesdeApi(await conSesion<C.SorteoRifador>(`/rifador/rifas/${encodeURIComponent(rifaId)}/sorteo`)),
    obtenerLiquidacion: async (rifaId) => {
      try {
        const [l, cuenta] = await Promise.all([
          conSesion<C.LiquidacionSalida>(`/rifador/rifas/${encodeURIComponent(rifaId)}/liquidacion`),
          conSesion<C.CuentaBancariaRespuesta>('/rifador/cuenta-bancaria').catch(() => null),
        ]);
        return liquidacionDesdeApi(l, (await reglas()).umbralDobleAprobacion, cuenta?.ultimos4 ?? '');
      } catch (e) {
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return null;
        throw e;
      }
    },
  };
}
