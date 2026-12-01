/**
 * Escenarios de ejemplo (solo desarrollo): una secuencia de acciones REALES del
 * repositorio, hechas por las personas que corresponden, para llegar a un estado
 * del diseño que no está en los datos sembrados (por ejemplo A6-1, «fuentes que no
 * coinciden»). Los usa la ruta /ensayo/escenario.
 */
import type { Repositorio } from "../repositorio";
import type { ClavePersona } from "../tipos/comun";

export interface HerramientasEscenario {
  repo: Repositorio;
  /** Token de una sesión de esa persona (ingreso real de dos pasos con las credenciales de ensayo). */
  tokenDe(clave: ClavePersona): Promise<string>;
}

export type Escenario = (h: HerramientasEscenario) => Promise<void>;
