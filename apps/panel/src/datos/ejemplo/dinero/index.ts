/**
 * Repositorio de ejemplo del grupo «dinero» (A7 a A12).
 *
 * - `RIFAS_DINERO`: RF-00143 a RF-00159 (g2 §0.4). Las de las apps (RF-00139,
 *   RF-00142, RF-00151) están en ejemplo/rifas.ts y aquí se usan por id.
 * - `USUARIOS_DINERO`: US-105001 a US-105041 (compradores de RF-00148 y ganadores
 *   de las entregas cerradas). Los rifadores son los del registro común.
 * - `BITACORA_DINERO`: la bitácora del diseño de A10 y A12, los historiales de los
 *   detalles y un relleno determinista del 01/12/2026 al 04/12/2026.
 * - `crearDinero(ctx)`: el estado en memoria y las operaciones. `pendientes()` da
 *   A7 = 18, A8 = 6 y A9 = 11 al empezar, contados de filas reales.
 */
import type { Pendientes, RegistroSemilla, Rifa, Usuario } from "../tipos";
import type { Contexto } from "../contexto";
import type { RepositorioDinero } from "../../tipos/dinero";
import { RIFAS_DINERO as RIFAS, USUARIOS_DINERO as USUARIOS } from "./datos";
import { BITACORA_DINERO as BITACORA } from "./semilla";
import { crearEstado } from "./estado";
import { crearFinanzas, pendientesFinanzas } from "./finanzas";
import { crearEntregas, pendientesEntregas } from "./entregas";
import { alertaIngresoBloqueado, casoDesdeEnlace, crearReclamos, pendientesReclamos } from "./reclamos";
import { crearControl } from "./control";
import { crearTransparencia } from "./transparencia";

export const RIFAS_DINERO: Rifa[] = RIFAS;
export const USUARIOS_DINERO: Usuario[] = USUARIOS;
export const BITACORA_DINERO: RegistroSemilla[] = BITACORA;

export function crearDinero(ctx: Contexto): { repo: RepositorioDinero; pendientes(): Partial<Pendientes> } {
  const est = crearEstado();
  const { crearDevolucion, ...finanzas } = crearFinanzas(ctx, est);
  const { filaCaso, ...reclamos } = crearReclamos(ctx, est, (s, e) => {
    const r = crearDevolucion(s, e);
    return typeof r === "string" ? r : { id: r.id };
  });
  const entregas = crearEntregas(ctx, est, { filaCaso, ...reclamos });
  const { exportarFilas, ...transparencia } = crearTransparencia(ctx, est);
  const control = crearControl(ctx, est, exportarFilas);
  // Enlace con moderación: un reporte pasado a reclamos abre un caso real en A9.
  ctx.enlaces.crearCaso = (d) => casoDesdeEnlace(ctx, est, d);
  // A-07: alerta de ingreso bloqueado (la llama el ingreso al bloquear una cuenta).
  ctx.enlaces.alertaIngresoBloqueado = (d) => alertaIngresoBloqueado(ctx, est, d);
  const repo: RepositorioDinero = { ...finanzas, ...entregas, ...reclamos, ...control, ...transparencia };
  return {
    repo,
    pendientes: () => {
      const f = pendientesFinanzas(est);
      return {
        A7: f.conciliacion + f.derechos + f.desembolsos + f.devoluciones + f.contracargos,
        A8: pendientesEntregas(est),
        A9: pendientesReclamos(est),
      };
    },
  };
}
