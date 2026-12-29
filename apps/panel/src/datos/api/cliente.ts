/**
 * Cliente HTTP mínimo para el backend de Clover (FastAPI). Lo usa la
 * implementación «api» del repositorio. Sin dependencias: `fetch` de Node.
 *
 * - Base: CLOVER_API_URL (por omisión http://127.0.0.1:8000).
 * - Autenticación: `Authorization: Bearer <token>` con el token de sesión del panel.
 * - Errores: el backend responde SIEMPRE `{"error": {"codigo", "mensaje", "detalles"}}`
 *   (docs/api/ESTADO.md). El `codigo` (MAYÚSCULAS) se traduce a `CodigoError` del panel
 *   y el `mensaje` (en español, tuteando) se muestra tal cual.
 */
import { conEspera, esEsperaVencida, SIN_RESPUESTA } from "@clover/tokens/red";
import { nombreDeCabecera } from "../archivos";
import type { CodigoError, Resultado } from "../tipos/comun";

export function urlBase(): string {
  return (process.env.CLOVER_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
}

export type Metodo = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ErrorApi extends Error {
  constructor(
    /** Estado HTTP (0 = sin conexión). */
    readonly estado: number,
    /** Código del panel. */
    readonly codigo: CodigoError,
    mensaje: string,
    /** Código del backend tal cual («NUMEROS_NO_DISPONIBLES»); vacío si no vino. */
    readonly codigoApi = "",
    readonly detalles: Record<string, unknown> = {},
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

export const MENSAJE_RED = "No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.";
export const MENSAJE_GENERICO = "No pudimos completar la operación. Inténtalo de nuevo.";

/** Códigos del backend con equivalente directo en el panel. */
const POR_CODIGO: Record<string, CodigoError> = {
  NO_AUTENTICADO: "sin_permiso",
  SESION_REEMPLAZADA: "sin_permiso", // el repositorio la anota como motivo de cierre «reemplazada»
  SIN_PERMISO: "sin_permiso",
  SOLO_LECTURA: "solo_lectura",
  CREDENCIALES_INVALIDAS: "credenciales",
  CUENTA_BLOQUEADA: "cuenta_bloqueada",
  INTENTO_INEXISTENTE: "codigo_invalido",
  MISMA_PERSONA: "misma_persona",
  CONFIRMACION_REQUERIDA: "motivo_requerido",
  EVIDENCIAS_SIN_REVISAR: "motivo_requerido",
  NOTA_REQUERIDA: "motivo_requerido",
  OBSERVACION_REQUERIDA: "motivo_requerido",
  NUMERO_REQUERIDO: "dato_invalido",
  NUEVO_INTENTO_NO_PERMITIDO: "dato_invalido",
  MOTIVO_MUY_LARGO: "dato_invalido",
  UN_SOLO_MOTIVO: "dato_invalido",
  FECHA_SORTEO_NO_COINCIDE: "dato_invalido",
  FUENTES_INVALIDAS: "dato_invalido",
  FUENTES_INCOMPLETAS: "dato_invalido",
  FORMATO_NO_DISPONIBLE: "estado_invalido",
  MOTIVO_REQUERIDO: "motivo_requerido",
  MOTIVO_OBLIGATORIO: "motivo_requerido",
  CASILLAS_SIN_MARCAR: "motivo_requerido",
  MOTIVO_DESCONOCIDO: "dato_invalido",
  SEPARACION_DE_FUNCIONES: "separacion_funciones",
  CODIGO_INCORRECTO: "codigo_invalido",
  CODIGO_VENCIDO: "codigo_invalido",
  CODIGO_INEXISTENTE: "codigo_invalido",
  CODIGO_INVALIDO: "codigo_invalido",
  CODIGO_NO_ENCONTRADO: "codigo_invalido",
  DEMASIADOS_INTENTOS: "cuenta_bloqueada",
  DATOS_INVALIDOS: "dato_invalido",
  DATOS_INCOMPLETOS: "dato_invalido",
  RESULTADO_INVALIDO: "dato_invalido",
  VALOR_INVALIDO: "dato_invalido",
  TIPO_RESPUESTA_INVALIDO: "dato_invalido",
  NO_ENCONTRADO: "no_encontrado",
  TRANSICION_NO_PERMITIDA: "estado_invalido",
  REGLAS_NO_CUMPLIDAS: "estado_invalido",
  RESULTADOS_NO_COINCIDEN: "estado_invalido",
  FALTAN_FUENTES: "estado_invalido",
  SORTEO_CONFIRMADO: "estado_invalido",
  RESULTADO_ANTES_DEL_SORTEO: "estado_invalido",
  SIN_REPORTE_PREVIO: "estado_invalido",
  REPORTE_YA_ENVIADO: "estado_invalido",
  LIQUIDACION_EXISTENTE: "estado_invalido",
  BLOQUEADO_EN_CORRECCION: "estado_invalido",
  SOLO_EN_ENSAYO: "estado_invalido",
  OPERADOR_NO_DISPONIBLE: "red",
  DEMASIADAS_CONSULTAS: "red",
  ERROR_INTERNO: "red",
};

/** Traduce un código del backend (y su estado HTTP) a `CodigoError`. */
export function traducirCodigo(codigoApi: string, estado: number): CodigoError {
  const directo = POR_CODIGO[codigoApi];
  if (directo) return directo;
  if (/_NO_ENCONTRAD[AO]$/.test(codigoApi)) return "no_encontrado";
  if (estado === 422 && /(_INVALID[AO]$|_REQUERID[AO]$|^FALTAN?_)/.test(codigoApi)) return "dato_invalido";
  if (estado === 401 || estado === 403) return "sin_permiso";
  if (estado === 404) return "no_encontrado";
  if (estado === 422) return "dato_invalido";
  if (estado === 0 || estado === 429 || estado >= 500) return "red";
  return "estado_invalido";
}

/** Lee el cuerpo de error del backend. Tolera cuerpos vacíos o que no son JSON. */
export function leerError(estado: number, cuerpo: unknown): ErrorApi {
  const e = (cuerpo as { error?: { codigo?: unknown; mensaje?: unknown; detalles?: unknown } } | undefined)?.error;
  const codigoApi = typeof e?.codigo === "string" ? e.codigo : "";
  const mensaje =
    typeof e?.mensaje === "string" && e.mensaje ? e.mensaje : estado >= 500 || estado === 0 ? MENSAJE_RED : MENSAJE_GENERICO;
  const detalles = e?.detalles && typeof e.detalles === "object" ? (e.detalles as Record<string, unknown>) : {};
  return new ErrorApi(estado, traducirCodigo(codigoApi, estado), mensaje, codigoApi, detalles);
}

export interface OpcionesPedido {
  token?: string;
  cuerpo?: unknown;
  /** Una lista repite el nombre (`tipo=entrega&tipo=sorteo`). */
  consulta?: Record<string, string | number | boolean | readonly string[] | undefined | null>;
  /** Para subir archivos: va como multipart y sin `Content-Type` (lo pone `fetch` con su separador). */
  formulario?: FormData;
  /** Solo para `abrir`: lo que se pasa tal cual del navegador (`Range`). */
  cabeceras?: Record<string, string>;
}

/** Un archivo tal como lo mandó el servidor: bytes intactos y lo que dicen sus cabeceras. */
export interface ArchivoBajado {
  bytes: Uint8Array<ArrayBuffer>;
  tipo: string;
  /** De `Content-Disposition`. */
  nombre?: string;
  /** `X-Huella`, `X-Filas` y `X-Exportacion`, si vinieron. */
  huella?: string;
  filas?: number;
  exportacion?: string;
}

export interface ClienteApi {
  readonly base: string;
  pedir<T>(metodo: Metodo, ruta: string, opciones?: OpcionesPedido): Promise<T>;
  /** Para PDF, Excel y CSV: nunca pasa por texto. */
  bajar(metodo: Metodo, ruta: string, opciones?: OpcionesPedido): Promise<ArchivoBajado>;
  /** La respuesta tal como llega, sin guardarla en memoria: para pasar un video al navegador por pedazos. */
  abrir(ruta: string, opciones?: OpcionesPedido): Promise<Response>;
}

export interface OpcionesCliente {
  base?: string;
  /** Para las pruebas: un `fetch` simulado. */
  fetch?: typeof fetch;
}

/**
 * De dónde viene la persona, para que los límites de la API cuenten por ella y no por el servidor del panel. Va la cadena
 * completa: la API solo les cree a sus propios intermediarios (`CLOVER_PROXIES_CONFIABLES`).
 */
async function procedencia(): Promise<Record<string, string>> {
  try {
    const { headers } = await import("next/headers");
    const cadena = (await headers()).get("x-forwarded-for");
    return cadena ? { "X-Forwarded-For": cadena } : {};
  } catch {
    return {}; // fuera de una petición de Next (pruebas, scripts)
  }
}

export function crearCliente(opciones: OpcionesCliente = {}): ClienteApi {
  const base = (opciones.base ?? urlBase()).replace(/\/$/, "");
  const hacer = conEspera(opciones.fetch ?? ((entrada, init) => fetch(entrada, init)));
  async function enviar(metodo: Metodo, ruta: string, acepta: string, o: OpcionesPedido): Promise<Response> {
    const url = new URL(base + ruta);
    for (const [k, v] of Object.entries(o.consulta ?? {})) {
      if (Array.isArray(v)) v.forEach((x: string) => url.searchParams.append(k, x));
      else if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
    const deDonde = await procedencia();
    const pedirUna = () =>
      hacer(url, {
        method: metodo,
        headers: {
          Accept: acepta,
          ...deDonde,
          ...o.cabeceras,
          ...(o.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}),
        },
        body: o.formulario ?? (o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined),
        cache: "no-store",
        // Un enlace firmado del almacén es para el navegador: aquí no se sigue.
        ...(o.cabeceras ? { redirect: "manual" as const } : {}),
      });
    try {
      // Una lectura que se corta se repite una vez. Lo que escribe nunca se repite solo.
      return await (metodo === "GET" ? pedirUna().catch(pedirUna) : pedirUna());
    } catch (causa) {
      throw new ErrorApi(0, "red", metodo !== "GET" && esEsperaVencida(causa) ? SIN_RESPUESTA : MENSAJE_RED);
    }
  }
  return {
    base,
    async bajar(metodo: Metodo, ruta: string, o: OpcionesPedido = {}): Promise<ArchivoBajado> {
      const res = await enviar(metodo, ruta, "*/*", o);
      if (!res.ok) throw leerError(res.status, await res.json().catch(() => undefined));
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = new Uint8Array(await res.arrayBuffer());
      } catch {
        throw new ErrorApi(0, "red", MENSAJE_RED); // se cortó a mitad de la descarga
      }
      const filas = res.headers.get("x-filas");
      return {
        bytes,
        tipo: res.headers.get("content-type") ?? "application/octet-stream",
        nombre: nombreDeCabecera(res.headers.get("content-disposition")),
        huella: res.headers.get("x-huella") || undefined,
        filas: filas && /^\d+$/.test(filas) ? Number(filas) : undefined,
        exportacion: res.headers.get("x-exportacion") || undefined,
      };
    },
    async abrir(ruta: string, o: OpcionesPedido = {}): Promise<Response> {
      const res = await enviar("GET", ruta, "*/*", { cabeceras: {}, ...o });
      if (res.status >= 400 && res.status !== 416) throw leerError(res.status, await res.json().catch(() => undefined));
      return res;
    },
    async pedir<T>(metodo: Metodo, ruta: string, o: OpcionesPedido = {}): Promise<T> {
      const res = await enviar(metodo, ruta, "application/json", o);
      const texto = res.status === 204 ? "" : await res.text().catch(() => Promise.reject(new ErrorApi(0, "red", MENSAJE_RED)));
      let cuerpo: unknown;
      try {
        cuerpo = texto ? JSON.parse(texto) : undefined;
      } catch {
        if (!res.ok) throw leerError(res.status, undefined);
        throw new ErrorApi(res.status, "red", "El servidor respondió algo que no esperábamos. Inténtalo de nuevo.");
      }
      if (!res.ok) throw leerError(res.status, cuerpo);
      return cuerpo as T;
    },
  };
}

/** Compatibilidad: pedido con el cliente por omisión (CLOVER_API_URL). */
export function pedir<T>(metodo: Metodo, ruta: string, opciones: OpcionesPedido = {}): Promise<T> {
  return crearCliente().pedir<T>(metodo, ruta, opciones);
}

/** Errores de un campo que llegan sin `detalles.campo`. */
const CAMPO_DE: Record<string, string> = {
  EQUIVALENTE_VALE_MENOS: "valor_comercial",
  EXPLICA_EL_EQUIVALENTE: "por_que",
  COTIZACION_SUPERA_RESPALDO: "valor",
  REFERENCIA_REPETIDA: "referencia",
  FECHA_INVALIDA: "fecha",
  HORA_FUERA_DE_FRANJA: "hora",
  ACTO_REQUERIDO: "acto",
  REVISION_FRENADA: "explicacion",
};

/** Un error (de la API o inesperado) como `Resultado` fallido. */
export function comoFallo(e: unknown): Extract<Resultado, { ok: false }> {
  if (e instanceof ErrorApi) {
    const campo = typeof e.detalles.campo === "string" ? e.detalles.campo : CAMPO_DE[e.codigoApi];
    return { ok: false, error: e.codigo, mensaje: e.message, ...(campo ? { campo } : {}) };
  }
  // No es una respuesta de la API: es un dato que el adaptador no esperaba. Queda en el registro del servidor de Next.
  console.error(e);
  return { ok: false, error: "red", mensaje: MENSAJE_GENERICO };
}

/** Envuelve una escritura de la API en el `Resultado` que esperan las pantallas. */
export async function comoResultado<T>(
  mensaje: string | ((valor: T) => string),
  operacion: () => Promise<T>,
): Promise<Resultado<T>> {
  try {
    const valor = await operacion();
    return { ok: true, valor, mensaje: typeof mensaje === "function" ? mensaje(valor) : mensaje };
  } catch (e) {
    return comoFallo(e);
  }
}
