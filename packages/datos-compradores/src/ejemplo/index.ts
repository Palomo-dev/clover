/** Datos de ejemplo (la historia de Laura) y repositorio en memoria. */
export * from './catalogo';
export * from './social';
export * from './municipios';
export {
  BOLETO_TRACER_LAURA,
  CODIGO_TRACER_LAURA,
  NUMERO_AZAR_SIN_VENDER,
  NUMERO_AZAR_TRACER,
  RIFA_TRACER_CODIGO,
  RIFA_TRACER_ID,
  boletoTracerLaura,
  rifaTracer,
  type OpcionesTransparenciaEjemplo,
} from './transparencia';
export { ESCENAS_CONTROL, type EscenaControl } from './control';
export { ESCENAS_VIVO, type EscenaVivo, type OpcionesVivoEjemplo } from './vivo';
export {
  CODIGO_EJEMPLO,
  coincideClave,
  crearRepositorioEjemplo,
  sinTildes,
  type OpcionesEjemplo,
} from './repositorio';
