/**
 * Repositorio contra el backend de Clover (contrato en `docs/api/openapi.json`, tipos en `./contrato`).
 *
 * - Todo sale de la API: aquí nunca se muestran datos de ejemplo. El mapeo está en `./mapeo`, `./mapeo-social`
 *   (comunidad, chat, grupos, Descubrir, asistente; ver `./social`) y `./mapeo-transparencia`.
 * - Lo que el contrato no cubre falla con `no_implementado` («Todavía no está disponible»). `faltantes` dice qué es.
 * - Sesión: guarda el token de `POST /acceso/sesiones` con `guardarToken` y lo lee con `token`;
 *   sin esas opciones, en memoria. Las reservas sin sesión guardan su `token_reserva` igual (`tokensReserva`).
 * - Registro del jugador (§3.3.2.1): `GET/PUT /cuenta/jugador`, `POST /cuenta/jugador/lecturas` (con las fotos
 *   subidas antes por `POST /archivos`), `POST /cuenta/jugador/confirmacion` y los municipios DIVIPOLA
 *   (`/municipios…`).
 * - Reclamos a soporte (C16): `/cuenta/reclamos…`; los soportes se suben antes con `POST /archivos`.
 * - Premio (C12–C14): `/premios…`; las fotos y la declaración se suben antes con `POST /archivos`.
 * - Norma (Coljuegos): ubicación en reservas y pagos (A-08), sesión única (A-06: `sesion_reemplazada` y
 *   `alPerderSesion`), parámetros (`parametros()`), y lectura tolerante de hash, estado de la norma y ventas
 *   suspendidas (A-09, A-10, A-14), que la API todavía no expone.
 * - Disponibilidad en vivo: `conteos` con ETag (`304` reutiliza el último) y `suscribirConteos` con
 *   Server-Sent Events, que degrada a consultar `conteos` cada 15 s si no hay `EventSource` o la conexión falla.
 */
import type { PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';
import {
  ErrorDatos,
  MAXIMO_NUMEROS_POR_CONSULTA,
  type BloqueNumeros,
  type BoletoConRifa,
  type CodigoError,
  type FiltroRifas,
  type OpcionesPremio,
  type RepositorioCompradores,
} from '../repositorio';
import type {
  ArchivoSubido,
  CatalogoCategorias,
  Comprador,
  DatosJugador,
  ImagenDocumento,
  LugarVenta,
  Municipio,
  ParametrosCompra,
  Reclamo,
  ConteosRifa,
  Cuenta,
  EventoLinea,
  Id,
  Numero,
  PreferenciasNotificacion,
  ResultadoPago,
  ResultadoSorteo,
  Rifa,
  ReclamoCuenta,
  ArchivoDescargado,
  DocumentoDescarga,
  TuLugar,
} from '../tipos';
import { crearCargado, halladaDe } from '../logica/busqueda';
import { codigoDeTarjeta } from '../logica/cobro';
import { MAXIMO_NUMEROS } from '../logica/reserva';
import { formatoCelular, limpiarCelular, tipoContacto, validarContacto } from '../logica/validaciones';
import { EDAD_MINIMA, edadEn, hayErrores, limpiarAlias, validarDatosJugador } from '../logica/registro';
import { alEsconderse, cadaTanto, conEspera, crearMemoria, esEsperaVencida, marcaDeSesion, SIN_RESPUESTA, type ReglaMemoria } from '@clover/tokens/red';
import { municipios as listaMunicipios } from '../ejemplo/municipios';
import { franjaApi } from '../logica/parametros';
import {
  OPERACIONES,
  type ArchivoSalida,
  type ClaveOperacion,
  type ConteosEnVivo,
  type CuentaSalida,
  type FichaSalida,
  type NumerosRifa,
  type Operaciones,
  type RegistroJugador,
  type TarjetaRifa,
} from './contrato';
import * as M from './mapeo';
import * as MT from './mapeo-transparencia';
import * as MR from './mapeo-respaldo';
import * as MS from './mapeo-social';
import { crearSocial } from './social';
import { crearControl } from './control';
import { crearVivo } from './vivo';
import { crearCuentaComunidad, type ContextoCuentaComunidad } from './cuenta-comunidad';
import type { CodigoIdioma } from '../internacional';
import type { ArchivoBoleto, RecordatorioSorteo, SorteoRifa, VerificacionSello } from '../transparencia';

export { OPERACIONES, RUTAS_PENDIENTES } from './contrato';
export * as mapeo from './mapeo';
export * as mapeoTransparencia from './mapeo-transparencia';
export * as mapeoSocial from './mapeo-social';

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
  /**
   * La web: la sesión va en una cookie que la página no puede leer. `token` y `guardarToken` manejan entonces una marca
   * que solo dice que hay sesión y cambia en cada ingreso.
   */
  sesionEnCookie?: boolean;
  /**
   * Dónde quedan los tokens de las reservas hechas sin sesión, por reserva. Sin esto viven en memoria y al recargar
   * la página la reserva deja de ser de esa persona hasta que vence.
   */
  tokensReserva?: { leer: () => Record<Id, string>; guardar: (tokens: Record<Id, string>) => void };
  /**
   * Los bytes de un archivo del teléfono. En Expo hace falta: su `fetch` no manda `{uri}` y la subida falla antes de salir.
   */
  leerArchivo?: (uri: string) => Promise<Uint8Array>;
  /** Para pruebas o entornos sin `fetch` global. */
  fetch?: typeof fetch;
  /**
   * Abre la página de la pasarela (`pagoExterno`). Mientras tanto, `pagar` sigue preguntando por el resultado, y
   * apenas lo sabe (o falla) llama a lo que esto devuelva: ahí se cierra la ventana.
   * Con la pasarela simulada no se usa: `pagar` decide el final con la ruta de ensayo del contrato.
   */
  abrirPasarela?: (url: string, referencia: string) => Promise<(() => void) | undefined>;
  /** Espera máxima por el resultado del pago, en milisegundos. Por defecto, 2 minutos (15 si se paga afuera). */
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
  /** Cada cuánto se consulta el sorteo en vivo (`suscribirSorteo`), en milisegundos. Por defecto, 5.000. */
  intervaloSorteoMs?: number;
  /** Cuánto esperar para volver a intentar los eventos después de una falla, en milisegundos. Por defecto, 60.000. */
  reintentoEventosMs?: number;
  /**
   * La API dejó de aceptar la sesión (el token ya se olvidó): `reemplazada` = se abrió Clover en otro dispositivo
   * (sesión única, `401 SESION_REEMPLAZADA`); `vencida` = cualquier otro 401 con sesión. La app muestra el aviso
   * y lleva a ingresar. La llamada que falló rechaza con `sesion_reemplazada` o `sin_sesion`.
   */
  alPerderSesion?: (motivo: 'reemplazada' | 'vencida') => void;
}

export interface RepositorioApi extends RepositorioCompradores {
  readonly modo: 'api';
  /** Métodos que el contrato no cubre: fallan con `no_implementado`. */
  readonly faltantes: string[];
}

/**
 * Lo que se recuerda un momento para no volver a pedirlo al pasar de una pantalla a otra. Aquí no van los números
 * libres, los conteos en vivo, las reservas, los pagos, los boletos, los límites, el sorteo ni un chat abierto.
 */
