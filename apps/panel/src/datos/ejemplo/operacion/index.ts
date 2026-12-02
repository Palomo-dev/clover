/**
 * Repositorio de ejemplo del grupo «Operación» (A2 a A6). A1 vive en la parte común.
 * Historia del viernes 04/12/2026 10:42. Pendientes: A3 23 · A4 14 · A5 9 · A6 3.
 */
import type { Pendientes, RegistroSemilla, Rifa, Usuario } from "../tipos";
import type { Contexto } from "../contexto";
import type { IdRifa, Permiso } from "../../tipos/comun";
import type { RepositorioOperacion } from "../../tipos/operacion";
import type { EstadoOperacion } from "./estado";
import { APROBACIONES_G1, RIFAS_G1 } from "./rifas";
import { BITACORA_PERFILES, PERFILES_SEMILLA, USUARIOS_PERFILES, asignarPerfil, crearPerfiles, pendientesPerfiles } from "./perfiles";
import { BITACORA_REVISION, asignarRevision, bitacoraRelleno, crearRevision, pendientesRevision, revisionesSemilla } from "./revision";
import { BITACORA_AUTORIZACIONES, asignarTramite, crearAutorizaciones, pendientesAutorizaciones, tramitesSemilla } from "./autorizaciones";
import { BITACORA_SORTEOS, SORTEOS_SEMILLA, crearSorteos, pendientesSorteos } from "./sorteos";
import { ALERTAS_SEMILLA, crearTablero } from "./tablero";
import { ALEATORIOS_SEMILLA, APROBACIONES_ALEATORIO, BITACORA_ALEATORIO, RIFAS_ALEATORIO, TRANSMISIONES_SEMILLA, crearAleatorio } from "./aleatorio";
import { P, conPermiso, ev, exito, falla, nombre, type Semilla } from "./utiles";

export const RIFAS_OPERACION: Rifa[] = [...RIFAS_G1, ...RIFAS_ALEATORIO];
export const USUARIOS_OPERACION: Usuario[] = USUARIOS_PERFILES;

const RIFAS_MAPA = new Map<IdRifa, Rifa>(RIFAS_G1.map((r) => [r.id, r]));

/**
 * Eventos que el diseño muestra en los historiales de A3–A6, más los de relleno.
 * Quien no es del equipo va como actor `externo` («Proveedor de identidad», «Pasarela»).
 */
const BITACORA: Semilla[] = [
  ...BITACORA_PERFILES,
  ...BITACORA_REVISION,
  ...bitacoraRelleno(revisionesSemilla(RIFAS_MAPA), RIFAS_MAPA),
  ...[...APROBACIONES_G1, ...APROBACIONES_ALEATORIO].map(([rifa, a]) => ev(a.cuando, P(a.quien), "Aprobó la rifa", { pantalla: "A4", rifa })),
  ...BITACORA_AUTORIZACIONES,
  ...BITACORA_SORTEOS,
  ...BITACORA_ALEATORIO,
];
export const BITACORA_OPERACION: RegistroSemilla[] = BITACORA;

const PERMISO_ASIGNAR: Record<"A3" | "A4" | "A5", Permiso> = {
  A3: "perfiles.decidir",
  A4: "rifas.decidir",
  A5: "autorizaciones.tramitar",
};

export function crearOperacion(ctx: Contexto): { repo: RepositorioOperacion; pendientes(): Partial<Pendientes> } {
  const aprobaciones = new Map([...APROBACIONES_G1, ...APROBACIONES_ALEATORIO].map(([id, a]) => [id, { ...a }]));
  const est: EstadoOperacion = {
    aleatorios: new Map(structuredClone(ALEATORIOS_SEMILLA).map((a) => [a.id, a])),
    transmisiones: new Map(structuredClone(TRANSMISIONES_SEMILLA).map((t) => [t.id, t])),
    perfiles: new Map(structuredClone(PERFILES_SEMILLA).map((p) => [p.id, p])),
    revisiones: new Map(revisionesSemilla(ctx.rifas).map((r) => [r.id, structuredClone(r)])),
    tramites: new Map(structuredClone(tramitesSemilla(ctx.rifas, aprobaciones)).map((t) => [t.id, t])),
    sorteos: new Map(structuredClone(SORTEOS_SEMILLA).map((s) => [s.id, s])),
    alertas: new Map(structuredClone(ALERTAS_SEMILLA).map((a) => [a.id, a])),
    aprobaciones,
    contadores: { radicadoReal: 452, radicadoSimulado: 90_012 },
  };

  const repo: RepositorioOperacion = {
    ...crearTablero(ctx, est),
    ...crearPerfiles(ctx, est),
    ...crearRevision(ctx, est),
    ...crearAutorizaciones(ctx, est),
    ...crearSorteos(ctx, est),
    ...crearAleatorio(ctx, est),

    async pasarAOtraPersona(token, ref, a) {
      const s = ctx.exigir(token, PERMISO_ASIGNAR[ref.pantalla]);
      if (!s.ok) return s;
      if (!conPermiso(PERMISO_ASIGNAR[ref.pantalla]).includes(a)) {
        return falla("sin_permiso", `${nombre(a)} no tiene permiso para decidir en esta cola.`);
      }
      const hecho =
        ref.pantalla === "A3" ? asignarPerfil(est, ref.id, a) : ref.pantalla === "A4" ? asignarRevision(est, ref.id, a) : asignarTramite(est, ref.id, a);
      if (!hecho) return falla("estado_invalido", "Ese elemento ya no está pendiente.");
      ctx.registrar({
        actor: P(s.sesion.persona.clave), pantalla: ref.pantalla, accion: `Lo pasó a ${nombre(a)}`,
        ...(ref.pantalla === "A3" ? { usuario: ref.id } : { rifa: ref.id }),
      });
      return exito(undefined, `Se lo pasaste a ${nombre(a)}. Queda en la bitácora.`);
    },
  };

  return {
    repo,
    pendientes: () => ({
      A3: pendientesPerfiles(est).length,
      A4: pendientesRevision(est).length,
      A5: pendientesAutorizaciones(est).length,
      A6: pendientesSorteos(ctx, est).length,
    }),
  };
}
