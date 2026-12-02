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
  consulta?: Record<string, string | number | boolean | undefined | null>;
}

export interface ClienteApi {
  readonly base: string;
  pedir<T>(metodo: Metodo, ruta: string, opciones?: OpcionesPedido): Promise<T>;
}

export interface OpcionesCliente {
  base?: string;
  /** Para las pruebas: un `fetch` simulado. */
  fetch?: typeof fetch;
}

export function crearCliente(opciones: OpcionesCliente = {}): ClienteApi {
  const base = (opciones.base ?? urlBase()).replace(/\/$/, "");
  const hacer: typeof fetch = opciones.fetch ?? ((entrada, init) => fetch(entrada, init));
  return {
    base,
    async pedir<T>(metodo: Metodo, ruta: string, o: OpcionesPedido = {}): Promise<T> {
      const url = new URL(base + ruta);
      for (const [k, v] of Object.entries(o.consulta ?? {})) {
        if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
      }
      let res: Response;
      try {
        res = await hacer(url, {
          method: metodo,
          headers: {
            Accept: "application/json",
            ...(o.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}),
          },
          body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined,
          cache: "no-store",
        });
      } catch {
        throw new ErrorApi(0, "red", MENSAJE_RED);
      }
      const texto = res.status === 204 ? "" : await res.text();
      const tipo = res.headers.get("content-type") ?? "";
      if (res.ok && texto && !tipo.includes("json") && !/^\s*[[{"]/.test(texto)) return texto as T;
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

/** Un error (de la API o inesperado) como `Resultado` fallido. */
export function comoFallo(e: unknown): Extract<Resultado, { ok: false }> {
  if (e instanceof ErrorApi) return { ok: false, error: e.codigo, mensaje: e.message };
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