const SE_RECUERDA: readonly ReglaMemoria[] = [
  [/^\/rifas(\?|\/[^/?]+$)/, 15_000],
  [/^\/buscar\?/, 20_000],
  [/^\/rifas\/[^/]+\/(preguntas|documentos|garantias)(\?|$)/, 30_000],
  [/^\/rifadores\//, 60_000],
  [/^\/cuenta\/(rifas-guardadas|gustos)$/, 30_000],
  [/^\/(avisos\/no-leidos|mensajes\/bandeja)(\?|$)/, 10_000],
  [/^\/(categorias\/catalogo|paises|idiomas|entorno|municipios|ayuda\/preguntas|textos-legales\/)/, 300_000],
];

/** Cuánto sigue conectada una pestaña escondida, en milisegundos. */
const PACIENCIA_MS = 20_000;

/** Una búsqueda que no contesta en este tiempo se da por caída, y se busca en lo último que cargó. */
const ESPERA_BUSCAR_MS = 10_000;

/** Forma de los códigos de rifa de la API («RF-00142»). */
const CODIGO_RIFA_API = /^RF-\d+$/;
/** Rutas de C4 para bajar al detalle de los números. */
export const RUTA_RANGO = 'GET /rifas/{codigo}/numeros/rango' satisfies ClaveOperacion;
export const RUTA_NUMERO = 'GET /rifas/{codigo}/numeros/{numero}' satisfies ClaveOperacion;

/** Rutas del módulo `transparencia` del backend (TC1–TC5). */
export const RUTAS_TRANSPARENCIA = {
  sello: 'GET /boletos/{boleto_id}/sello',
  comprobar: 'GET /verificador/{codigo}/sello',
  pdf: 'POST /verificador/pdf',
  reporte: 'POST /verificador/reportes',
  sorteo: 'GET /rifas/{codigo}/sorteo-en-vivo',
  prueba: 'GET /rifas/{codigo}/prueba-sorteo',
} as const;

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
  DEMASIADOS_APARTADOS: 'no_disponible',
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
  SMS_RECHAZADO: 'codigo_no_enviado',
  SMS_NO_ENVIADO: 'codigo_no_enviado',
  CORREO_NO_ENVIADO: 'codigo_no_enviado',
  // Norma de Coljuegos
  SESION_REEMPLAZADA: 'sesion_reemplazada',
  DATOS_JUGADOR_INCOMPLETOS: 'registro_incompleto',
  DATOS_JUGADOR_POR_ACTUALIZAR: 'registro_por_actualizar',
  MENOR_DE_EDAD: 'menor_de_edad',
  DOCUMENTO_VENCIDO: 'documento_vencido',
  DOCUMENTO_EN_USO: 'documento_en_uso',
  DOCUMENTO_DISTINTO: 'documento_distinto',
  LECTOR_NO_CONFIGURADO: 'documento_ilegible',
  DOCUMENTO_NO_SIRVE: 'documento_ilegible',
  FOTO_NO_ABRE: 'documento_ilegible',
  ROSTRO_NO_SIRVE: 'rostro_no_sirve',
  PRUEBA_CERRADA: 'rostro_no_sirve',
  PASO_EQUIVOCADO: 'rostro_no_sirve',
  ARCHIVOS_INVALIDOS: 'documento_ilegible',
  VENTAS_SUSPENDIDAS: 'ventas_suspendidas',
  UBICACION_REQUERIDA: 'ubicacion_requerida',
  // Compra mínima y lugar de venta
  COMPRA_MINIMA: 'compra_minima',
  FUERA_DEL_LUGAR_DE_VENTA: 'fuera_de_lugar',
  LUGAR_DESCONOCIDO: 'lugar_desconocido',
  // Recordar un sorteo
  SORTEO_YA_PASO: 'paso_no_disponible',
  SORTEO_MUY_CERCA: 'paso_no_disponible',
  // El en vivo de un rifador
  EN_VIVO_CERRADO: 'paso_no_disponible',
  NO_PUEDES_COMENTAR: 'bloqueado',
  COMENTARIO_NO_ENCONTRADO: 'no_encontrado',
  // Premio (C12–C14)
  PREMIO_NO_ENCONTRADO: 'no_encontrado',
  CODIGO_NO_DISPONIBLE: 'paso_no_disponible',
  CODIGO_YA_USADO: 'codigo_usado',
  // Respaldo de entrega Clover
  RESPALDO_NO_EXISTE: 'no_encontrado',
  CASO_NO_ENCONTRADO: 'no_encontrado',
  PLAZO_VIGENTE: 'plazo_vigente',
  RESPALDO_YA_PEDIDO: 'paso_no_disponible',
  SIN_RESPALDO: 'paso_no_disponible',
  ENTREGA_CERRADA: 'paso_no_disponible',
  FALTA_VERIFICAR: 'paso_no_disponible',
  ENTREGA_PAUSADA: 'paso_no_disponible',
  CASO_EN_OTRO_PASO: 'paso_no_disponible',
  // Social
  PERFIL_NO_DISPONIBLE: 'no_encontrado',
  CONVERSACION_NO_ENCONTRADA: 'no_encontrado',
  GRUPO_NO_ENCONTRADO: 'no_encontrado',
  INVITACION_NO_ENCONTRADA: 'no_encontrado',
  SOLICITUD_NO_ENCONTRADA: 'no_encontrado',
  VIDEO_NO_ENCONTRADO: 'no_encontrado',
  OBJETIVO_NO_ENCONTRADO: 'no_encontrado',
  NO_PUEDES_ESCRIBIR: 'bloqueado',
  LIMITE_MENSAJES_DIA: 'demasiadas_consultas',
  LIMITE_ASISTENTE: 'demasiadas_consultas',
  // Regalos, gustos, idioma y país
  REGALO_NO_ENCONTRADO: 'no_encontrado',
  GANADOR_NO_ENCONTRADO: 'no_encontrado',
  REGALO_DATOS: 'datos_invalidos',
  DATOS_DEL_PAGO: 'datos_invalidos',
  CODIGO_DEL_PAGO: 'codigo_invalido',
  CODIGO_AGOTADO: 'codigo_invalido',
  SIN_MAS_CODIGOS: 'codigo_invalido',
  REGALO_DATOS_CERRADOS: 'paso_no_disponible',
  REGALO_DATOS_VENCIDOS: 'paso_no_disponible',
  REGALO_SIN_ENVIAR: 'paso_no_disponible',
  REGALO_SIN_ELEGIR: 'paso_no_disponible',
  REGALO_AVISO_TARDE: 'paso_no_disponible',
  REGALO_NO_PARTICIPAS: 'paso_no_disponible',
  REGALO_SIN_RECLAMO: 'paso_no_disponible',
  INFORMACION_LIMITE: 'paso_no_disponible',
  INFORMACION_REQUERIDA: 'datos_invalidos',
  MOTIVO_NO_APLICA: 'datos_invalidos',
  PAIS_YA_ACTIVO: 'paso_no_disponible',
  PAIS_NO_ENCONTRADO: 'no_encontrado',
  ENLACE_NO_VALIDO: 'no_encontrado',
  MOTIVO_INVALIDO: 'datos_invalidos',
  MOTIVO_REQUERIDO: 'datos_invalidos',
  DETALLE_LARGO: 'datos_invalidos',
  IDIOMA_NO_DISPONIBLE: 'no_disponible',
  PAIS_NO_DISPONIBLE: 'no_disponible',
  // Tu control
  LIMITE_DE_GASTO: 'limite_de_gasto',
  FALTA_LIMITE_EN_MONEDA: 'falta_limite',
  CUENTA_EN_PAUSA: 'cuenta_en_pausa',
  CUENTA_AUTOEXCLUIDA: 'cuenta_autoexcluida',
  RIFAS_OCULTAS: 'rifas_ocultas',
  VERIFICACION_PEDIDA: 'verificacion_pedida',
  VALOR_INVALIDO: 'datos_invalidos',
  LIMITES_NO_CUADRAN: 'datos_invalidos',
  SIN_CAMBIOS: 'datos_invalidos',
  LIMITE_OBLIGATORIO: 'paso_no_disponible',
  LIMITE_NO_ENCONTRADO: 'no_encontrado',
  SIN_CAMBIO_EN_ESPERA: 'paso_no_disponible',
  TODAVIA_EN_ESPERA: 'paso_no_disponible',
  PAUSA_INVALIDA: 'datos_invalidos',
  PAUSA_MAXIMA: 'paso_no_disponible',
  AUTOEXCLUSION_NO_SE_ACORTA: 'paso_no_disponible',
  AUTOEXCLUSION_NO_ENCONTRADA: 'no_encontrado',
  AUTOEXCLUSION_VIGENTE: 'paso_no_disponible',
  AUTOEXCLUSION_DE_OTRA_CUENTA: 'paso_no_disponible',
  REGRESO_YA_PEDIDO: 'paso_no_disponible',
  REGRESO_NO_PEDIDO: 'paso_no_disponible',
};

/** Campo del registro al que apunta cada error de `PUT /cuenta/jugador` que no trae `detalles.campo`. */
const CAMPO_DEL_ERROR: Record<string, keyof DatosJugador> = {
  MENOR_DE_EDAD: 'fechaNacimiento',
  DOCUMENTO_VENCIDO: 'vencimientoDocumento',
  DOCUMENTO_EN_USO: 'numeroIdentificacion',
  DOCUMENTO_DISTINTO: 'numeroIdentificacion',
  DOCUMENTO_INVALIDO: 'numeroIdentificacion',
  CELULAR_INVALIDO: 'celular',
  CORREO_INVALIDO: 'correo',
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
    case 423:
      return 'ventas_suspendidas';
    case 429:
      return 'demasiadas_consultas';
    case 501:
      return 'no_implementado';
    default:
      return 'desconocido';
  }
}

/** Los datos de `registrar` que la API puede rechazar por separado. */
export type CampoRegistro = 'nombre' | 'apellido' | 'documento';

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
  /** En `registro_incompleto`: los campos de `DatosJugador` que faltan. */
  faltan?: string[];
  /** En `registro_incompleto` y `registro_por_actualizar`: la pantalla a la que llevar («registro_jugador»). */
  pantalla?: string;
  /** En los errores de `guardarDatosJugador` y de `registrar`: el texto de cada campo con problema. */
  campos?: Partial<Record<keyof DatosJugador | CampoRegistro, string>>;
  /** En `ventas_suspendidas`: por qué. */
  motivo?: string;
  /** En `fuera_de_lugar` y `lugar_desconocido`: dónde se vende la rifa y dónde está la persona. */
  lugar?: LugarVenta;
  tuLugar?: TuLugar;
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
  if (Array.isArray(detalles.faltan)) detalle.faltan = [...new Set(detalles.faltan.map((f) => M.campoJugadorDe(String(f))))];
  if (typeof detalles.pantalla === 'string') detalle.pantalla = detalles.pantalla;
  else if (codigoApi === 'DATOS_JUGADOR_INCOMPLETOS' || codigoApi === 'DATOS_JUGADOR_POR_ACTUALIZAR') detalle.pantalla = 'registro_jugador';
  if (typeof detalles.motivo === 'string' && codigoApi === 'VENTAS_SUSPENDIDAS') detalle.motivo = detalles.motivo;
  if (codigo === 'fuera_de_lugar' || codigo === 'lugar_desconocido') {
    const lugar = M.lugarVentaDe(detalles.lugar);
    if (lugar) detalle.lugar = lugar;
    detalle.tuLugar = M.tuLugarDe(detalles.tu_lugar);
  }
  const porDefecto = codigoApi === 'SESION_REEMPLAZADA' ? MENSAJE_SESION_REEMPLAZADA : undefined;
  return new ErrorDatos(codigo, typeof error?.mensaje === 'string' ? mensaje : (porDefecto ?? mensaje), detalle);
}

const MENSAJE_SESION_REEMPLAZADA =
  'Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.';

const pruebaVidaDe = (p: { id: string; pasos: PasoVida[]; hechos: number; siguiente: PasoVida | null; selfie_ref: string | null }): PruebaVida => ({
  id: p.id,
  pasos: p.pasos,
  hechos: p.hechos,
  siguiente: p.siguiente,
  selfie: p.selfie_ref,
});

/** Error de `guardarDatosJugador` con `detalle.campos` (el texto de la API bajo el campo que corresponde). */
function conCampos(e: unknown): unknown {
  if (!(e instanceof ErrorDatos)) return e;
  const d = (e.detalle ?? {}) as DetalleErrorApi;
  if (d.campos || !d.codigoApi) return e;
  const campoApi = typeof d.detalles?.campo === 'string' ? d.detalles.campo : undefined;
  const campo = (campoApi ? M.CAMPOS_JUGADOR[campoApi] : undefined) ?? CAMPO_DEL_ERROR[d.codigoApi];
  if (!campo) return e;
  return new ErrorDatos(e.codigo, e.message, { ...d, campos: { [campo]: e.message } });
}

const CAMPOS_REGISTRO: Readonly<Record<string, CampoRegistro>> = {
  nombres: 'nombre',
  apellidos: 'apellido',
  tipo_documento: 'documento',
  numero_documento: 'documento',
  DOCUMENTO_INVALIDO: 'documento',
  DOCUMENTO_YA_REGISTRADO: 'documento',
  DOCUMENTO_NO_EDITABLE: 'documento',
};

/** Error de `registrar` con `detalle.campos`: el texto de la API bajo el dato que hay que corregir. */
function conCamposRegistro(e: unknown): unknown {
  if (!(e instanceof ErrorDatos)) return e;
  const d = (e.detalle ?? {}) as DetalleErrorApi;
  const lista = Array.isArray(d.detalles?.campos) ? (d.detalles.campos as { campo?: unknown; problema?: unknown }[]) : [];
  const campos: Partial<Record<CampoRegistro, string>> = {};
  for (const { campo, problema } of lista) {
    const suyo = CAMPOS_REGISTRO[String(campo)];
    if (!suyo || typeof problema !== 'string') continue;
    // «nombres»: escribe máximo 80 caracteres. → Escribe máximo 80 caracteres.
    const texto = problema.replace(/^«[^»]*»:\s*/, '');
    campos[suyo] ??= texto.charAt(0).toUpperCase() + texto.slice(1);
  }
  const uno = CAMPOS_REGISTRO[String(d.detalles?.campo)] ?? CAMPOS_REGISTRO[d.codigoApi ?? ''];
  if (uno) campos[uno] = e.message;
  return Object.keys(campos).length > 0 ? new ErrorDatos(e.codigo, e.message, { ...d, campos }) : e;
}

function codigoApiDe(e: unknown): string | undefined {
  return e instanceof ErrorDatos ? (e.detalle as DetalleErrorApi | undefined)?.codigoApi : undefined;
}

type Consulta = Record<string, string | number | boolean | string[] | undefined>;

interface Peticion<K extends ClaveOperacion> {
  ruta?: Record<string, string | number>;
  consulta?: Consulta;
  cuerpo?: Operaciones[K]['cuerpo'];
  encabezados?: Record<string, string>;
  senal?: AbortSignal;
}

interface Envio {
  consulta?: Consulta;
  cuerpo?: unknown;
  /** Cuerpo multipart (`POST /archivos`): va tal cual, sin `Content-Type` (lo pone `fetch`). */
  formulario?: FormData;
  encabezados?: Record<string, string>;
  /** Cancela la petición si ya no hace falta. */
  senal?: AbortSignal;
}

/** Un Blob/File (web), y no una URI local (móvil). */
const esBlob = (x: unknown): x is Blob => typeof Blob !== 'undefined' && x instanceof Blob;

