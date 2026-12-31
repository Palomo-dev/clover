/** Revisión de video, registro de automáticas y mensajes al instante, con el ejemplo. */
import { ErrorRepositorio } from '../repositorio';
import type { ServiciosAutomaticas } from '../servicios/automaticas';
import type { ServiciosEnVivo } from '../servicios/en-vivo';
import type { ServiciosVideos } from '../servicios/videos';
import type { ContextoEjemplo } from './contexto';
import { REGISTRO_AUTOMATICO } from './datos';

export function crearContenidoEjemplo({ esperar, intentar, conversaciones }: ContextoEjemplo): Omit<ServiciosAutomaticas, 'contarAutomaticas'> & ServiciosEnVivo & ServiciosVideos {
  const reportadas = new Set<string>();
  return {
    revisarVideoAntes: () => esperar(null),
    leerFotoPremio: () => Promise.reject(new ErrorRepositorio('no-encontrado', 'El premio de ejemplo no tiene foto.')),
    leerPortadaVideo: () => Promise.reject(new ErrorRepositorio('no-encontrado', 'El video de ejemplo no tiene archivo.')),
    leerArchivoVideo: () => Promise.reject(new ErrorRepositorio('no-encontrado', 'El video de ejemplo no tiene archivo.')),
    listarRespuestasAutomaticas: () => {
      const conv = conversaciones.find((c) => c.tipo === 'comprador')?.id ?? null;
      return esperar(
        [...REGISTRO_AUTOMATICO]
          .sort((a, b) => b.instante.localeCompare(a.instante))
          .map((r) => ({ ...r, conversacionId: conv, estadoTexto: r.respuesta ? 'Respondida' : 'Pasada a ti', ...(r.respuesta ? {} : { porQue: 'El asistente no contesta sobre pagos por fuera.' }), puedesReportarla: Boolean(r.respuesta) && !reportadas.has(r.id), reportada: reportadas.has(r.id) })),
      );
    },
    reportarRespuestaAutomatica: (id) =>
      intentar(() => {
        if (!REGISTRO_AUTOMATICO.some((r) => r.id === id)) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa respuesta.', 'RESPUESTA_NO_ENCONTRADA');
        reportadas.add(id);
      }),
    escucharMensajes: () => Promise.resolve(),
  };
}
