import type { ServiciosRifador } from '../servicios';
import type { ContextoEjemplo } from './contexto';
import { crearAsistenteEjemplo } from './asistente';
import { crearAtencionEjemplo } from './atencion';
import { crearAvisosEjemplo } from './avisos';
import { crearContenidoEjemplo } from './contenido';
import { crearInternacionalEjemplo } from './internacional';
import { crearRegalosEjemplo } from './regalos';
import { crearRespaldoDespuesEjemplo } from './respaldos';

export const crearServiciosEjemplo = (ctx: ContextoEjemplo): ServiciosRifador => ({
  ...crearAsistenteEjemplo(ctx),
  ...crearAtencionEjemplo(ctx),
  ...crearAvisosEjemplo(ctx),
  ...crearInternacionalEjemplo(ctx),
  ...crearRegalosEjemplo(ctx),
  ...crearRespaldoDespuesEjemplo(ctx),
  ...crearContenidoEjemplo(ctx),
});
