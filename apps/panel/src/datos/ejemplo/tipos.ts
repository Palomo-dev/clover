export type { Pendientes, Rifa, Usuario } from "../tipos/comun";
import type { RegistroBitacora } from "../repositorio";
/** Registro de bitácora sembrado: con su fecha fija, sin id ni huella (se calculan). */
/** Puede traer su id del diseño (BT-0048213); si no, se numera en orden. */
export type RegistroSemilla = Omit<RegistroBitacora, "id" | "huella"> & { id?: string };
