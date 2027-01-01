import type { ServiciosRifador } from '../servicios';
import type { ContextoEjemplo } from './contexto';
import { crearAsistenteEjemplo } from './asistente';
import { crearAtencionEjemplo } from './atencion';
import { crearAvisosEjemplo } from './avisos';
import { PREGUNTAS } from './ayuda';
import { crearContenidoEjemplo } from './contenido';
import { crearInternacionalEjemplo } from './internacional';
import { crearRegalosEjemplo } from './regalos';
import { crearRespaldoDespuesEjemplo } from './respaldos';
import { crearVivoEjemplo } from './vivo';

export const crearServiciosEjemplo = (ctx: ContextoEjemplo): Omit<ServiciosRifador, 'contarAutomaticas'> => ({
  ...crearAsistenteEjemplo(ctx),
  ...crearAtencionEjemplo(ctx),
  ...crearAvisosEjemplo(ctx),
  preguntasFrecuentes: async () => PREGUNTAS,
  ...crearInternacionalEjemplo(ctx),
  ...crearRegalosEjemplo(ctx),
  ...crearRespaldoDespuesEjemplo(ctx),
  ...crearContenidoEjemplo(ctx),
  ...crearVivoEjemplo(ctx),
});