const TIPOS_ARCHIVO: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  pdf: 'application/pdf',
};

/**
 * En el navegador, una foto de la cámara (`data:`) o recién elegida (`blob:`) se vuelve archivo: su FormData no
 * lee direcciones y mandaría «[object Object]». En React Native la dirección se manda tal cual.
 */
async function archivoDeDireccion(uri: string): Promise<Blob | null> {
  const enMovil = typeof navigator !== 'undefined' && (navigator as { product?: string }).product === 'ReactNative';
  if (!/^(data|blob):/i.test(uri) || enMovil) return null;
  if (/^blob:/i.test(uri)) return (await fetch(uri)).blob();
  const coma = uri.indexOf(',');
  const cabeza = uri.slice(5, coma);
  const cuerpo = uri.slice(coma + 1);
  const texto = /;base64$/i.test(cabeza) ? atob(cuerpo) : decodeURIComponent(cuerpo);
  // La app móvil comparte este archivo y su tipo de Blob solo nombra textos y Blobs; los bytes sirven igual.
  const bytes = Uint8Array.from(texto, (c) => c.charCodeAt(0)) as unknown as Blob;
  const forma = { type: cabeza.split(';')[0] || 'image/jpeg', lastModified: Date.now() };
  return new Blob([bytes], forma);
}

