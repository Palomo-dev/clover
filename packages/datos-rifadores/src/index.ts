/**
 * @clover/datos-rifadores
 * Dominio del rifador: tipos, interfaz del repositorio, lógica pura y (en `./ejemplo`)
 * los datos de ejemplo con su repositorio en memoria.
 */
export * from './tipos';
export * from './formato';
export * from './simulador';
export * from './sorteo';
export * from './lugar';
export * from './validaciones';
export * from './repositorio';
export * from './transparencia';
export * from './servicios';
export { escenaRegalos } from './ejemplo/regalos';
export { escenaRespaldo } from './ejemplo/respaldos';
export { crearRepositorioEjemplo, REGLAS, HOY, HOY_CREACION, BANCOS } from './ejemplo';
export type { OpcionesEjemplo } from './ejemplo';
export { crearRepositorioApi, operacionesSinRuta, OPERACIONES_API, SESION_REEMPLAZADA } from './api';
export type { OpcionesApi } from './api';
