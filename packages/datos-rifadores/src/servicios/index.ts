/** Lo que se sumó en la segunda tanda, un archivo por tema. `RepositorioRifadores` lo hereda completo. */
import type { ServiciosAsistente } from './asistente';
import type { ServiciosAtencion } from './atencion';
import type { ServiciosAutomaticas } from './automaticas';
import type { ServiciosAvisos } from './avisos';
import type { ServiciosEnVivo } from './en-vivo';
import type { ServiciosInternacional } from './internacional';
import type { ServiciosRegalos } from './regalos';
import type { ServiciosRespaldo } from './respaldo';
import type { ServiciosVideos } from './videos';

export * from './asistente';
export * from './atencion';
export * from './automaticas';
export * from './avisos';
export * from './en-vivo';
export * from './internacional';
export * from './regalos';
export * from './respaldo';
export * from './videos';

export type ServiciosRifador = ServiciosAsistente & ServiciosAtencion & ServiciosAvisos & ServiciosInternacional & ServiciosRegalos & ServiciosRespaldo & ServiciosAutomaticas & ServiciosEnVivo & ServiciosVideos;