/** «file:///…/IMG_0001.JPG» → «IMG_0001.JPG». */
const nombreDeUri = (uri: string): string | undefined => uri.split(/[\\/?#]/).filter(Boolean).pop();

/** Una señal propia: se corta cuando ya no hace falta la respuesta o cuando el servidor no contesta. */
function cortaCon(senal: AbortSignal | undefined): { senal: AbortSignal; soltar: () => void } | null {
  if (!senal) return null;
  const corte = new AbortController();
  const cortar = () => corte.abort();
  if (senal.aborted) cortar();
  senal.addEventListener('abort', cortar);
  const reloj = setTimeout(cortar, ESPERA_BUSCAR_MS);
  return {
    senal: corte.signal,
    soltar() {
      clearTimeout(reloj);
      senal.removeEventListener('abort', cortar);
    },
  };
}

const espera = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

export function crearRepositorioApi(opciones: OpcionesApi): RepositorioApi {
  const base = opciones.baseUrl.replace(/\/+$/, '');
  const hacerFetch = conEspera(opciones.fetch ?? ((entrada, init) => fetch(entrada, init)));

  // ---- Sesión ---------------------------------------------------------------------------------

  let tokenEnMemoria: string | null = null;
  const leerToken = (): string | null => opciones.token?.() ?? tokenEnMemoria;
  const guardarToken = (token: string | null) => {
    tokenEnMemoria = token;
    opciones.guardarToken?.(token);
  };
  /** Lo que lleva la petición para que la API sepa quién es. */
  const deSesion = (token: string | null, ingresa = false): { headers: Record<string, string>; credentials?: 'include' } =>
    opciones.sesionEnCookie
      ? token || ingresa
        ? { headers: { 'X-Clover-App': 'compradores' }, credentials: 'include' }
        : { headers: {} }
      : { headers: token ? { Authorization: `Bearer ${token}` } : {} };
  /** Mientras se cierra la sesión a propósito no se avisa que se perdió. */
  let cerrando = false;
  /** El teléfono que recibe las notificaciones de esta cuenta. */
  let telefono: string | null = null;

  /** Un 401 con sesión: el token ya no sirve (se olvida) y se avisa a la app (sesión única o vencida). */
  function perderSesion(error: ErrorDatos): void {
    guardarToken(null);
    if (cerrando) return;
    try {
      opciones.alPerderSesion?.(error.codigo === 'sesion_reemplazada' ? 'reemplazada' : 'vencida');
    } catch {
      // Un aviso que falla no cambia el error de la llamada.
    }
  }

  /** Tokens de las reservas hechas sin sesión (`X-Token-Reserva`), solo en este dispositivo. */
  const tokensReserva = new Map<Id, string>(Object.entries(opciones.tokensReserva?.leer() ?? {}));
  function recordarReserva(id: Id, token: string | null): void {
    if (token) tokensReserva.set(id, token);
    else if (!tokensReserva.delete(id)) return;
    opciones.tokensReserva?.guardar(Object.fromEntries(tokensReserva));
  }
  /** Minutos que dura una reserva (los dice `GET /rifas/{codigo}/numeros`). */
  let minutosReserva: number | undefined;

  // ---- Peticiones -----------------------------------------------------------------------------

  function urlDe(ruta: string, consulta?: Consulta): string {
    const url = new URL(`${base}${ruta.startsWith('/') ? '' : '/'}${ruta}`);
    for (const [k, v] of Object.entries(consulta ?? {})) {
      if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
      else if (v !== undefined) url.searchParams.set(k, String(v));
    }
    return url.toString();
  }

  /** Dónde empieza la ruta dentro de una dirección completa. */
  const raiz = urlDe('/').length - 1;

  /** Hace la petición y devuelve la respuesta sin juzgarla. Sin red → `sin_conexion`. */
  /** Idioma que pidió la persona (`usarIdioma`). Sin él, el servidor usa el de la petición. */
  let idioma: CodigoIdioma | null = null;

  /**
   * Las lecturas iguales que coinciden en el tiempo salen en una sola petición (una pantalla la arman varias partes).
   * Las de `SE_RECUERDA` sirven además unos segundos. Un cambio borra las dos cosas al salir y al volver, para que
   * nadie reciba lo de antes del cambio.
   */
  const memoria = crearMemoria(SE_RECUERDA);
  type Salida = Promise<{ respuesta: Response; texto: string }>;
  const enCamino = new Map<string, Salida>();
  function unaSola(clave: string, salir: () => Salida): Salida {
    const ya = enCamino.get(clave);
    if (ya) return ya;
    const nueva = salir();
    enCamino.set(clave, nueva);
    const olvidar = () => {
      if (enCamino.get(clave) === nueva) enCamino.delete(clave);
    };
    nueva.then(olvidar, olvidar);
    return nueva;
  }
  /** Lo recordado y lo que viene en camino ya es de antes. */
  const olvidarTodo = () => {
    enCamino.clear();
    memoria.olvidar();
  };
  async function cambiar(salir: () => Salida): Salida {
    olvidarTodo();
    try {
      return await salir();
    } finally {
      olvidarTodo();
    }
  }

  async function enviar(metodo: string, ruta: string, init: Envio = {}) {
    const encabezados: Record<string, string> = { Accept: 'application/json', ...(idioma ? { 'Accept-Language': idioma } : {}), ...init.encabezados };
    if (init.cuerpo !== undefined && !init.formulario) encabezados['Content-Type'] = 'application/json';
    const token = leerToken();
    const sesion = deSesion(token, ruta === OPERACIONES['POST /acceso/sesiones'].ruta);
    const envio = init.formulario ?? (init.cuerpo !== undefined ? JSON.stringify(init.cuerpo) : undefined);
    const url = urlDe(ruta, init.consulta);

    const salir = async (): Promise<{ respuesta: Response; texto: string }> => {
      const corte = cortaCon(init.senal);
      try {
        const respuesta = await hacerFetch(url, { method: metodo, ...sesion, headers: { ...encabezados, ...sesion.headers }, ...(envio !== undefined ? { body: envio } : {}), ...(corte ? { signal: corte.senal } : {}) });
        return { respuesta, texto: respuesta.status === 304 ? '' : await respuesta.text() };
      } catch (causa) {
        const dudoso = metodo.toUpperCase() !== 'GET' && esEsperaVencida(causa);
        throw new ErrorDatos('sin_conexion', dudoso ? SIN_RESPUESTA : 'Sin conexión. Revisa tu internet e intenta de nuevo.', causa);
      } finally {
        corte?.soltar();
      }
    };

    const recordada = () => memoria.leer(url.slice(raiz), `${token ?? ''}|${idioma ?? ''}`, salir, (r) => r.respuesta.ok);
    const { respuesta, texto } = await (metodo.toUpperCase() !== 'GET'
      ? cambiar(salir)
      : init.encabezados || envio !== undefined
        ? salir()
        : init.senal
          ? // La que se puede cancelar va aparte: cortarla no le quita la respuesta a otra pantalla.
            recordada()
          : unaSola(`${token ?? ''}|${idioma ?? ''}|${url}`, recordada));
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

  /** Baja un archivo (PDF, ZIP, JSON…) con la sesión, si la hay. Errores → `ErrorDatos`. */
  async function bajar(ruta: string): Promise<ArchivoDescargado> {
    const token = leerToken();
    let respuesta: Response;
    try {
      respuesta = await hacerFetch(urlDe(ruta), { method: 'GET', ...deSesion(token) });
    } catch (causa) {
      throw new ErrorDatos('sin_conexion', 'Sin conexión. Revisa tu internet e intenta de nuevo.', causa);
    }
    if (!respuesta.ok) {
      const error = errorHttp(respuesta.status, await respuesta.json().catch(() => null));
      if (respuesta.status === 401 && token) perderSesion(error);
      throw error;
    }
    return {
      nombre: MS.nombreDeDescarga(respuesta.headers.get('Content-Disposition'), ruta),
      tipo: respuesta.headers.get('Content-Type')?.split(';')[0]?.trim() || 'application/pdf',
      contenido: await respuesta.blob(),
    };
  }

  /**
   * Lo que es igual para todos y se pide seguido: sin sesión, sin idioma y sin encabezados propios, para que la red
   * guarde una sola respuesta y no haga falta preguntar antes si se puede (CORS).
   */
  async function pedirPublico(ruta: string): Promise<unknown> {
    let respuesta: Response;
    try {
      respuesta = await hacerFetch(urlDe(ruta), { method: 'GET', credentials: 'omit' });
    } catch (causa) {
      throw new ErrorDatos('sin_conexion', 'Sin conexión. Revisa tu internet e intenta de nuevo.', causa);
    }
    const cuerpo = await respuesta.json().catch(() => null);
    if (!respuesta.ok) throw errorHttp(respuesta.status, cuerpo);
    return cuerpo;
  }

  /** Pide JSON a la API. Errores HTTP → `ErrorDatos`; sin red → `sin_conexion`. */
  async function pedir<T>(metodo: string, ruta: string, init: Envio = {}): Promise<T> {
    const { respuesta, cuerpo, token } = await enviar(metodo, ruta, init);
    if (!respuesta.ok) {
      const error = errorHttp(respuesta.status, M.sinMarcaDePrueba(cuerpo));
      // Un token que la API ya no acepta no sirve: se olvida (y se avisa: sesión única o vencida).
      if (respuesta.status === 401 && token) perderSesion(error);
      throw error;
    }
    return M.sinMarcaDePrueba(cuerpo as T);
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
      ...(p.senal ? { senal: p.senal } : {}),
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

  // ---- Lo que no tiene ruta -------------------------------------------------------------------

  const faltantes: string[] = [];

  // ---- Rifas ----------------------------------------------------------------------------------

  /** Lo que se busca sin conexión. Con otra cuenta empieza de cero: lo que cada quien ve es distinto. */
  const cargado = crearCargado();
  let cargadoDe = leerToken();
  function loCargado() {
    const quien = leerToken();
    if (quien !== cargadoDe) cargado.olvidar();
    cargadoDe = quien;
    return cargado;
  }

  async function resultadoConfirmado(codigo: string): Promise<ResultadoSorteo | undefined> {
    try {
      return M.resultadoDe(await llamar('GET /rifas/{codigo}/resultado', { ruta: { codigo } })) ?? undefined;
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return undefined;
      throw e;
    }
  }

  async function rifaCompleta(codigo: string) {
    const [ficha, catalogo] = await Promise.all([llamar('GET /rifas/{codigo}', { ruta: { codigo } }), catalogoOpcional()]);
    const resultado = M.estadoRifaDe(ficha.estado) === 'sorteada' ? await resultadoConfirmado(codigo) : undefined;
    const rifa = M.rifaDe(ficha, resultado, catalogo, base);
    const rifador = M.rifadorDe(ficha.rifador, ficha.rifador_id, base);
    return { rifa, rifador };
  }

  /** La ficha que viene en la página del en vivo. De una ya sorteada falta el resultado: esa se pide completa. */
  async function fichaDelVivo(ficha: unknown): Promise<Rifa | undefined> {
    const f = ficha as FichaSalida | null | undefined;
    if (!f || M.estadoRifaDe(f.estado) === 'sorteada') return undefined;
    return M.rifaDe(f, undefined, await catalogoOpcional(), base);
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
    const { respuesta, cuerpo, token } = await enviar('GET', rutaDe('GET /rifas/{codigo}/conteos', { codigo }), { encabezados });
    if (respuesta.status === 304 && previo) return previo.conteos;
    if (!respuesta.ok) {
      const error = errorHttp(respuesta.status, cuerpo);
      if (respuesta.status === 401 && token) perderSesion(error);
      throw error;
    }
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
    let sondeo: (() => void) | null = null;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let ultimaVersion: number | null = null;

    const emitir = (c: ConteosRifa) => {
      if (!activa || c.version === ultimaVersion) return;
      ultimaVersion = c.version;
      alCambiar(c);
    };
    const avisarError = (e: unknown) => {
      // Al volver la conexión se avisa aunque nada haya cambiado: así la pantalla quita su aviso.
      ultimaVersion = null;
      if (activa) alError?.(e);
    };

    const consultar = () => {
      conteosEnVivo(codigo).then(emitir, avisarError);
    };
    const iniciarSondeo = () => {
      if (sondeo || !activa) return;
      consultar();
      sondeo = cadaTanto(consultar, intervalo);
    };
    const detenerSondeo = () => {
      sondeo?.();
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

    const soltar = () => {
      cerrarFuente();
      detenerSondeo();
      if (espera) clearTimeout(espera);
      espera = null;
    };

    // Una pestaña que nadie mira no sigue conectada: suelta al rato (cambiar de pestaña un momento no cuenta) y al volver se conecta.
    let porSoltar: ReturnType<typeof setTimeout> | null = null;
    let quieta = false;
    const dejarDeMirar = alEsconderse((oculta) => {
      if (porSoltar) clearTimeout(porSoltar);
      porSoltar = null;
      if (oculta) {
        porSoltar = setTimeout(() => {
          quieta = true;
          soltar();
        }, PACIENCIA_MS);
      } else if (quieta) {
        quieta = false;
        conectar();
      }
    });

    conectar();
    return () => {
      activa = false;
      dejarDeMirar();
      if (porSoltar) clearTimeout(porSoltar);
      soltar();
    };
  }

  // ---- Reservas y pago ------------------------------------------------------------------------

  async function asociar(id: Id) {
    const detalle = await llamar('POST /reservas/{reserva_id}/asociacion', {
      ruta: { reserva_id: id },
      encabezados: tokenDe(id),
    });
    recordarReserva(id, null);
    return detalle;
  }

  /** Consulta el resultado de la compra hasta que sea definitivo (C7 o C8). */
  /** `alBanco`: la página del banco, apenas se sepa (PSE). */
  async function esperarResultado(id: Id, referencia: string, maximoMs = 120_000, alBanco?: (url: string) => void): Promise<ResultadoPago> {
    const limite = Date.now() + (opciones.esperaPagoMs ?? maximoMs);
    for (let vez = 1; ; vez++) {
      const r = await llamar('GET /reservas/{reserva_id}/resultado', { ruta: { reserva_id: id }, encabezados: tokenDe(id) });
      const resultado = M.resultadoPagoDe(r, referencia);
      if (resultado) {
        // El pago se resolvió por fuera (pasarela o banco): los conteos de hace unos segundos ya no son.
        olvidarTodo();
        return resultado;
      }
      if (r.url_banco) alBanco?.(r.url_banco);
      if (Date.now() >= limite) {
        // El dominio no tiene «confirmando tu pago»: se avisa con el texto de la API (ver BRECHAS-api.md).
        throw new ErrorDatos('desconocido', r.textos[0] ?? r.titulo, { tipo: r.tipo, referencia: r.referencia_intento });
      }
      // Casi siempre se sabe en segundos; si el banco se demora, se pregunta más despacio.
      await espera((opciones.intervaloPagoMs ?? 1500) * (vez > 10 ? 2 : 1));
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

  // ---- Archivos (`POST /archivos`) -------------------------------------------------------------

  /** Un archivo del teléfono como parte de un FormData: `{uri}` lo entiende React Native y `bytes`, Expo. */
  const parteLocal = (uri: string, name: string, type: string): Blob => {
    const { leerArchivo } = opciones;
    return { uri, name, type, ...(leerArchivo ? { bytes: () => leerArchivo(uri) } : {}) } as unknown as Blob;
  };

  /** Sube un archivo (multipart: `proposito` y `archivo`, en ese orden) y devuelve su referencia «ARC-…». */
  async function subirArchivo(proposito: string, contenido: ImagenDocumento, nombrePorDefecto: string): Promise<string> {
    if (typeof FormData === 'undefined') throw new ErrorDatos('no_implementado', 'Este entorno no puede subir archivos.');
    const formulario = new FormData();
    // React Native declara `append(nombre, valor)` sin el nombre del archivo: se usa la firma del navegador.
    const agregar = formulario.append.bind(formulario) as (nombre: string, valor: string | Blob, archivo?: string) => void;
    agregar('proposito', proposito);
    if (esBlob(contenido)) {
      const nombre = (contenido as Blob & { name?: string }).name || nombrePorDefecto;
      agregar('archivo', contenido, nombre);
    } else {
      const nombre = contenido.nombre ?? nombreDeUri(contenido.uri) ?? nombrePorDefecto;
      const extension = nombre.split('.').pop()?.toLowerCase() ?? '';
      agregar('archivo', parteLocal(contenido.uri, nombre, contenido.tipo ?? TIPOS_ARCHIVO[extension] ?? 'image/jpeg'));
    }
    return (await pedir<ArchivoSalida>('POST', OPERACIONES['POST /archivos'].ruta, { formulario })).referencia;
  }

  /**
   * Referencia «ARC-…» de lo que pase la app: una referencia, una URI local (móvil), un Blob/File (web) o
   * `{nombre, tamano, contenido | referencia}`. Un nombre suelto no alcanza: hace falta el contenido.
   */
  async function referenciaDe(
    archivo: string | ImagenDocumento | ArchivoSubido,
    proposito: string,
    nombrePorDefecto: string,
  ): Promise<string> {
    const sinContenido = () =>
      new ErrorDatos('desconocido', 'Vuelve a elegir el archivo: no pudimos leerlo para subirlo.', { proposito, archivo });
    if (typeof archivo === 'string') {
      const t = archivo.trim();
      if (/^ARC-/i.test(t)) return t;
      if (/^[a-z][a-z0-9+.-]*:/i.test(t)) {
        const leido = await archivoDeDireccion(t).catch(() => {
          throw sinContenido();
        });
        return subirArchivo(proposito, leido ?? { uri: t }, nombrePorDefecto);
      }
      throw sinContenido();
    }
    if (esBlob(archivo)) return subirArchivo(proposito, archivo, nombrePorDefecto);
    if ('uri' in archivo) {
      const leido = await archivoDeDireccion(archivo.uri).catch(() => {
        throw sinContenido();
      });
      return subirArchivo(proposito, leido ?? archivo, archivo.nombre ?? nombrePorDefecto);
    }
    if (archivo.referencia) return archivo.referencia;
    if (archivo.contenido) return referenciaDe(archivo.contenido, proposito, archivo.nombre || nombrePorDefecto);
    throw sinContenido();
  }

  /** Mis reclamos a soporte (C16), del más nuevo al más viejo, todas las páginas. */
  async function reclamosApi(): Promise<ReclamoCuenta[]> {
    const lista: ReclamoCuenta[] = [];
    for (let pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
      const p = await llamar('GET /cuenta/reclamos', { consulta: { pagina, por_pagina: 100 } });
      lista.push(...p.items.map(M.reclamoSoporteDe));
      paginas = p.paginas;
    }
    return lista;
  }

  // ---- Municipios y registro del jugador (§3.3.2.1) --------------------------------------------

  /** Municipios ya vistos, por código DANE (de la lista del paquete o de la API). */
  const municipiosVistos = new Map<string, Promise<Municipio | null>>();

  /** Municipios de unos códigos: la lista del paquete o `GET /municipios/{codigo}` (una vez por código). */
  async function municipiosDe(codigos: readonly string[]): Promise<Record<string, Municipio>> {
    const pares = await Promise.all(
      codigos.map(async (codigo) => {
        let m = municipiosVistos.get(codigo);
        if (!m) {
          const local = listaMunicipios.find((x) => x.codigoDane === codigo);
          m = local
            ? Promise.resolve(M.municipioDe({ codigo, nombre: local.nombre, departamento: local.departamento }, listaMunicipios))
            : llamar('GET /municipios/{codigo}', { ruta: { codigo } })
                .then((x) => M.municipioDe(x, listaMunicipios))
                .catch(() => {
                  municipiosVistos.delete(codigo);
                  return null;
                });
          municipiosVistos.set(codigo, m);
        }
        return [codigo, await m] as const;
      }),
    );
    return Object.fromEntries(pares.filter((p): p is readonly [string, Municipio] => p[1] !== null));
  }

  /** Lo que la app no tiene que recordar entre pasos del registro. */
  const registro = {
    /** Última lectura del documento (se manda al confirmar; la API la borra al confirmar). */
    lecturaId: undefined as string | undefined,
    /** Municipio que propuso `municipioPorUbicacion` (si la persona lo deja, va en `confirmados`). */
    municipioPropuesto: undefined as string | undefined,
    /** Correo de la cuenta (si la persona lo deja, va en `confirmados`). */
    correoCuenta: undefined as string | undefined,
    /** Últimos 4 dígitos del documento guardado (la API no devuelve el número completo). */
    documento4: undefined as string | undefined,
  };

  async function estadoRegistroDe(r: RegistroJugador) {
    const d = r.datos;
    const municipios = await municipiosDe(M.codigosMunicipio(d?.nacimiento_municipio, d?.expedicion_municipio, d?.municipio));
    const estado = M.estadoRegistroApiDe(r, municipios);
    registro.correoCuenta = r.correo_cuenta ?? registro.correoCuenta;
    registro.documento4 = estado.datos?.numeroIdentificacion.slice(-4) || registro.documento4;
    return estado;
  }

  // ---- Premio (C12–C14) -----------------------------------------------------------------------

  /** Nombre y tamaño de la última declaración subida por boleto (la API no los devuelve). */
  const declaraciones = new Map<Id, { nombre: string; tamano: number }>();

  /** Último premio visto de cada boleto: la entrega de un combo se hace premio por premio (`?premio=`). */
  const premioVisto = new Map<Id, Id>();

  const consultaPremio = (boletoId: Id, opcionesPremio?: OpcionesPremio): { consulta?: { premio: Id } } => {
    const premio = opcionesPremio?.premioId ?? premioVisto.get(boletoId);
    return premio ? { consulta: { premio } } : {};
  };

  function recordarPremio(boletoId: Id, r: unknown): Reclamo {
    const reclamo = M.reclamoDe(r, declaraciones.get(boletoId));
    if (reclamo.premioId) premioVisto.set(boletoId, reclamo.premioId);
    return reclamo;
  }

  async function leerPremio(boletoId: Id, premioId?: Id): Promise<Reclamo> {
    return recordarPremio(boletoId, await llamar('GET /premios/{boleto_id}', { ruta: { boleto_id: boletoId }, ...(premioId ? { consulta: { premio: premioId } } : {}) }));
  }

  /** Reclamo de la respuesta de una acción; si no trae el premio entero, se vuelve a leer. */
  async function reclamoDeRespuesta(boletoId: Id, r: unknown, opcionesPremio?: OpcionesPremio): Promise<Reclamo> {
    if (typeof r === 'object' && r !== null && 'pasos' in r) return recordarPremio(boletoId, r);
    return leerPremio(boletoId, consultaPremio(boletoId, opcionesPremio).consulta?.premio);
  }

  // ---- Parámetros -----------------------------------------------------------------------------

  /** `GET /parametros`, recordado un minuto (las ventas suspendidas pueden cambiar). */
  let parametrosRecientes: { en: number; promesa: Promise<ParametrosCompra> } | null = null;
  function parametrosApi(): Promise<ParametrosCompra> {
    if (!parametrosRecientes || Date.now() - parametrosRecientes.en > 60_000) {
      const promesa = llamar('GET /parametros').then(M.parametrosDe);
      parametrosRecientes = { en: Date.now(), promesa };
      promesa.catch(() => (parametrosRecientes = null));
    }
    return parametrosRecientes.promesa;
  }

  // ---- Transparencia (TC1–TC5) ----------------------------------------------------------------

  /** «GET /rifas/{codigo}/sorteo-en-vivo» → la ruta con sus valores (sus respuestas no tienen esquema en el contrato). */
  function rutaTransparencia(clave: string, valores: Record<string, string> = {}): string {
    const ruta = clave.slice(clave.indexOf(' ') + 1);
    return ruta.replace(/\{([^}]+)\}/g, (_, nombre: string) => {
      const valor = valores[nombre];
      if (valor === undefined) throw new ErrorDatos('desconocido', `Falta el parámetro «${nombre}» de ${clave}.`);
      return encodeURIComponent(valor);
    });
  }

  /** Errores del verificador → `encontrado: false` (no son fallas de la pantalla). Sin red y lo demás, se lanzan. */
  function verificacionFallida(e: unknown): VerificacionSello {
    if (!(e instanceof ErrorDatos)) throw e;
    const codigoApi = (e.detalle as { codigoApi?: string } | undefined)?.codigoApi;
    if (e.codigo === 'codigo_invalido') return { encontrado: false, motivo: 'formato', mensaje: e.message };
    if (codigoApi === 'ARCHIVO_NO_ES_BOLETO' || codigoApi === 'ARCHIVO_REQUERIDO') {
      return { encontrado: false, motivo: 'no_es_boleto', mensaje: e.message };
    }
    if (codigoApi === 'ARCHIVO_MUY_GRANDE') return { encontrado: false, motivo: 'muy_grande', mensaje: e.message };
    if (codigoApi === 'BOLETO_ANULADO') return { encontrado: false, motivo: 'anulado', mensaje: e.message };
    if (e.codigo === 'no_encontrado') return { encontrado: false, motivo: 'no_existe', mensaje: e.message };
    throw e;
  }

  /** El PDF del boleto en multipart (campo `archivo`): Blob/File (web) o URI local (móvil). */
  function formularioPdf(archivo: ArchivoBoleto): FormData {
    if (typeof FormData === 'undefined') throw new ErrorDatos('no_implementado', 'Este entorno no puede subir archivos.');
    const formulario = new FormData();
    const agregar = formulario.append.bind(formulario) as (nombre: string, valor: string | Blob, archivo?: string) => void;
    if (esBlob(archivo)) {
      agregar('archivo', archivo, (archivo as Blob & { name?: string }).name || 'boleto.pdf');
      return formulario;
    }
    const uri = typeof archivo === 'string' ? archivo : 'uri' in archivo ? archivo.uri : undefined;
    if (!uri || !/^[a-z][a-z0-9+.-]*:/i.test(uri)) {
      throw new ErrorDatos('desconocido', 'Vuelve a elegir el archivo: no pudimos leerlo para comprobarlo.');
    }
    const nombre = (typeof archivo === 'object' && 'nombre' in archivo ? archivo.nombre : undefined) ?? nombreDeUri(uri) ?? 'boleto.pdf';
    agregar('archivo', parteLocal(uri, nombre, 'application/pdf'));
    return formulario;
  }

  /** La página del sorteo y, si ya hay número, su prueba (TC3b, TC3c). */
  const recordatorios = new Map<string, RecordatorioSorteo>();

  async function sorteoCrudo(codigo: string, intento?: number): Promise<{ json: unknown; prueba?: unknown }> {
    const json = await pedir<unknown>('GET', rutaTransparencia(RUTAS_TRANSPARENCIA.sorteo, { codigo }));
    const resultado = (json as { resultado?: unknown } | null)?.resultado;
    if (!resultado || !rutaLista(RUTAS_TRANSPARENCIA.prueba)) return { json };
    try {
      const prueba = await pedir<unknown>('GET', rutaTransparencia(RUTAS_TRANSPARENCIA.prueba, { codigo }), {
        ...(intento ? { consulta: { intento } } : {}),
      });
      return { json, prueba };
    } catch {
      return { json };
    }
  }

  async function sorteoApi(codigo: string, intento?: number): Promise<SorteoRifa> {
    const { json, prueba } = await sorteoCrudo(codigo, intento);
    const s = MT.sorteoDe(json, prueba);
    // El sorteo no dice si la persona pidió que se lo recuerden: se pregunta una vez por sesión.
    const token = leerToken();
    if (!token || s.momento !== 'antes') return s;
    const clave = `${token}|${codigo}`;
    const recordatorio = recordatorios.get(clave) ?? (await llamar('GET /rifas/{codigo}/recordatorio', { ruta: { codigo } }).then(MT.recordatorioDe, () => undefined));
    if (!recordatorio) return s;
    recordatorios.set(clave, recordatorio);
    return { ...s, recordatorio };
  }

  // ---- Social (comunidad, chat, grupos, Descubrir, asistente) -----------------------------------

  const social = crearSocial({
    base,
    llamar,
    haySesion: () => leerToken() !== null,
    exigirSesion,
    catalogo: catalogoOpcional,
    yo: async () => (await cuentaApi()).comprador,
    alAzar: (rifaId, cantidad, excluir) => repo.alAzar(rifaId, cantidad, excluir),
    referenciaDe,
  });

  const contextoCuenta: ContextoCuentaComunidad = {
    base,
    llamar,
    haySesion: () => leerToken() !== null,
    exigirSesion,
    bajar,
    referenciaDe,
    usarIdioma: (i) => (idioma = i),
  };
  const cuentaComunidad = { ...crearCuentaComunidad(contextoCuenta), ...crearControl(contextoCuenta), ...crearVivo({ ...contextoCuenta, pedirPublico, fichaDe: fichaDelVivo }) };

  // ---- Documentos -----------------------------------------------------------------------------

  /** Lista de documentos; una rifa o un premio sin documentos no es una falla. */
  const documentosOpcionales = async (pedirlos: () => Promise<unknown>): Promise<DocumentoDescarga[]> => {
    try {
      return MS.documentosDe(await pedirlos());
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return [];
      throw e;
    }
  };

  // ---- Repositorio ----------------------------------------------------------------------------

  const repo: RepositorioApi = {
    modo: 'api',
    olvidar: memoria.olvidar,
    faltantes,
    ...social,
    ...cuentaComunidad,

    // Registro del jugador (§3.3.2.1) ---------------------------------------------------------------

    async estadoRegistro() {
      exigirSesion();
      return estadoRegistroDe(await llamar('GET /cuenta/jugador'));
    },

    async leerDocumento(imagenes, _opcionesLectura = {}) {
      exigirSesion();
      if (!imagenes?.frente) throw new ErrorDatos('documento_ilegible', 'Falta la foto del frente de tu cédula.');
      // Las fotos se suben con el propósito del registro; la API las borra al confirmar o a los 30 minutos.
      const archivos = [await referenciaDe(imagenes.frente, 'documento_registro', 'documento-frente.jpg')];
      if (imagenes.reverso) archivos.push(await referenciaDe(imagenes.reverso, 'documento_registro', 'documento-reverso.jpg'));
      const l = await llamar('POST /cuenta/jugador/lecturas', { cuerpo: { archivos } });
      const valores = new Map(l.campos.map((c) => [c.campo, c.valor]));
      const municipios = await municipiosDe(M.codigosMunicipio(valores.get('nacimiento_municipio'), valores.get('expedicion_municipio')));
      registro.lecturaId = l.id;
      return M.lecturaDe(l, municipios, archivos[0]);
    },

    async revisarCedula(lado, foto, para) {
      exigirSesion();
      const archivo = await subirArchivo(para === 'registro' ? 'documento_registro' : 'identidad', foto, `cedula-${lado}.jpg`);
      return (await llamar('POST /identidad/documento/lado', { cuerpo: { archivo, lado } })).archivo;
    },

    async empezarPruebaVida() {
      exigirSesion();
      return pruebaVidaDe(await llamar('POST /identidad/rostro', { cuerpo: { biometria_autorizada: true } }));
    },

    async pasoPruebaVida(id, paso, foto) {
      exigirSesion();
      const archivo = await subirArchivo('identidad', foto, `rostro-${paso}.jpg`);
      return pruebaVidaDe(await llamar('POST /identidad/rostro/{prueba_id}/pasos', { ruta: { prueba_id: id }, cuerpo: { paso, archivo } }));
    },

    async selfieHecha() {
      exigirSesion();
      return (await llamar('GET /identidad/avance')).selfie ?? null;
    },

    async municipioPorUbicacion(ubicacion) {
      const u = await llamar('GET /municipios/ubicacion', { consulta: { latitud: ubicacion.latitud, longitud: ubicacion.longitud } });
      const m = M.municipioDeUbicacion(u, listaMunicipios);
      // Se recuerda la última propuesta en Colombia (una consulta fuera del país no la borra).
      if (m) registro.municipioPropuesto = m.codigoDane;
      return m;
    },

    async municipioCercano() {
      return M.municipioDeUbicacion(await llamar('GET /municipios/cercano'), listaMunicipios);
    },

    async buscarMunicipios(texto, opcionesMunicipios = {}) {
      const q = texto.trim();
      if (!q && !opcionesMunicipios.departamento) return [];
      const r = await llamar('GET /municipios', {
        consulta: { ...(q ? { q } : {}), ...(opcionesMunicipios.departamento ? { departamento: opcionesMunicipios.departamento } : {}), por_pagina: q ? 20 : 100 },
      });
      return r.items.map((m) => M.municipioDe(m, listaMunicipios));
    },

    async departamentos() {
      return (await llamar('GET /municipios/departamentos')).map(M.departamentoDe);
    },

    async guardarDatosJugador(datos, opcionesGuardar = {}) {
      exigirSesion();
      // El documento guardado vuelve con sus últimos 4 dígitos: si no cambió, no se manda (la API lo conserva).
      const numero = datos.numeroIdentificacion.replace(/\D/g, '');
      const omitirNumero = registro.documento4 !== undefined && numero.length <= 4 && numero === registro.documento4;
      // Lo mismo que valida la API, antes de mandarlo: así se ven todos los errores de una vez.
      const errores = validarDatosJugador(datos);
      if (omitirNumero) delete errores.numeroIdentificacion;
      // La dirección todavía no está en el contrato (no se manda ni vuelve): no puede impedir guardar.
      delete errores.direccion;
      if (edadEn(datos.fechaNacimiento) < EDAD_MINIMA) {
        throw new ErrorDatos('menor_de_edad', `Para comprar en Clover debes tener ${EDAD_MINIMA} años cumplidos.`, { campos: errores });
      }
      if (hayErrores(errores)) throw new ErrorDatos('desconocido', 'Revisa los datos marcados.', { campos: errores });
      let confirmados: string[];
      if (opcionesGuardar.confirmados) confirmados = M.camposJugadorApi(opcionesGuardar.confirmados, datos);
      else {
        confirmados = [];
        if (registro.municipioPropuesto && registro.municipioPropuesto === datos.municipio.codigoDane) confirmados.push('municipio');
        if (registro.correoCuenta && registro.correoCuenta.toLowerCase() === datos.correo.trim().toLowerCase()) confirmados.push('correo');
      }
      const lecturaId = opcionesGuardar.lecturaId ?? registro.lecturaId;
      const cuerpo = M.datosJugadorApi(datos, { ...(lecturaId ? { lecturaId } : {}), confirmados, omitirNumero });
      let r: RegistroJugador;
      try {
        r = await llamar('PUT /cuenta/jugador', { cuerpo });
      } catch (e) {
        throw conCampos(e);
      }
      // Las fotos y lo leído se borran al confirmar.
      registro.lecturaId = undefined;
      return estadoRegistroDe(r);
    },

    async confirmarDatosVigentes() {
      exigirSesion();
      try {
        return await estadoRegistroDe(await llamar('POST /cuenta/jugador/confirmacion'));
      } catch (e) {
        // Sin registro, la API responde 422 (el dominio: `registro_incompleto`).
        if (e instanceof ErrorDatos && e.codigo === 'desconocido' && (e.detalle as DetalleErrorApi | undefined)?.estado === 422) {
          throw new ErrorDatos('registro_incompleto', e.message, e.detalle);
        }
        throw e;
      }
    },

    // Parámetros de la compra (norma) -----------------------------------------------------------------

    parametros: () => parametrosApi(),

    // Premio (C12–C14) ------------------------------------------------------------------------------

    async premios() {
      exigirSesion();
      const lista = await llamar('GET /premios');
      const salida = lista.map((r) => M.reclamoDe(r, declaraciones.get(String((r as { boleto_id?: unknown }).boleto_id ?? ''))));
      if (salida.length > 0) return salida;
      // `GET /premios` deja por fuera los boletos ganadores que ya pasaron a entrega (ver BRECHAS-api.md): se completa
      // con los boletos marcados como ganadores.
      const grupos = await todasLasPaginas(async (pagina) => {
        const m = await llamar('GET /boletos', { consulta: { pagina, por_pagina: 100 } });
        return { elementos: m.items, paginas: m.paginas, total: m.total };
      });
      const ganadores = grupos.flatMap((g) => g.boletos.filter((b) => b.ganador === true).map((b) => b.id));
      const premios = await Promise.all(
        ganadores.map((id) =>
          leerPremio(id).catch((e: unknown) => {
            if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return null;
            throw e;
          }),
        ),
      );
      return premios.filter((p): p is Reclamo => p !== null);
    },

    async reclamo(boletoId, opcionesPremio = {}) {
      exigirSesion();
      return leerPremio(boletoId, opcionesPremio.premioId);
    },

    async enviarVerificacion(boletoId, archivos, opcionesVerificacion = {}) {
      exigirSesion();
      const biometria = opcionesVerificacion.biometriaAutorizada ?? true;
      const cuerpo: Operaciones['POST /premios/{boleto_id}/verificacion']['cuerpo'] = { biometria_autorizada: biometria };
      if (biometria) {
        const [frente, reverso] = archivos.cedula;
        // Las que falten las toma la API del envío anterior; si no hay, dice cuáles faltan.
        if (frente) cuerpo.cedula_frente_ref = await referenciaDe(frente, 'identidad', 'cedula-frente.jpg');
        if (reverso) cuerpo.cedula_reverso_ref = await referenciaDe(reverso, 'identidad', 'cedula-reverso.jpg');
        if (archivos.selfie) cuerpo.selfie_ref = await referenciaDe(archivos.selfie, 'identidad', 'selfie.jpg');
      }
      if (opcionesVerificacion.simular) cuerpo.escenario = opcionesVerificacion.simular;
      const r = await llamar('POST /premios/{boleto_id}/verificacion', { ruta: { boleto_id: boletoId }, cuerpo });
      return reclamoDeRespuesta(boletoId, r);
    },

    async aceptarEntrega(boletoId, direccion, opcionesPremio) {
      exigirSesion();
      const r = await llamar('POST /premios/{boleto_id}/entrega/aceptacion', {
        ruta: { boleto_id: boletoId },
        ...consultaPremio(boletoId, opcionesPremio),
        cuerpo: { direccion: direccion.trim() || null },
      });
      return reclamoDeRespuesta(boletoId, r, opcionesPremio);
    },

    async proponerEntrega(boletoId, fecha, franja, comentario, opcionesPremio) {
      exigirSesion();
      const r = await llamar('POST /premios/{boleto_id}/entrega/contrapropuesta', {
        ruta: { boleto_id: boletoId },
        ...consultaPremio(boletoId, opcionesPremio),
        cuerpo: { fecha: fecha.slice(0, 10), franja: franjaApi(franja), comentario: comentario?.trim() || null, ...(opcionesPremio?.direccion?.trim() ? { direccion: opcionesPremio.direccion.trim() } : {}) },
      });
      return reclamoDeRespuesta(boletoId, r, opcionesPremio);
    },

    async subirDeclaracion(boletoId, archivo, opcionesPremio) {
      exigirSesion();
      const referencia = await referenciaDe(archivo, 'declaracion_jurada', 'declaracion-jurada.pdf');
      const r = await llamar('PUT /premios/{boleto_id}/declaracion', {
        ruta: { boleto_id: boletoId },
        ...consultaPremio(boletoId, opcionesPremio),
        cuerpo: { archivo_ref: referencia },
      });
      const nombre =
        typeof archivo === 'string'
          ? (nombreDeUri(archivo) ?? archivo)
          : esBlob(archivo)
            ? ((archivo as Blob & { name?: string }).name ?? 'declaracion-jurada.pdf')
            : 'uri' in archivo
              ? (archivo.nombre ?? nombreDeUri(archivo.uri) ?? 'declaracion-jurada.pdf')
              : archivo.nombre;
      const tamano = esBlob(archivo) ? archivo.size : typeof archivo === 'object' && 'tamano' in archivo ? archivo.tamano : 0;
      declaraciones.set(boletoId, { nombre, tamano });
      return reclamoDeRespuesta(boletoId, r, opcionesPremio);
    },

    async pedirCodigoEntrega(boletoId) {
      exigirSesion();
      return reclamoDeRespuesta(boletoId, await llamar('POST /premios/{boleto_id}/codigo', { ruta: { boleto_id: boletoId } }));
    },

    async confirmarRecibido(boletoId, opcionesPremio) {
      exigirSesion();
      const r = await llamar('POST /premios/{boleto_id}/recibido', {
        ruta: { boleto_id: boletoId },
        ...consultaPremio(boletoId, opcionesPremio),
        cuerpo: { confirmo: true },
      });
      return reclamoDeRespuesta(boletoId, r, opcionesPremio);
    },

    // Respaldo de entrega Clover ------------------------------------------------------------------------

    async respaldo(codigo) {
      return MR.respaldoPublicoDe(await llamar('GET /respaldos/{codigo}', { ruta: { codigo: codigo.trim() } }));
    },

    async respaldoPremio(boletoId, opcionesPremio) {
      exigirSesion();
      return MR.respaldoPremioDe(await llamar('GET /premios/{boleto_id}/respaldo', { ruta: { boleto_id: boletoId }, ...consultaPremio(boletoId, opcionesPremio) }));
    },

    async pedirRespaldo(boletoId, pedido, opcionesPremio) {
      exigirSesion();
      const r = await llamar('POST /premios/{boleto_id}/respaldo', {
        ruta: { boleto_id: boletoId },
        ...consultaPremio(boletoId, opcionesPremio),
        cuerpo: { motivo: pedido.motivo, direccion: pedido.direccion.trim(), detalle: pedido.detalle?.trim() || null },
      });
      return MR.respaldoPremioDe(r);
    },

    async responderRespaldo(boletoId, acepta, opcionesPremio) {
      exigirSesion();
      return MR.respaldoPremioDe(
        await llamar('POST /premios/{boleto_id}/respaldo/respuesta', { ruta: { boleto_id: boletoId }, ...consultaPremio(boletoId, opcionesPremio), cuerpo: { acepta } }),
      );
    },

    async confirmarRespaldo(boletoId, opcionesPremio) {
      exigirSesion();
      return MR.respaldoPremioDe(await llamar('POST /premios/{boleto_id}/respaldo/recibido', { ruta: { boleto_id: boletoId }, ...consultaPremio(boletoId, opcionesPremio) }));
    },

    // Descargas ---------------------------------------------------------------------------------------
    // Aquí se enchufan los documentos nuevos (respaldo, regalos): el servidor los agrega a la misma lista.

    async documentos(de) {
      if ('rifaId' in de) return documentosOpcionales(() => llamar('GET /rifas/{codigo}/documentos', { ruta: { codigo: de.rifaId } }));
      exigirSesion();
      const { boletoId } = de;
      const [boleto, sello] = await Promise.all([
        llamar('GET /boletos/{boleto_id}', { ruta: { boleto_id: boletoId } }),
        repo.selloBoleto(boletoId).catch(() => null),
      ]);
      const premio = M.boletoDeDetalle(boleto).estado === 'ganador'
        ? await documentosOpcionales(() => llamar('GET /premios/{boleto_id}/documentos', { ruta: { boleto_id: boletoId }, ...consultaPremio(boletoId) }))
        : [];
      const id = encodeURIComponent(boletoId);
      // La API no lista los documentos de un boleto: tiene estas dos rutas fijas.
      return [
        { clave: 'boleto', titulo: 'Boleto en PDF', ruta: `/boletos/${id}/comprobante.pdf`, formato: 'pdf' },
        // La prueba existe cuando el sello ya está en el registro público.
        ...(sello?.estado === 'sellado' && !sello.registro?.ensayo ? [{ clave: 'prueba_sello', titulo: 'Prueba del sello', ruta: `/boletos/${id}/prueba-sello.pdf`, formato: 'pdf' }] : []),
        ...premio,
      ];
    },

    descargar: (ruta) => bajar(ruta),

    // Sesión y cuenta -----------------------------------------------------------------------------

    async sesion() {
      if (!leerToken()) return null;
      try {
        return (await cuentaApi()).comprador;
      } catch (e) {
        // Sesión vencida o reemplazada (sesión única): ya se avisó con `alPerderSesion`.
        if (e instanceof ErrorDatos && (e.codigo === 'sin_sesion' || e.codigo === 'sesion_reemplazada')) return null;
        throw e;
      }
    },

    async ingresoCelular() {
      return (await entorno()).ingreso_celular === true;
    },

    async enviarCodigo(contacto) {
      const error = validarContacto(contacto);
      const canal = tipoContacto(contacto);
      if (error || !canal) throw new ErrorDatos('desconocido', error ?? 'Escribe un correo o un celular.');
      const r = await llamar('POST /acceso/codigos', { cuerpo: { canal, destino: contacto.trim() } });
      return {
        enviadoA: canal === 'celular' ? formatoCelular(r.destino.replace(/^\+57/, '')) : r.destino,
        ...(r.expira_en ? { expiraEn: r.expira_en } : {}),
        ...(r.reenviar_desde ? { reenviarDesde: r.reenviar_desde } : {}),
      };
    },

    async verificarCodigo(contacto, codigo) {
      const canal = tipoContacto(contacto);
      if (!canal) throw new ErrorDatos('desconocido', 'Escribe un correo o un celular.');
      const s = await llamar('POST /acceso/sesiones', {
        cuerpo: { canal, destino: contacto.trim(), codigo: codigo.replace(/\D/g, ''), app: 'compradores' },
      });
      guardarToken(opciones.sesionEnCookie ? marcaDeSesion() : s.token);
      // «Existe» = puede seguir sin el paso 3 de C5 (sus datos ya están completos).
      return { existe: s.usuario.datos_completos };
    },

    async registrar(datos) {
      exigirSesion();
      return M.compradorDe(
        await llamar('PUT /usuarios/yo/datos', { cuerpo: M.datosCompradorDe(datos) }).catch((e: unknown) => Promise.reject(conCamposRegistro(e))),
      );
    },

    async registrarTelefono(token, plataforma) {
      exigirSesion();
      await llamar('POST /usuarios/yo/dispositivos', { cuerpo: { token, plataforma } });
      telefono = token;
    },

    async llaveNavegador() {
      return (await llamar('GET /avisos/navegador')).llave;
    },

    async cerrarSesion() {
      cerrando = true;
      const suyo = telefono;
      telefono = null;
      try {
        // Si no se pudo quitar, igual se sale.
        if (suyo && leerToken()) await llamar('DELETE /usuarios/yo/dispositivos/{token}', { ruta: { token: suyo } }).catch(() => undefined);
        if (leerToken()) await llamar('DELETE /acceso/sesiones/actual');
      } catch (e) {
        // Si la sesión ya no servía (vencida o reemplazada), cerrarla no es un error.
        if (!(e instanceof ErrorDatos && (e.codigo === 'sin_sesion' || e.codigo === 'sesion_reemplazada'))) throw e;
      } finally {
        cerrando = false;
        guardarToken(null);
      }
    },

    async cuenta(): Promise<Cuenta> {
      const { salida, comprador } = await cuentaApi();
      return {
        comprador,
        notificaciones: M.preferenciasDe(salida.preferencias),
        // El permiso lo sabe el teléfono, no la API.
        permisoNotificaciones: 'sin_preguntar',
        reclamos: await reclamosApi(),
      };
    },

    async abrirReclamo(tema, detalle, rifaId, adjuntos = []) {
      exigirSesion();
      const tipo = M.tipoReclamoDe(tema);
      // Los soportes van primero: si uno no sube, el reclamo no se abre a medias y la persona se entera.
      const refs = await Promise.all(adjuntos.map((a, i) => referenciaDe(a, 'adjunto_reclamo', `soporte-${i + 1}.jpg`)));
      const r = await llamar('POST /cuenta/reclamos', {
        cuerpo: {
          tipo,
          descripcion: detalle.trim(),
          ...(tipo === 'otro' ? { asunto: tema.trim() || 'Otro' } : {}),
          ...(rifaId && CODIGO_RIFA_API.test(rifaId) ? { rifa_codigo: rifaId } : {}),
          ...(refs.length ? { adjuntos: refs } : {}),
        },
      });
      return { id: M.reclamoSoporteDe(r).id };
    },

    async reclamoCuenta(id) {
      exigirSesion();
      return M.reclamoSoporteDetalleDe(await llamar('GET /cuenta/reclamos/{numero}', { ruta: { numero: id } }));
    },

    async escribirEnReclamo(id, texto) {
      exigirSesion();
      return M.reclamoSoporteDetalleDe(await llamar('POST /cuenta/reclamos/{numero}/mensajes', { ruta: { numero: id }, cuerpo: { texto: texto.trim() } }));
    },

    async cerrarReclamo(id) {
      exigirSesion();
      return M.reclamoSoporteDetalleDe(await llamar('POST /cuenta/reclamos/{numero}/cierre', { ruta: { numero: id } }));
    },

    async guardarNotificaciones(prefs: PreferenciasNotificacion) {
      exigirSesion();
      await llamar('PUT /usuarios/yo/notificaciones', { cuerpo: M.preferenciasApi(prefs) });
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
        ...(datos.alias !== undefined ? { alias: limpiarAlias(datos.alias) } : {}),
        ...(datos.nombre !== undefined ? { nombres: datos.nombre.trim() } : {}),
        ...(datos.apellido !== undefined ? { apellidos: datos.apellido.trim() } : {}),
        ...(datos.ciudad !== undefined ? { ciudad: datos.ciudad.trim() } : {}),
      };
      if (Object.keys(cuerpo).length === 0 && datos.foto === undefined) return actual ?? (await cuentaApi()).comprador;
      exigirSesion();
      if (datos.foto !== undefined || cuerpo.alias !== undefined) {
        // El alias pasa por el perfil público, que es quien avisa si ya lo tiene otra persona.
        const foto_ref = datos.foto === null || datos.foto === undefined ? datos.foto : await referenciaDe(datos.foto, 'foto_perfil', 'perfil.jpg');
        await llamar('PATCH /cuenta/perfil-social', {
          cuerpo: { ...(cuerpo.alias !== undefined ? { alias: cuerpo.alias } : {}), ...(foto_ref !== undefined ? { foto_ref } : {}) },
        });
        if (Object.keys(cuerpo).length === 0) return actual ?? (await cuentaApi()).comprador;
      }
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
      exigirSesion();
      const { grupos } = await catalogoCategorias();
      const codigos = categorias.map((c) => grupos.find((g) => g.nombre === c || g.codigo === c)?.codigo ?? c);
      await llamar('PATCH /usuarios/yo', { cuerpo: { intereses: [...new Set(codigos)] } });
    },

    // Catálogo y ficha ----------------------------------------------------------------------------

    catalogoCategorias: () => catalogoCategorias(),

    async rifas(filtro: FiltroRifas = {}) {
      // El servidor filtra y ordena todo (grupo, categorías, tramo, orden); la tarjeta ya trae lo de la rifa.
      const lista = (await catalogo(M.consultaCatalogo(filtro))).map((t) => M.rifaDeTarjeta(t, base));
      loCargado().rifas(lista.map(halladaDe));
      return lista;
    },

    async buscar(q, { solo, exacto, pagina = 1, porPagina = 20, municipio, senal } = {}) {
      const salida = await llamar('GET /buscar', {
        consulta: { q, solo, municipio, exacto: exacto || undefined, pagina, por_pagina: porPagina },
        ...(senal ? { senal } : {}),
      });
      // En pausa o con autoexclusión no queda ni una rifa para mirar sin conexión.
      if (salida.oculto) loCargado().olvidar();
      const h = M.hallazgoDe(salida, base);
      loCargado().rifas([...h.rifas.items, ...(h.parecidas?.rifas ?? [])]);
      loCargado().rifadores([...h.rifadores.items, ...(h.parecidas?.rifadores ?? [])]);
      return h;
    },
    buscarEnLoCargado: (q) => loCargado().buscar(q),

    async lugarCatalogo(filtro = {}) {
      const c = await llamar('GET /rifas', { consulta: { ...M.consultaCatalogo({ ...filtro, todas: false }), pagina: 1, por_pagina: 1 } });
      return { lugar: M.tuLugarDe(c.tu_lugar), fuera: c.fuera_de_tu_lugar };
    },

    rifa: (id) => rifaCompleta(id),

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
      const salida = await llamar(RUTA_RANGO, {
        ruta: { codigo: rifaId },
        consulta: { desde: rango.desde, hasta: rango.hasta },
        encabezados: tokenReciente(),
      });
      const cifras = Math.max(4, ...salida.numeros.map((x) => x.texto.length));
      return salida.numeros.map((x): Numero => M.numeroDe(x, cifras));
    },

    async buscarNumero(rifaId, numero) {
      const b = await llamar(RUTA_NUMERO, {
        ruta: { codigo: rifaId, numero: M.enteroDeNumero(numero) },
        encabezados: tokenReciente(),
      });
      return { numero: b.texto, estado: M.estadoNumeroDe(b), ...(b.tuyo && b.reserva_id ? { reservaId: b.reserva_id } : {}) };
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

    conteos: (rifaId) => conteosEnVivo(rifaId),

    suscribirConteos: (rifaId, alCambiar, alError) => suscribirEnVivo(rifaId, alCambiar, alError),

    // A-08 (RQ-109): la ubicación va en la reserva y en el pago cuando la app la tiene.
    async reservar(rifaId, numeros, opcionesReserva = {}) {
      const enteros = [...new Set(numeros.map(M.enteroDeNumero))];
      if (enteros.length === 0) throw new ErrorDatos('no_disponible', 'Elige al menos un número.', { numeros: [] });
      const r = await llamar('POST /rifas/{codigo}/reservas', {
        ruta: { codigo: rifaId },
        cuerpo: { numeros: enteros, ...(opcionesReserva.ubicacion ? { ubicacion: M.ubicacionApi(opcionesReserva.ubicacion) } : {}) },
      });
      // Sin sesión, la API entrega el token de la reserva una sola vez.
      if (r.token_reserva) recordarReserva(r.id, r.token_reserva);
      return M.reservaDeCreada(r, minutosReserva);
    },

    async reserva(id) {
      const r = await llamar('GET /reservas/{reserva_id}', { ruta: { reserva_id: id }, encabezados: tokenDe(id) });
      if (r.estado === 'vencida') throw new ErrorDatos('reserva_vencida', 'Tu reserva venció.', { estado: 200 });
      return M.reservaDeDetalle(r, minutosReserva);
    },

    async asociarReserva(id) {
      exigirSesion();
      // Sin código, la reserva ya se hizo con esta cuenta: no hay nada que pasar. Si no es suya, la API responde 404.
      if (!tokensReserva.has(id)) return M.reservaDeDetalle(await llamar('GET /reservas/{reserva_id}', { ruta: { reserva_id: id } }), minutosReserva);
      return M.reservaDeDetalle(await asociar(id), minutosReserva);
    },

    async liberarReserva(id) {
      // Una reserva pagada, cancelada o vencida ya no se puede liberar: se pregunta antes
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
      recordarReserva(id, null);
    },

    /**
     * Sin registro del jugador: `registro_incompleto` (`detalle.faltan`, `detalle.pantalla`); con los datos sin
     * confirmar hace 12 meses: `registro_por_actualizar`; ventas suspendidas: `ventas_suspendidas`.
     */
    async pagar(reservaId, medio, opcionesPago = {}) {
      exigirSesion();
      try {
        // Pagar pide que la reserva sea de la cuenta: si se hizo sin sesión, se asocia primero.
        if (tokensReserva.has(reservaId)) await asociar(reservaId);
        let referencia: string;
        let url: string | null = null;
        const { cobro } = opcionesPago;
        // Antes de crear el pago: si la tarjeta está mal escrita, no hay nada que deshacer.
        const token = cobro && medio === 'tarjeta' ? await codigoDeTarjeta(cobro.formulario, cobro.campos, opciones.fetch) : null;
        try {
          const p = await llamar('POST /reservas/{reserva_id}/pagos', {
            ruta: { reserva_id: reservaId },
            cuerpo: {
              medio,
              ...(opcionesPago.ubicacion ? { ubicacion: M.ubicacionApi(opcionesPago.ubicacion) } : {}),
              ...(cobro
                ? {
                    cobro: {
                      pasarela: cobro.formulario.pasarela,
                      acepta: true as const,
                      cuotas: medio === 'tarjeta' ? cobro.campos.cuotas : 1,
                      persona: cobro.campos.persona,
                      ...(token ? { token } : {}),
                      ...(medio === 'nequi' ? { celular: cobro.campos.celular.replace(/\D/g, '') } : {}),
                      ...(medio === 'pse' ? { banco: cobro.campos.banco } : {}),
                    },
                  }
                : {}),
            },
          });
          referencia = p.referencia;
          url = p.url_pasarela;
        } catch (e) {
          // Si ya había un pago en curso, se sigue con ese.
          const d = e instanceof ErrorDatos ? (e.detalle as DetalleErrorApi | undefined) : undefined;
          const previa = d?.detalles?.referencia;
          if (d?.codigoApi !== 'PAGO_EN_CURSO' || typeof previa !== 'string') throw e;
          referencia = previa;
          if (typeof d.detalles?.url_pasarela === 'string') url = d.detalles.url_pasarela;
        }
        if (url && /^https?:/.test(url)) {
          if (!opciones.abrirPasarela) throw new ErrorDatos('no_implementado', 'Aquí no se puede abrir la página de pagos.');
          const cerrar = await opciones.abrirPasarela(url, referencia);
          try {
            return await esperarResultado(reservaId, referencia, 15 * 60_000);
          } finally {
            cerrar?.();
          }
        }
        if (cobro) {
          // PSE se aprueba en la página del banco, que aparece unos segundos después. Se abre una sola vez.
          let ventana: Promise<(() => void) | undefined> | undefined;
          try {
            return await esperarResultado(reservaId, referencia, 15 * 60_000, (banco) => {
              ventana ??= opciones.abrirPasarela?.(banco, referencia);
            });
          } finally {
            void ventana?.then((cerrar) => cerrar?.(), () => undefined);
          }
        }
        if ((await entorno()).es_ensayo) {
          // Pasarela simulada del contrato: quien paga decide el final del pago.
          await llamar('POST /ensayo/pasarela/{referencia}/resultado', {
            ruta: { referencia },
            cuerpo: { resultado: opcionesPago.simularRechazo ? 'rechazado' : 'aprobado' },
          });
        } else if (opcionesPago.simularRechazo) {
          throw new ErrorDatos('no_implementado', 'El rechazo simulado solo existe en el entorno de ensayo.');
        }
        return await esperarResultado(reservaId, referencia);
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') return { estado: 'reserva_vencida' };
        throw e;
      }
    },

    async pagoExterno() {
      return (await entorno()).pago_externo === true;
    },

    async formularioPago(reservaId, medio) {
      exigirSesion();
      if (tokensReserva.has(reservaId)) await asociar(reservaId);
      const f = await llamar('GET /reservas/{reserva_id}/pagos/formulario', { ruta: { reserva_id: reservaId }, consulta: { medio } });
      if (!f.dentro || !f.pasarela || !f.terminos_url || !f.datos_url) return null;
      return {
        pasarela: f.pasarela,
        terminosUrl: f.terminos_url,
        datosUrl: f.datos_url,
        ...(f.llave_publica ? { llavePublica: f.llave_publica } : {}),
        ...(f.tarjetas_url ? { tarjetasUrl: f.tarjetas_url } : {}),
        bancos: f.bancos ?? [],
        ...(f.documento ? { documento: f.documento } : {}),
      };
    },

    async entregarCodigoPago(reservaId, codigo) {
      exigirSesion();
      try {
        const r = await llamar('POST /reservas/{reserva_id}/pagos/codigo', { ruta: { reserva_id: reservaId }, cuerpo: { codigo } });
        return M.resultadoPagoDe(r) ?? (await esperarResultado(reservaId, r.referencia_intento ?? '', 15 * 60_000));
      } catch (e) {
        if (!(e instanceof ErrorDatos)) throw e;
        // Ya lo había recibido, o ese pago terminó mientras escribía: se mira cómo quedó.
        if ((e.detalle as DetalleErrorApi | undefined)?.codigoApi === 'PAGO_SIN_CODIGO') return esperarResultado(reservaId, '');
        if (e.codigo === 'reserva_vencida') return { estado: 'reserva_vencida' };
        throw e;
      }
    },

    async pedirOtroCodigoPago(reservaId) {
      exigirSesion();
      await llamar('POST /reservas/{reserva_id}/pagos/codigo/otro', { ruta: { reserva_id: reservaId } });
    },

    async resultadoPago(reservaId, referencia) {
      exigirSesion();
      return esperarResultado(reservaId, referencia);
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
      // El titular llega completo: con dos nombres o dos apellidos, el corto («Laura R.») es el de su cuenta.
      const dudoso = grupos.some((g) => g.boletos.some((b) => M.apellidoDudoso(b.titular)));
      const [yo] = await Promise.all([dudoso ? llamar('GET /usuarios/yo').catch(() => null) : null, ...grupos.map((g) => memo(g.rifa.codigo))]);
      const salida: BoletoConRifa[] = [];
      for (const g of grupos) {
        const { rifa, rifador } = await memo(g.rifa.codigo);
        for (const b of g.boletos) salida.push({ boleto: M.boletoDeLista(b, g, yo), rifa, rifador });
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

    // Verificador público -------------------------------------------------------------------------

    async verificarBoleto(codigo) {
      const limpio = codigo.trim().toUpperCase();
      if (!limpio) return { valido: false, motivo: 'formato' };
      try {
        const v = M.verificacionDe(await llamar('GET /verificador/{codigo}', { ruta: { codigo: limpio } }));
        // TC2b: el sello con su prueba (si falla, sin sello).
        if (v.valido && v.boleto.estado !== 'anulado') {
          try {
            const json = await pedir<unknown>('GET', rutaTransparencia(RUTAS_TRANSPARENCIA.comprobar, { codigo: limpio }));
            v.sello = MT.comprobacionDe(json, base);
          } catch {
            // El sello es una prueba extra: el verificador sigue sin él.
          }
        }
        return v;
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') return { valido: false, motivo: 'formato' };
        if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return { valido: false, motivo: 'no_existe' };
        throw e;
      }
    },

    // Transparencia del sorteo (TC1–TC5) -------------------------------------------------------------

    async selloBoleto(boletoId) {
      exigirSesion();
      const json = await pedir<unknown>('GET', rutaTransparencia(RUTAS_TRANSPARENCIA.sello, { boleto_id: boletoId }));
      return MT.selloDe(json, boletoId, base);
    },

    async comprobarSello(codigo, opcionesComprobacion = {}) {
      const limpio = codigo.trim().toUpperCase();
      if (!limpio) return { encontrado: false, motivo: 'formato', mensaje: 'Escribe el código del boleto.' };
      try {
        const json = await pedir<unknown>('GET', rutaTransparencia(RUTAS_TRANSPARENCIA.comprobar, { codigo: limpio }), {
          ...(opcionesComprobacion.huella ? { consulta: { huella: opcionesComprobacion.huella } } : {}),
        });
        return MT.verificacionSelloDe(json, base);
      } catch (e) {
        return verificacionFallida(e);
      }
    },

    async verificarBoletoPdf(archivo) {
      const formulario = formularioPdf(archivo);
      try {
        return MT.verificacionSelloDe(await pedir<unknown>('POST', rutaTransparencia(RUTAS_TRANSPARENCIA.pdf), { formulario }), base);
      } catch (e) {
        return verificacionFallida(e);
      }
    },

    async reportarArchivo(reporte) {
      const r = await pedir<{ reporte?: string; mensaje?: string }>('POST', rutaTransparencia(RUTAS_TRANSPARENCIA.reporte), {
        cuerpo: {
          codigo: reporte.codigo.trim().toUpperCase(),
          hash_archivo: reporte.hashArchivo,
          diferencias: reporte.diferencias.map((d) => ({ dato: d.dato, clave: d.clave, en_archivo: d.enArchivo, sellado: d.sellado })),
          ...(reporte.nota ? { nota: reporte.nota } : {}),
        },
      });
      return {
        id: r.reporte ?? '',
        mensaje: r.mensaje ?? 'Gracias. El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.',
      };
    },

    sorteo: (rifaId, opcionesSorteo) => sorteoApi(rifaId, opcionesSorteo?.intento),

    async paginaPublicaSorteo(rifaId, opcionesSorteo) {
      const { json, prueba } = await sorteoCrudo(rifaId, opcionesSorteo?.intento);
      return MT.paginaPublicaDe(json, prueba);
    },

    suscribirSorteo(rifaId, alCambiar, alError, opcionesSorteo) {
      // El backend no publica eventos del sorteo: se consulta cada `intervaloSorteoMs` y se avisa solo si cambió.
      let activa = true;
      let ultima = '';
      const intervalo = opciones.intervaloSorteoMs ?? 5_000;
      // Seguido solo cuando puede cambiar en cualquier momento; días antes o con el resultado, una vez por minuto.
      let descansaHasta = 0;
      const consultar = () => {
        if (Date.now() < descansaHasta) return;
        sorteoApi(rifaId, opcionesSorteo?.intento).then(
          (s) => {
            const falta = s.momento === 'antes' ? Date.parse(s.rifa.fechaSorteo) - Date.now() : null;
            descansaHasta = s.momento === 'en_vivo' || (falta !== null && !(falta > 10 * 60_000)) ? 0 : Date.now() + intervalo * 12 - intervalo / 2;
            const huella = MT.huellaSorteo(s);
            if (!activa || huella === ultima) return;
            ultima = huella;
            alCambiar(s);
          },
          (e: unknown) => {
            if (activa) alError?.(e);
          },
        );
      };
      void Promise.resolve().then(consultar);
      const parar = cadaTanto(consultar, intervalo);
      return () => {
        activa = false;
        parar();
      };
    },

    async presenciaSorteo(rifaId, reproductor) {
      await llamar('POST /rifas/{codigo}/sorteo-en-vivo/presencia', { ruta: { codigo: rifaId }, cuerpo: reproductor });
    },

    async recordarSorteo(rifaId, activar) {
      exigirSesion();
      const ruta = { codigo: rifaId };
      const r = MT.recordatorioDe(activar ? await llamar('PUT /rifas/{codigo}/recordatorio', { ruta }) : await llamar('DELETE /rifas/{codigo}/recordatorio', { ruta }));
      recordatorios.set(`${leerToken()}|${rifaId}`, r);
      return r;
    },
  };

  return repo;
}
