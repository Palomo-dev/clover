/**
 * Clover · Panel · interfaz del repositorio de datos.
 *
 * Las pantallas leen y escriben SIEMPRE a través de `Repositorio`. Hay dos
 * implementaciones: `ejemplo/` (en memoria, con la historia del 04/12/2026 10:42)
 * y `api/` (contra el backend, docs/api/openapi.json). Se elige con la variable de
 * entorno CLOVER_DATOS=ejemplo|api (ver datos/index.ts).
 *
 * Reglas para cualquier implementación:
 * - Toda acción que cambia algo devuelve `Resultado` y deja un evento en la bitácora.
 * - Toda acción valida motivo, permiso, doble aprobación y separación de funciones
 *   con las funciones de `src/reglas/` antes de tocar datos (la interfaz también
 *   las usa para no ofrecer lo que no se puede hacer).
 * - El rol de fiscalización solo lee; cualquier escritura con esa sesión devuelve
 *   `solo_lectura`.
 */
import type {
  ClavePersona, EventoHistorial, FechaHora, Festivo, IdRifa, IdUsuario, Pagina, Parametros, Pendientes,
  Persona, Resultado, Rifa, Sesion, Usuario,
} from "./tipos/comun";
import type { RepositorioOperacion } from "./tipos/operacion";
import type { RepositorioDinero } from "./tipos/dinero";
import type { RepositorioModeracion } from "./tipos/moderacion";
import type { RepositorioServidor } from "./tipos/servidor";

/** Paso 1 del ingreso: usuario y contraseña. */
export interface ResultadoIngreso {
  /** Identificador del intento, para el paso 2. */
  intento: string;
  /** Dónde se envió el código: «al celular terminado en 45». */
  destino: string;
  intentosRestantes: number;
}

export interface FiltroBitacora {
  rifa?: IdRifa;
  usuario?: IdUsuario;
  persona?: ClavePersona;
  desde?: FechaHora;
  hasta?: FechaHora;
  busqueda?: string;
  pagina?: number;
  porPagina?: number;
}

export interface RegistroBitacora extends EventoHistorial {
  /** Id del registro en la bitácora, por ejemplo «BT-0004821». */
  id: string;
  pantalla?: string;
  rifa?: IdRifa;
  usuario?: IdUsuario;
  /** Id del elemento sobre el que se actuó: VD-00316, SN-00088, MV-000412, RAD-2026-00031. */
  objeto?: string;
  /** Campos que A10 y A12 muestran cuando existen. */
  area?: string;
  motivo?: string;
  antes?: string;
  despues?: string;
  sesion?: string;
  ip?: string;
  /** Huella de integridad (SHA-256 en hexadecimal, 64 caracteres). */
  huella?: string;
}

export interface RepositorioComun {
  /** Paso 1. Con datos de ejemplo, las credenciales están en ejemplo/equipo.ts. */
  ingresar(usuario: string, contrasena: string): Promise<Resultado<ResultadoIngreso>>;
  /** Paso 2 obligatorio (adaptador simulado con datos de ejemplo). Devuelve el token de sesión. */
  verificarCodigo(intento: string, codigo: string): Promise<Resultado<{ token: string }>>;
  sesion(token: string): Promise<Sesion | null>;
  /**
   * Por qué ya no sirve una sesión que antes servía: «inactividad» si el servidor la
   * cerró por falta de actividad (A1 lo avisa con /ingreso?motivo=inactividad);
   * «reemplazada» si la misma persona abrió el panel en otro dispositivo (Coljuegos A-06,
   * `401 SESION_REEMPLAZADA`; A1 lo avisa con /ingreso?motivo=reemplazada); null si no se
   * sabe o si la sesión sigue viva.
   */
  motivoCierre(token: string): Promise<"inactividad" | "reemplazada" | null>;
  salir(token: string): Promise<void>;

  equipo(): Promise<Persona[]>;
  /** Plazos, porcentajes y reglas vigentes (`GET /parametros`). */
  parametros(): Promise<Parametros>;
  /** Festivos de Colombia para contar días hábiles (`GET /calendario/festivos`). */
  festivos(): Promise<Festivo[]>;
  pendientes(): Promise<Pendientes>;
  rifa(id: IdRifa): Promise<Rifa | null>;
  usuario(id: IdUsuario): Promise<Usuario | null>;

  /** A10 y A12: solo lectura; no existe ninguna operación para cambiar la bitácora. */
  bitacora(filtro: FiltroBitacora): Promise<Pagina<RegistroBitacora>>;
}

/**
 * El repositorio completo. Cada grupo define su parte en tipos/operacion.ts,
 * tipos/dinero.ts y tipos/moderacion.ts. Todas las operaciones que escriben
 * reciben la sesión (`token`) como primer argumento.
 */
export interface Repositorio extends RepositorioComun, RepositorioOperacion, RepositorioDinero, RepositorioModeracion, RepositorioServidor {}
