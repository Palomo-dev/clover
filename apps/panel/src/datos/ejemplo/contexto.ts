/**
 * Contexto compartido del repositorio de ejemplo: sesiones, bitácora, rifas y
 * usuarios en memoria. Cada grupo recibe este contexto en su `crear…(ctx, estado)`.
 *
 * El estado vive en `globalThis` para sobrevivir a la recarga en caliente de Next
 * en desarrollo. Se reinicia al reiniciar el servidor.
 */
import type {
  ClavePersona, FechaHora, IdRifa, IdUsuario, Parametros, Pendientes, Permiso, Resultado, Rifa, Rol, Sesion, Usuario,
} from "../tipos/comun";
import type { RegistroBitacora } from "../repositorio";
import { PERMISOS_POR_ROL } from "../../reglas/permisos";
import { persona } from "./equipo";
import { PARAMETROS_EJEMPLO } from "./parametros";

/** Instante de la historia (COMUN §1). El reloj de ejemplo avanza un minuto por acción. */
export const AHORA_HISTORIA: FechaHora = "2026-12-04T10:42:00-05:00";

/** El orden de Descubrir: los mismos roles que en el servidor. No están en la matriz de A11. */
const VER_Y_PROPONER: Permiso[] = ["descubrir.ver", "descubrir.proponer"];
const DE_DESCUBRIR: Partial<Record<Rol, Permiso[]>> = {
  operaciones: VER_Y_PROPONER, superadministrador: VER_Y_PROPONER, moderacion: ["descubrir.ver"], cumplimiento: ["descubrir.ver"],
};

export interface Contexto {
  ahora(): FechaHora;
  rifas: Map<IdRifa, Rifa>;
  usuarios: Map<IdUsuario, Usuario>;
  bitacora: RegistroBitacora[];
  sesiones: Map<string, ClavePersona>;
  /**
   * Parámetros vivos (copia de PARAMETROS_EJEMPLO). Los cambia A11 (por ejemplo el
   * interruptor general de ventas, A-14) y los leen todas las pantallas con `repo.parametros()`.
   */
  parametros: Parametros;
  /** Número del último registro de la bitácora (BT-0048213 → 48213). */
  ultimoId: number;
  /**
   * Enlaces entre grupos: un grupo deja aquí una función y otro la llama.
   * - crearCaso: lo conecta «dinero» (A9); lo usa «moderacion» al pasar un reporte a reclamos.
   */
  enlaces: {
    crearCaso?: (d: {
      usuario: IdUsuario;
      titulo: string;
      origen: string;
      rifa?: IdRifa;
      detalle?: string;
      quien: ClavePersona;
    }) => `CS-${string}`;
    /**
     * A-07: alerta de «Ingreso bloqueado» en A9. La conecta «dinero» (reclamos) y la llama
     * el ingreso al bloquear una cuenta por intentos fallidos.
     */
    alertaIngresoBloqueado?: (d: {
      usuario?: IdUsuario;
      persona?: ClavePersona;
      canal: "app" | "panel";
      motivo: string;
      intentos?: number;
    }) => `CS-${string}`;
  };
  entorno: Sesion["entorno"];
  /**
   * Pendientes vivos de todas las colas (los tres grupos). Lo conecta ejemplo/index.ts
   * después de crear los grupos; úsalo en el tablero (A2) para que baje al actuar.
   */
  pendientesVivos(): Pendientes;
  sesionDe(token: string): Sesion | null;
  /**
   * Valida sesión, solo lectura y permiso. Úsalo al comienzo de toda escritura:
   *   const s = ctx.exigir(token, "perfiles.decidir"); if (!s.ok) return s;
   */
  exigir(token: string, permiso: Permiso, escribe?: boolean): { ok: true; sesion: Sesion } | Extract<Resultado, { ok: false }>;
  /** Deja un registro en la bitácora con la hora del reloj de ejemplo y lo devuelve. */
  registrar(r: Omit<RegistroBitacora, "id" | "cuando" | "huella"> & { cuando?: FechaHora }): RegistroBitacora;
}

/** Huella de ejemplo (no criptográfica): 64 caracteres hexadecimales deterministas. */
export function huellaDeEjemplo(texto: string): string {
  let h1 = 0x811c9dc5, salida = "";
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    for (let i = 0; i < texto.length; i++) h1 = Math.imul(h1 ^ texto.charCodeAt(i), 16777619) >>> 0;
    h1 = Math.imul(h1 ^ vuelta, 16777619) >>> 0;
    salida += h1.toString(16).padStart(8, "0");
  }
  return salida;
}

export function crearContexto(entorno: Sesion["entorno"]): Contexto {
  let minutos = 0;
  const base = new Date(AHORA_HISTORIA).getTime();
  const ctx: Contexto = {
    ahora: () => {
      const d = new Date(base + minutos * 60_000 - 5 * 3600_000);
      return d.toISOString().slice(0, 19) + "-05:00";
    },
    rifas: new Map(),
    usuarios: new Map(),
    bitacora: [],
    sesiones: new Map(),
    parametros: structuredClone(PARAMETROS_EJEMPLO),
    ultimoId: 48_000,
    enlaces: {},
    entorno,
    pendientesVivos: () => {
      throw new Error("pendientesVivos se conecta en ejemplo/index.ts");
    },
    sesionDe(token) {
      const clave = ctx.sesiones.get(token);
      if (!clave) return null;
      const p = persona(clave);
      return { persona: p, permisos: [...PERMISOS_POR_ROL[p.rol], ...(DE_DESCUBRIR[p.rol] ?? [])], entorno: ctx.entorno, ahora: ctx.ahora() };
    },
    exigir(token, permiso, escribe = true) {
      const sesion = ctx.sesionDe(token);
      if (!sesion) return { ok: false, error: "sin_permiso", mensaje: "Tu sesión terminó. Vuelve a ingresar." };
      if (escribe && sesion.persona.rol === "fiscalizacion") {
        return { ok: false, error: "solo_lectura", mensaje: "Tu rol es de solo lectura." };
      }
      if (!sesion.permisos.includes(permiso)) {
        return { ok: false, error: "sin_permiso", mensaje: "Tu rol no tiene permiso para esto." };
      }
      return { ok: true, sesion };
    },
    registrar(r) {
      // El reloj de ejemplo avanza un minuto por acción; con `cuando` explícito no avanza
      // (el ingreso queda a la hora de la historia, 10:42).
      const cuando = r.cuando ?? ctx.ahora();
      if (!r.cuando) minutos += 1;
      ctx.ultimoId += 1;
      const id = `BT-${String(ctx.ultimoId).padStart(7, "0")}`;
      const previa = ctx.bitacora.at(-1)?.huella ?? "";
      const registro: RegistroBitacora = { ...r, id, cuando, huella: huellaDeEjemplo(previa + id + cuando + r.accion) };
      ctx.bitacora.push(registro);
      return registro;
    },
  };
  return ctx;
}
