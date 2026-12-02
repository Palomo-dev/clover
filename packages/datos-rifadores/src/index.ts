/**
 * @clover/datos-rifadores
 * Dominio del rifador: tipos, interfaz del repositorio, lógica pura y (en `./ejemplo`)
 * los datos de ejemplo con su repositorio en memoria.
 */
export * from './tipos';
export * from './formato';
export * from './simulador';
export * from './sorteo';
export * from './validaciones';
export * from './repositorio';
export * from './transparencia';
export { crearRepositorioEjemplo, REGLAS, HOY, HOY_CREACION, BANCOS } from './ejemplo';
export type { OpcionesEjemplo } from './ejemplo';
export { crearRepositorioApi, operacionesEjemplo, OPERACIONES_API, SESION_REEMPLAZADA } from './api';
export type { OpcionesApi } from './api';
