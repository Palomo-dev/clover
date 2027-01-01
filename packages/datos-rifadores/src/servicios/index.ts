/** Lo que se sumó en la segunda tanda, un archivo por tema. `RepositorioRifadores` lo hereda completo. */
import type { ServiciosAsistente } from './asistente';
import type { ServiciosAtencion } from './atencion';
import type { ServiciosAutomaticas } from './automaticas';
import type { ServiciosAvisos } from './avisos';
import type { ServiciosAyuda } from './ayuda';
import type { ServiciosEnVivo } from './en-vivo';
import type { ServiciosInternacional } from './internacional';
import type { ServiciosRegalos } from './regalos';
import type { ServiciosRespaldo } from './respaldo';
import type { ServiciosVideos } from './videos';
import type { ServiciosVivo } from './vivo';

export * from './asistente';
export * from './atencion';
export * from './automaticas';
export * from './avisos';
export * from './ayuda';
export * from './en-vivo';
export * from './internacional';
export * from './regalos';
export * from './respaldo';
export * from './videos';
export * from './vivo';

export type ServiciosRifador = ServiciosAsistente & ServiciosAtencion & ServiciosAvisos & ServiciosAyuda & ServiciosInternacional & ServiciosRegalos & ServiciosRespaldo & ServiciosAutomaticas & ServiciosEnVivo & ServiciosVideos & ServiciosVivo;
