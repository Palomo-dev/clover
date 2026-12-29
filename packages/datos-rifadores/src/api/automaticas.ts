import type { ServiciosAutomaticas } from '../servicios/automaticas';
import type { ContextoApi } from './contexto';
import { registroDesdeApi, type RegistroApi } from './social';

interface RespuestaApi extends RegistroApi {
  rifa: { codigo: string };
  conversacion_codigo?: string | null;
  tema_nombre: string | null;
  estado_texto: string;
  motivo?: string | null;
  se_puede_reportar: boolean;
  reporte: unknown;
}

export function crearAutomaticasApi({ conSesion }: ContextoApi): ServiciosAutomaticas {
  return {
    listarRespuestasAutomaticas: async () => {
      const { items } = await conSesion<{ items: RespuestaApi[] }>('/rifador/respuestas-automaticas/registro?por_pagina=100');
      return items.map((r) => ({
        ...registroDesdeApi(r, r.rifa.codigo),
        conversacionId: r.conversacion_codigo ?? null,
        ...(r.tema_nombre ? { tema: r.tema_nombre } : {}),
        estadoTexto: r.estado_texto,
        // Llega como «No la contestó: no la entendió. Te la pasamos.»
        ...(r.motivo ? { porQue: r.motivo.replace(/^No la contestó/, 'El asistente no la contestó').replace(/ Te la pasamos\.$/, '') } : {}),
        puedesReportarla: r.se_puede_reportar,
        reportada: Boolean(r.reporte),
      }));
    },
    contarAutomaticas: async () => (await conSesion<{ items: { activa: boolean }[] }>('/rifador/respuestas-automaticas')).items.filter((r) => r.activa).length,
    reportarRespuestaAutomatica: async (id, motivo, detalle) => {
      await conSesion('/asistente/respuestas-automaticas/reporte', { method: 'POST', json: { registro_id: id, motivo_codigo: motivo, ...(detalle?.trim() ? { detalle: detalle.trim() } : {}) } });
    },
  };
}
